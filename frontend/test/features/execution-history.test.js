import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_FILTERS,
  correctionBody,
  correctionErrorKey,
  correctionValues,
  durationText,
  historyPagination,
  historyQuery,
  toLocalInput,
} from '../../src/features/orders/history/execution-history.js';
import { messages } from '../../src/shared/i18n/message.js';

const at = (seconds, ms = 0) =>
  new Date(Date.UTC(2026, 11, 10, 10, 0, seconds, ms)).toISOString();
const ORDER_ID = '507f1f77bcf86cd799439011';
const execution = {
  id: 'execution-1',
  revision: 2,
  activities: [
    {
      stage: 'ASSEMBLY',
      startedAt: at(0, 250),
      endedAt: at(55, 999),
      resource: { employeeId: 'emp-1' },
    },
    {
      stage: 'COOKING',
      startedAt: at(60),
      endedAt: at(140),
      resource: { ovenId: 'oven-1', slot: 1 },
    },
  ],
};

describe('Preparation history: filters (BCK18)', () => {
  const query = (filters, page) =>
    historyQuery({ ...EMPTY_FILTERS, ...filters }, page);

  it('sends only the chosen filters, with the times in UTC', () => {
    assert.deepEqual(query({}), {
      params: { page: 1, pageSize: 25 },
      errors: {},
    });
    const from = toLocalInput(at(0));
    const { params, errors } = query(
      {
        from,
        to: toLocalInput(at(30)),
        orderId: ` ${ORDER_ID.toUpperCase()} `,
        resourceId: 'oven-1',
        status: 'COMPLETED',
      },
      3
    );
    assert.deepEqual(errors, {});
    assert.deepEqual(params, {
      page: 3,
      pageSize: 25,
      from: at(0),
      to: at(30),
      orderId: ORDER_ID,
      resourceId: 'oven-1',
      status: 'COMPLETED',
    });
  });

  it('reports a malformed order and an empty period', () => {
    assert.equal(
      query({ orderId: '123' }).errors.orderId.type,
      'string.pattern.base'
    );
    const time = '2026-12-10T10:00';
    assert.equal(
      query({ from: time, to: time }).errors.to.type,
      'invalidPeriod'
    );
    assert.deepEqual(query({ to: time }).errors, {});
  });

  it('describes the page of the API', () => {
    const goTo = () => {};
    const page = {
      page: 2,
      pageSize: 25,
      total: 51,
      items: Array(25).fill({}),
    };
    assert.deepEqual(historyPagination(page, goTo), {
      page: 2,
      pages: 3,
      total: 51,
      from: 26,
      to: 50,
      goTo,
    });
    const empty = historyPagination(
      { page: 1, pageSize: 25, total: 0, items: [] },
      goTo
    );
    assert.deepEqual([empty.pages, empty.from, empty.to], [1, 0, 0]);
  });

  it('writes durations in minutes and seconds', () => {
    assert.equal(durationText(null), null);
    assert.deepEqual(durationText(0).params, { seconds: 0 });
    assert.deepEqual(durationText(59).params, { seconds: 59 });
    assert.deepEqual(durationText(125).params, { minutes: 2, seconds: 5 });
  });
});

describe('Preparation history: corrections (BCK18)', () => {
  const body = (changes, reason = ' Recorded late ') =>
    correctionBody(
      execution,
      { ...correctionValues(execution), ...changes },
      reason
    );

  it('sends only what the user changed, with the revision on screen', () => {
    assert.deepEqual(
      body({
        'assembly.employeeId': 'emp-2',
        'cooking.slot': '2',
        'cooking.endedAt': toLocalInput(at(135)),
      }),
      {
        revision: 2,
        reason: 'Recorded late',
        assembly: { employeeId: 'emp-2' },
        cooking: { slot: 2, endedAt: at(135) },
      }
    );
  });

  it('never sends a time that was only shown without its milliseconds', () => {
    assert.equal(body({}), null);
    assert.deepEqual(body({ 'cooking.slot': '2' }).assembly, undefined);
  });

  it('has a text for every field and refusal in both languages', () => {
    const codes = Object.keys(messages.en.orders.history.correctionErrors);
    assert.ok(codes.length > 0);
    for (const code of codes) assert.ok(correctionErrorKey({ code }), code);
    assert.equal(correctionErrorKey({ code: 'X' }), null);
    assert.equal(correctionErrorKey(null), null);
    for (const language of ['en', 'pt']) {
      const { fields, correctionErrors } = messages[language].orders.history;
      for (const field of Object.keys(correctionValues(execution))) {
        const [stage, name] = field.split('.');
        assert.equal(typeof fields[stage][name], 'string', field);
      }
      assert.deepEqual(Object.keys(correctionErrors), codes);
    }
  });
});
