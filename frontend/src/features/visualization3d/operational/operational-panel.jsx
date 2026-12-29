import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import '../../../shared/ui/entity/entity.css';
import PendingFeedState from '../../orders/pending-feed-state.jsx';
import { usePendingFeed } from '../../orders/use-pending-feed.js';
import ConfirmTransitionDialog from '../../orders/progress/confirm-transition-dialog.jsx';
import PizzaProgressAction from '../../orders/progress/pizza-progress-action.jsx';
import PizzaProgressState from '../../orders/progress/pizza-progress-state.jsx';
import { plannedCooking } from '../../orders/progress/pizza-progress.js';
import { usePizzaProgress } from '../../orders/progress/use-pizza-progress.js';
import { ReportingBlock, operationalWork } from './operational-mode.js';
import { useReportingBlock } from './use-reporting-block.js';
import './operational.css';

/**
 * BCK17: the started pizzas and the next transition of each one. Nothing is sent without a
 * confirmation of the user, and the events of the viewer are never sent.
 *
 * @param {{plan: object|null, unavailable: string|null, playback: object|null,
 *   pizzaId?: string|null}} props - `pizzaId`: pizza to highlight (WEB08).
 */
export default function OperationalPanel({
  plan,
  unavailable,
  playback,
  pizzaId = null,
}) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const titleRef = useRef(null);
  const [confirming, setConfirming] = useState(null);
  const viewerBlock = useReportingBlock(
    playback,
    plan?.result?.versions?.snapshotId
  );

  const feed = usePendingFeed();
  const rows = feed.pizzas;
  const progress = usePizzaProgress(rows);
  const { started, waiting } = operationalWork(rows, progress.executions, plan);

  const blockedText = unavailable
    ? t(`kitchenConfig.viewer.operational.unavailable.${unavailable}`)
    : viewerBlock
      ? t(`kitchenConfig.viewer.operational.blocked.${viewerBlock}`)
      : feed.lastSyncAt && !feed.isCurrent
        ? t(
            `kitchenConfig.viewer.operational.blocked.${ReportingBlock.NOT_CURRENT}`
          )
        : null;

  function onRecorded(...event) {
    progress.onRecorded(...event);
    // The button that opened the dialog is about to change.
    titleRef.current?.focus({ preventScroll: true });
  }

  return (
    <section
      className="kitchen-operational"
      aria-labelledby="kitchen-operational-title"
      data-testid="operational-panel"
    >
      <h2 id="kitchen-operational-title" ref={titleRef} tabIndex={-1}>
        {t('kitchenConfig.viewer.operational.title')}
      </h2>
      {blockedText && (
        <p
          className="message message-warning"
          role="status"
          data-testid="reporting-blocked"
        >
          {blockedText}
        </p>
      )}
      <PendingFeedState
        feed={feed}
        isEmpty={started.length === 0}
        emptyText={t('kitchenConfig.viewer.operational.empty')}
      >
        <div className="entity-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('orders.queue.sequence')}</th>
                <th scope="col">{t('orders.pizza')}</th>
                <th scope="col">{t('orders.status')}</th>
                <th scope="col">
                  {t('kitchenConfig.viewer.operational.next')}
                </th>
              </tr>
            </thead>
            <tbody>
              {started.map(({ row, execution }) => {
                const failed = progress.failed.has(row.workItemId);
                return (
                  <tr
                    key={row.workItemId}
                    className={
                      row.workItemId === pizzaId ? 'is-selected' : undefined
                    }
                    aria-current={
                      row.workItemId === pizzaId ? 'true' : undefined
                    }
                  >
                    <td>{row.acceptanceSeq}</td>
                    <td>
                      <strong>{mt(row.item?.pizza?.name)}</strong> —{' '}
                      {mt(row.item?.size?.name)}
                      <div className="entity-hint">
                        <code>{row.workItemId}</code>
                      </div>
                    </td>
                    <td>
                      <PizzaProgressState
                        execution={execution}
                        failed={failed}
                        plan={plan}
                      />
                    </td>
                    <td>
                      <PizzaProgressAction
                        row={row}
                        execution={execution}
                        outsidePlan={!plannedCooking(plan, row.workItemId)}
                        disabled={
                          Boolean(blockedText) || !feed.isCurrent || failed
                        }
                        onOpen={setConfirming}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </PendingFeedState>
      {waiting > 0 && (
        <p className="entity-hint">
          {t('kitchenConfig.viewer.operational.waiting', { count: waiting })}{' '}
          <Link to="/pizza-queue">{t('nav.pizzaQueue')}</Link>
        </p>
      )}

      {confirming && (
        <ConfirmTransitionDialog
          key={`${confirming.execution.id}:${confirming.transition}`}
          {...confirming}
          planned={plannedCooking(plan, confirming.row.workItemId)}
          blockedText={blockedText}
          keyOf={progress.keyOf}
          onRecorded={onRecorded}
          onFailed={progress.readAgain}
          onClose={() => setConfirming(null)}
        />
      )}
    </section>
  );
}
