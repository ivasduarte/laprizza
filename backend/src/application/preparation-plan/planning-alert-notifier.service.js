import { AlertReason } from '../../domain/preparation-plan/planning-alert.domain.js';
import * as defaultNoticeRepository from '../../infrastructure/preparation-plan/planning-alert-notice.repository.js';
import { buildPlanningAlertEmail } from './planning-alert-email.js';

export const DEFAULT_CHECK_INTERVAL_SECONDS = 30;

/** Each situation is followed on its own: both can be on at the same time. */
const SITUATIONS = Object.freeze([
  {
    reason: AlertReason.WAIT_TIME,
    isOn: ({ oldestOrder, maxWaitSeconds }) =>
      oldestOrder !== null && oldestOrder.waitingSeconds >= maxWaitSeconds,
  },
  {
    reason: AlertReason.ORDER_COUNT,
    isOn: ({ waitingOrders, minOrders }) => waitingOrders >= minOrders,
  },
]);

/**
 * Tells the active Managers, by e-mail, when a situation of the plan confirmation alert starts.
 * It is told only once while it lasts. If no e-mail could be sent, it is tried again in the
 * next check.
 */
export function createPlanningAlertNotifier({
  planningAlertService,
  listManagerEmails,
  emailService,
  noticeRepository = defaultNoticeRepository,
  intervalSeconds = DEFAULT_CHECK_INTERVAL_SECONDS,
  clock = { now: () => new Date() },
  timers = { setInterval, clearInterval },
  logger = console,
}) {
  let timer = null;
  let checking = false;

  /** One e-mail per Manager, so that nobody sees the other addresses. */
  async function sendToManagers(message) {
    const recipients = await listManagerEmails();
    const results = await Promise.allSettled(
      recipients.map((to) => emailService.send({ to, ...message })),
    );
    const failed = results.filter(({ status }) => status === 'rejected');
    if (failed.length > 0) {
      logger.error(
        `Plan confirmation alert: ${failed.length} of ${results.length} e-mail(s) not sent.`,
        failed[0].reason,
      );
    }
    return results.length - failed.length;
  }

  async function follow({ reason, isOn }, alert) {
    const at = clock.now();
    if (!isOn(alert)) {
      await noticeRepository.endNotice({ reason, at });
      return 0;
    }
    if (!(await noticeRepository.startNotice({ reason, at }))) return 0;

    let sent = 0;
    try {
      sent = await sendToManagers(buildPlanningAlertEmail(reason, alert));
    } finally {
      if (sent === 0) await noticeRepository.endNotice({ reason, at });
    }
    return sent;
  }

  /** @returns {Promise<number>} E-mails sent. Never rejects: a failure is logged. */
  async function check() {
    if (checking) return 0;
    checking = true;
    try {
      const alert = await planningAlertService.getAlert();
      let sent = 0;
      for (const situation of SITUATIONS) sent += await follow(situation, alert);
      return sent;
    } catch (err) {
      logger.error('Plan confirmation alert: the check failed.', err);
      return 0;
    } finally {
      checking = false;
    }
  }

  function start() {
    if (timer) return;
    timer = timers.setInterval(check, intervalSeconds * 1000);
    timer?.unref?.();
  }

  function stop() {
    if (timer) timers.clearInterval(timer);
    timer = null;
  }

  return { check, start, stop };
}
