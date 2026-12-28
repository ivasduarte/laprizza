import { AppError } from '../../application/app-error.js';

/** Calculations exposed by the Prolog service (AI05). */
export const AiCalculation = Object.freeze({
  BOM: 'bom',
  REQUIREMENTS: 'requirements',
  SCHEDULE: 'schedule',
});

const KNOWN = new Set(Object.values(AiCalculation));
const RETRY_AFTER_SECONDS = 5;
// An exhaustive schedule search runs up to its time limit inside the AI service (AI07).
const SCHEDULE_MARGIN_MS = 10_000;

/** @internal Time the back end waits for one calculation. */
export function timeoutFor(kind, request, defaultMs) {
  if (kind !== AiCalculation.SCHEDULE) return defaultMs;
  const limit = request?.algorithm?.parameters?.timeLimitSeconds;
  return Number.isFinite(limit)
    ? Math.max(defaultMs, limit * 1000 + SCHEDULE_MARGIN_MS)
    : defaultMs;
}

function unavailable(reason, aiServiceStatus) {
  const details = { reason };
  if (Number.isInteger(aiServiceStatus)) details.aiServiceStatus = aiServiceStatus;
  const err = new AppError(
    'The AI service is not available.',
    503,
    details,
    'AI_SERVICE_UNAVAILABLE',
  );
  err.retryAfterSeconds = RETRY_AFTER_SECONDS;
  return err;
}

function timedOut() {
  return new AppError(
    'The AI service did not answer in time.',
    504,
    { reason: 'timeout' },
    'AI_SERVICE_TIMEOUT',
  );
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * HTTP client of the Prolog AI service. The back end is the only caller: it authenticates with
 * a service key (X-Api-Key) and sends the snapshot in the body, so the AI service never receives
 * a user token nor calls the back end.
 *
 * Error mapping (status seen by the SPA):
 *   422 from the AI service           -> 422, same code/details (AI_INVALID_DATA: data incomplete)
 *   connection refused / bad answer   -> 503 (details.reason), with Retry-After
 *   no answer within timeoutMs        -> 504
 *   401/403 from the AI service       -> 503 service_auth_failed (misconfigured key; logged)
 *
 * @param {{baseUrl: string, apiKey?: string, timeoutMs?: number,
 *          fetchImpl?: typeof fetch, logger?: Pick<Console, 'error'>}} options
 */
export function createAiServiceClient({
  baseUrl,
  apiKey,
  timeoutMs = 15_000,
  fetchImpl = globalThis.fetch,
  logger = console,
}) {
  if (!baseUrl) throw new Error('AI service URL is not configured.');
  const root = baseUrl.replace(/\/+$/, '');

  /**
   * @param {'bom'|'requirements'|'schedule'} kind
   * @param {object} request - bom/requirements: {scenarioId, stockMode}; schedule: {planOrigin,
   *   algorithm: {name, parameters}, simulation}
   *   (docs/flows/ai-preparation-scheduling/schedule-contract.md).
   * @param {object} snapshot - bom/requirements: result of the ai-data snapshot service;
   *   schedule: {meta, kitchenConfiguration, queue}.
   * @param {{signal?: AbortSignal}} [options] - Stops the request before its time limit.
   * @returns {Promise<object>} The calculation result (status "ok").
   */
  async function calculate(kind, request, snapshot, { signal } = {}) {
    if (!KNOWN.has(kind)) throw new Error(`Unknown AI calculation: ${kind}`);
    if (!apiKey) {
      logger.error('AI_SERVICE_KEY is not configured: AI calculations are disabled.');
      throw unavailable('not_configured');
    }

    const timeout = AbortSignal.timeout(timeoutFor(kind, request, timeoutMs));
    let response;
    try {
      response = await fetchImpl(`${root}/service/${kind}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Api-Key': apiKey,
          // The Prolog server closes an idle connection after 2 s and fetch would reuse it for 4 s:
          // a calculation sent while it closes fails, and a POST is not repeated.
          Connection: 'close',
        },
        body: JSON.stringify({ request, snapshot }),
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw timedOut();
      throw unavailable('connection_failed');
    }

    const body = await readJson(response);

    if (response.status === 200) {
      if (body && body.status === 'ok') return body;
      throw unavailable('invalid_ai_response', 200);
    }
    if (response.status === 422 && body?.error) {
      const { code, message, details } = body.error;
      throw new AppError(
        message ?? 'The data needed for the calculation is invalid or incomplete.',
        422,
        details ?? null,
        code ?? 'AI_INVALID_DATA',
      );
    }
    if (response.status === 401 || response.status === 403) {
      logger.error('The AI service rejected the service key (check AI_SERVICE_KEY on both sides).');
      throw unavailable('service_auth_failed', response.status);
    }
    if (response.status === 400) {
      // The back end validates the same request: a 400 here is a contract mismatch, not user input.
      logger.error('The AI service rejected the request contract.', body?.error?.details);
    }
    throw unavailable(body ? 'ai_service_error' : 'invalid_ai_response', response.status);
  }

  return { calculate };
}
