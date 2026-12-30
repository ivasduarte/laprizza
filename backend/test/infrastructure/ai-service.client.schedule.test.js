import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  AiCalculation,
  createAiServiceClient,
  timeoutFor,
} from '../../src/infrastructure/ai-service/ai-service.client.js';

const jsonResponse = (status, body) => ({ status, json: async () => body });
const silent = { error: () => {} };
const request = { planOrigin: '2026-12-10T10:00:00Z', algorithm: { name: 'baseline', parameters: {} }, simulation: false };

function client(fetchImpl) {
  return createAiServiceClient({ baseUrl: 'http://ai/', apiKey: 'k'.repeat(32), fetchImpl, logger: silent });
}

describe('AI client: schedule', () => {
  it('is a known calculation', () => {
    assert.equal(AiCalculation.SCHEDULE, 'schedule');
  });

  it('posts {request, snapshot} to /service/schedule with the service key', async () => {
    const fetchImpl = mock.fn(async () => jsonResponse(200, { status: 'ok', objective: {} }));
    const result = await client(fetchImpl).calculate('schedule', request, { queue: {} });
    assert.equal(result.status, 'ok');
    const [url, init] = fetchImpl.mock.calls[0].arguments;
    assert.equal(url, 'http://ai/service/schedule');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['X-Api-Key'], 'k'.repeat(32));
    assert.deepEqual(JSON.parse(init.body), { request, snapshot: { queue: {} } });
  });

  it('uses a new connection for each calculation: the AI service closes idle ones after 2 s', async () => {
    const fetchImpl = mock.fn(async () => jsonResponse(200, { status: 'ok' }));
    await client(fetchImpl).calculate('schedule', request, {});
    assert.equal(fetchImpl.mock.calls[0].arguments[1].headers.Connection, 'close');
  });

  it('passes a 422 of the AI service through with its code and details', async () => {
    const body = { error: { code: 'AI_INVALID_DATA', message: 'bad', details: { kind: 'snapshot', problems: [] } } };
    await assert.rejects(
      client(async () => jsonResponse(422, body)).calculate('schedule', request, {}),
      (err) => err.status === 422 && err.code === 'AI_INVALID_DATA' && err.details.kind === 'snapshot',
    );
  });

  it('answers 503 when the AI service rejects the request contract (400)', async () => {
    await assert.rejects(
      client(async () => jsonResponse(400, { error: { code: 'VALIDATION_ERROR', details: [] } })).calculate('schedule', request, {}),
      (err) => err.status === 503 && err.details.reason === 'ai_service_error',
    );
  });
});

describe('AI12: answers to a heuristic request', () => {
  const heuristic = {
    ...request,
    algorithm: { name: 'insertion-local-search', parameters: { maxEvaluations: 500, timeLimitSeconds: 10 } },
  };
  const answer = (fetchImpl) => client(fetchImpl).calculate('schedule', heuristic, {});
  const failure = (name) => async () => {
    throw Object.assign(new Error(name), { name });
  };

  it('sends the name and the budget as data, unchanged', async () => {
    const fetchImpl = mock.fn(async () => jsonResponse(200, { status: 'ok' }));
    await answer(fetchImpl);
    const { body } = fetchImpl.mock.calls[0].arguments[1];
    assert.deepEqual(JSON.parse(body).request.algorithm, heuristic.algorithm);
  });

  it('an infeasible plan is an answer, not an error', async () => {
    const plan = { status: 'ok', diagnostics: { feasible: false, blocked: [{ pizzaId: 'p1' }] } };
    assert.deepEqual(await answer(async () => jsonResponse(200, plan)), plan);
  });

  const cases = [
    ['invalid data', async () => jsonResponse(422, { error: { code: 'AI_INVALID_DATA', details: { kind: 'instance' } } }), 422, 'AI_INVALID_DATA', undefined],
    ['no answer in time', failure('TimeoutError'), 504, 'AI_SERVICE_TIMEOUT', 'timeout'],
    ['connection refused', failure('TypeError'), 503, 'AI_SERVICE_UNAVAILABLE', 'connection_failed'],
    ['internal error', async () => jsonResponse(500, { error: { code: 'INTERNAL_ERROR' } }), 503, 'AI_SERVICE_UNAVAILABLE', 'ai_service_error'],
    ['rejected service key', async () => jsonResponse(401, {}), 503, 'AI_SERVICE_UNAVAILABLE', 'service_auth_failed'],
    ['a 200 that is not a plan', async () => jsonResponse(200, { plan: null }), 503, 'AI_SERVICE_UNAVAILABLE', 'invalid_ai_response'],
  ];
  for (const [what, fetchImpl, status, code, reason] of cases) {
    it(`${what}: ${status} ${code}${reason ? ` (${reason})` : ''}`, async () => {
      await assert.rejects(answer(fetchImpl), (err) => {
        assert.deepEqual([err.status, err.code, err.details?.reason], [status, code, reason]);
        return true;
      });
    });
  }
});

describe('timeoutFor', () => {
  it('keeps the default for the other calculations', () => {
    assert.equal(timeoutFor('bom', {}, 15_000), 15_000);
    assert.equal(timeoutFor('requirements', {}, 15_000), 15_000);
  });

  it('keeps the default for a schedule without time limit (baseline)', () => {
    assert.equal(timeoutFor('schedule', request, 15_000), 15_000);
  });

  it('waits for the exhaustive time limit plus a margin', () => {
    const exhaustive = { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 60 } } };
    assert.equal(timeoutFor('schedule', exhaustive, 15_000), 70_000);
  });

  it('AI12: waits for the time limit of the insertion heuristic too', () => {
    const insertion = {
      algorithm: { name: 'insertion-local-search', parameters: { maxEvaluations: 20_000, timeLimitSeconds: 10 } },
    };
    assert.equal(timeoutFor('schedule', insertion, 15_000), 20_000);
  });

  it('never goes below the default', () => {
    const exhaustive = { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 1 } } };
    assert.equal(timeoutFor('schedule', exhaustive, 15_000), 15_000);
  });
});

describe('cancelling a calculation (BCK14)', () => {
  /** Never answers: like fetch, it rejects with the reason of the signal. */
  const pendingFetch = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener('abort', () => reject(signal.reason));
    });

  it('stops the request when the signal is aborted', async () => {
    const controller = new AbortController();
    const calculation = client(pendingFetch).calculate('schedule', request, {}, { signal: controller.signal });
    controller.abort();
    await assert.rejects(calculation, (err) => err.status === 504 && err.code === 'AI_SERVICE_TIMEOUT');
  });

  it('keeps the time limit when a signal is given', async () => {
    // AbortSignal.timeout does not keep the process alive by itself.
    const keepAlive = setTimeout(() => {}, 5_000);
    try {
      const quick = createAiServiceClient({ baseUrl: 'http://ai/', apiKey: 'k'.repeat(32), timeoutMs: 20, fetchImpl: pendingFetch, logger: silent });
      await assert.rejects(
        quick.calculate('schedule', request, {}, { signal: new AbortController().signal }),
        (err) => err.status === 504,
      );
    } finally {
      clearTimeout(keepAlive);
    }
  });
});
