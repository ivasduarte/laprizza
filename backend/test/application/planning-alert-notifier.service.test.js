import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningAlertNotifier } from '../../src/application/preparation-plan/planning-alert-notifier.service.js';

const AT = new Date('2026-12-14T12:03:00.000Z');
const MANAGERS = ['a@laprizza.pt', 'b@laprizza.pt'];

/** The alert for some waiting orders, the oldest of them waiting for `seconds`. */
const alertOf = (orders, seconds = 0) => ({
  waitingOrders: orders,
  oldestOrder:
    orders > 0 ? { id: 'order-1', deliveryMarker: 'M07', waitingSeconds: seconds } : null,
  minOrders: 5,
  maxWaitSeconds: 180,
});

function setup({ alert = alertOf(0), managers = MANAGERS } = {}) {
  const on = new Set();
  const state = { alert };
  const deps = {
    planningAlertService: { getAlert: mock.fn(async () => state.alert) },
    listManagerEmails: mock.fn(async () => managers),
    emailService: { send: mock.fn(async () => {}) },
    noticeRepository: {
      startNotice: mock.fn(async ({ reason }) => !on.has(reason) && Boolean(on.add(reason))),
      endNotice: mock.fn(async ({ reason }) => on.delete(reason)),
    },
    timers: { setInterval: mock.fn(() => ({ unref: mock.fn() })), clearInterval: mock.fn() },
    logger: { error: mock.fn() },
  };
  const notifier = createPlanningAlertNotifier({ ...deps, clock: { now: () => AT } });
  const sent = () => deps.emailService.send.mock.calls.map((call) => call.arguments[0]);
  return { notifier, state, on, sent, ...deps };
}

test('BCK14: every Manager gets an own e-mail when the oldest order waited 3 minutes', async () => {
  const { notifier, sent, noticeRepository } = setup({ alert: alertOf(1, 180) });

  assert.equal(await notifier.check(), 2);

  assert.deepEqual(
    sent().map(({ to }) => to),
    MANAGERS,
  );
  assert.match(sent()[0].subject, /Encomenda M07/);
  assert.match(sent()[0].text, /está à espera há 3 minutos/);
  assert.deepEqual(noticeRepository.startNotice.mock.calls[0].arguments, [
    { reason: 'WAIT_TIME', at: AT },
  ]);
});

test('BCK14: nobody is told before 3 minutes and with fewer than 5 orders', async () => {
  const { notifier, sent } = setup({ alert: alertOf(4, 179) });
  assert.equal(await notifier.check(), 0);
  assert.equal(sent().length, 0);
});

test('BCK14: the e-mail is not repeated while the situation lasts, only when it starts again', async () => {
  const { notifier, state, sent } = setup({ alert: alertOf(5, 10) });

  await notifier.check();
  state.alert = alertOf(7, 60);
  await notifier.check();
  assert.equal(sent().length, 2); // one for each Manager

  state.alert = alertOf(0);
  assert.equal(await notifier.check(), 0);
  state.alert = alertOf(6, 10);
  assert.equal(await notifier.check(), 2);
  assert.match(sent()[2].text, /Há 6 encomendas/);
});

test('BCK14: each situation is told on its own, also when both are on', async () => {
  const { notifier, state, sent } = setup({ alert: alertOf(5, 10) });

  await notifier.check();
  state.alert = alertOf(5, 200);
  await notifier.check();

  assert.deepEqual(
    sent().map(({ text }) => text.split('\n')[0]),
    [
      'Há 5 encomendas à espera de confirmação do plano.',
      'Há 5 encomendas à espera de confirmação do plano.',
      'A encomenda M07 está à espera há 3 minutos.',
      'A encomenda M07 está à espera há 3 minutos.',
    ],
  );
  const together = setup({ alert: alertOf(5, 200) });
  assert.equal(await together.notifier.check(), 4);
});

test('BCK14: when no e-mail could be sent, the next check tries again', async () => {
  const { notifier, emailService, logger, on } = setup({ alert: alertOf(1, 200) });
  emailService.send.mock.mockImplementation(async () => {
    throw new Error('ECONNREFUSED');
  });

  assert.equal(await notifier.check(), 0);
  assert.equal(on.size, 0);
  assert.match(logger.error.mock.calls[0].arguments[0], /2 of 2 e-mail\(s\) not sent/);

  emailService.send.mock.mockImplementation(async () => {});
  assert.equal(await notifier.check(), 2);
});

test('BCK14: a failure for one Manager does not stop or repeat the other e-mails', async () => {
  const { notifier, emailService, logger } = setup({ alert: alertOf(1, 200) });
  emailService.send.mock.mockImplementation(async ({ to }) => {
    if (to === MANAGERS[0]) throw new Error('Mailbox unavailable');
  });

  assert.equal(await notifier.check(), 1);
  assert.equal(await notifier.check(), 0);
  assert.equal(emailService.send.mock.callCount(), 2);
  assert.match(logger.error.mock.calls[0].arguments[0], /1 of 2/);
});

test('BCK14: without Managers, or if they cannot be read, the situation is not marked as told', async () => {
  const none = setup({ alert: alertOf(1, 200), managers: [] });
  assert.equal(await none.notifier.check(), 0);
  assert.equal(none.on.size, 0);

  const failing = setup({ alert: alertOf(1, 200) });
  failing.listManagerEmails.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });
  assert.equal(await failing.notifier.check(), 0);
  assert.equal(failing.on.size, 0);
  assert.equal(failing.logger.error.mock.callCount(), 1);
});

test('BCK14: a failed check is logged and does not stop the next one', async () => {
  const { notifier, planningAlertService, logger } = setup({ alert: alertOf(1, 200) });
  planningAlertService.getAlert.mock.mockImplementationOnce(async () => {
    throw new Error('Database offline');
  });

  assert.equal(await notifier.check(), 0);
  assert.match(logger.error.mock.calls[0].arguments[0], /the check failed/);
  assert.equal(await notifier.check(), 2);
});

test('BCK14: a check does nothing while another one is running', async () => {
  const { notifier, planningAlertService } = setup({ alert: alertOf(1, 200) });

  assert.deepEqual(await Promise.all([notifier.check(), notifier.check()]), [2, 0]);
  assert.equal(planningAlertService.getAlert.mock.callCount(), 1);
});

test('BCK14: it checks every 30 seconds, with one timer, until it is stopped', async () => {
  const { notifier, timers, sent } = setup({ alert: alertOf(5) });

  notifier.start();
  notifier.start();
  assert.equal(timers.setInterval.mock.callCount(), 1);
  const [check, interval] = timers.setInterval.mock.calls[0].arguments;
  assert.equal(interval, 30_000);
  // The timer does not keep the process alive.
  const timer = timers.setInterval.mock.calls[0].result;
  assert.equal(timer.unref.mock.callCount(), 1);
  await check();
  assert.equal(sent().length, 2);

  notifier.stop();
  notifier.stop();
  assert.equal(timers.clearInterval.mock.callCount(), 1);
  assert.equal(timers.clearInterval.mock.calls[0].arguments[0], timer);
  notifier.start();
  assert.equal(timers.setInterval.mock.callCount(), 2);
});
