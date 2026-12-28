import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetPizzaQueue } from '../../../api/generated/orders/orders';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import QueryState from '../../../shared/ui/entity/query-state.jsx';
import '../../../shared/ui/entity/entity.css';
import {
  QUEUE_REFRESH_MS,
  QUEUE_STATUSES,
  queueStatusParam,
} from '../../orders/order-views.js';
import ConfirmTransitionDialog from '../../orders/progress/confirm-transition-dialog.jsx';
import PizzaProgressAction from '../../orders/progress/pizza-progress-action.jsx';
import PizzaProgressState from '../../orders/progress/pizza-progress-state.jsx';
import { plannedCooking } from '../../orders/progress/pizza-progress.js';
import { usePizzaProgress } from '../../orders/progress/use-pizza-progress.js';
import { operationalWork } from './operational-mode.js';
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

  const queue = useGetPizzaQueue(
    { status: queueStatusParam(QUEUE_STATUSES) },
    { query: { refetchInterval: QUEUE_REFRESH_MS } }
  );
  const rows = queue.data ?? [];
  const progress = usePizzaProgress(rows);
  const { started, waiting } = operationalWork(rows, progress.executions, plan);

  const blockedText = unavailable
    ? t(`kitchenConfig.viewer.operational.unavailable.${unavailable}`)
    : viewerBlock
      ? t(`kitchenConfig.viewer.operational.blocked.${viewerBlock}`)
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
      <QueryState
        query={queue}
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
                          Boolean(blockedText) || queue.isError || failed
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
      </QueryState>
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
