import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { dash, useFormat } from '../shared/ai-format.js';
import '../ai-page.css';
import {
  activityRows,
  candidateRows,
  objectiveRows,
  searchNotes,
  signedSeconds,
  tableRows,
  timeAt,
} from './plan-details-model.js';
import PlanDiagnostics from './plan-diagnostics.jsx';

const seconds = (value) => (Number.isFinite(value) ? `${value} s` : '—');

/**
 * WEB11.4: what the AI calculated for a preparation plan: identifiers and versions, method, time
 * origin, objective totals in priority order, diagnostics, readiness of each table and activities.
 * Shared by the AI page and the 3D viewer page.
 */
export default function PlanDetails({ plan }) {
  const { result } = plan;
  if (!result) return null;
  return (
    <div data-testid="plan-details">
      <PlanIdentity plan={plan} />
      <PlanObjective result={result} />
      <PlanDiagnostics result={result} />
      <PlanTables plan={plan} />
      <PlanActivities plan={plan} />
    </div>
  );
}

function PlanIdentity({ plan }) {
  const { t, i18n } = useTranslation();
  const f = useFormat();
  const { result } = plan;
  const versions = plan.inputVersions ?? result.versions ?? {};
  const algorithm = result.algorithm ?? plan.algorithm;
  const origin = timeAt(result, 0);
  const items = [
    ['ai.prep.plan.id', plan.id && <code>{plan.id}</code>],
    [
      'ai.prep.plan.snapshot',
      <>
        <code>{dash(versions.snapshotId)}</code>
        <br />
        {f.at(plan.snapshotAt)}
      </>,
    ],
    [
      'ai.prep.plan.versions',
      t('ai.prep.plan.versionsValue', {
        resources: dash(versions.resourceConfigVersion),
        rules: dash(versions.ruleVersion),
      }),
    ],
    [
      'ai.prep.algorithm',
      <>
        {t(`ai.prep.algorithms.${algorithm?.name}`, {
          defaultValue: algorithm?.name,
        })}
        {Object.entries(algorithm?.parameters ?? {}).map(([name, value]) => (
          <div key={name}>
            {t(`ai.prep.parameters.${name}`, { defaultValue: name })}:{' '}
            {f.n(value)}
          </div>
        ))}
        {searchNotes(algorithm?.search).map(({ key, evaluated, total }) => (
          <div key={key}>
            {t(`ai.prep.details.${key}`, {
              evaluated: f.n(evaluated),
              total: f.n(total),
            })}
          </div>
        ))}
        {candidateRows(algorithm?.search).map((candidate) => (
          <div
            key={candidate.name}
            data-testid={`plan-candidate-${candidate.name}`}
          >
            {t(`ai.prep.details.${candidate.won ? 'winner' : 'notChosen'}`, {
              method: t(`ai.prep.algorithms.${candidate.name}`, {
                defaultValue: candidate.name,
              }),
              waiting: seconds(candidate.totalWaitingSeconds),
              gap: seconds(candidate.totalReadinessGapSeconds),
            })}
          </div>
        ))}
      </>,
    ],
    [
      'ai.prep.details.runtime',
      Number.isFinite(algorithm?.runtimeMs) && (
        <span data-testid="plan-runtime">
          {algorithm.runtimeMs < 1 ? '< 1' : f.n(algorithm.runtimeMs)} ms
        </span>
      ),
    ],
    [
      'ai.prep.details.origin',
      origin && (
        <>
          {new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            timeZoneName: 'short',
          }).format(origin)}
          <br />
          <code>{result.planOrigin}</code>
        </>
      ),
    ],
    ['ai.prep.plan.validUntil', plan.validUntil && f.at(plan.validUntil)],
  ];
  return (
    <dl className="ai-meta">
      {items
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

function PlanObjective({ result }) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t('ai.prep.details.objective')}</h3>
      <dl className="ai-meta">
        {objectiveRows(result).map(({ key, priority, value }) => (
          <div key={key} data-testid={`plan-${key}`}>
            <dt>
              {priority}. {t(`ai.prep.details.${key}`)}
            </dt>
            <dd>{seconds(value)}</dd>
          </div>
        ))}
        <div>
          <dt>{t('ai.prep.details.planFinishSeconds')}</dt>
          <dd>
            <Instant
              result={result}
              offset={result.objective?.planFinishSeconds}
            />
          </dd>
        </div>
      </dl>
      <p className="entity-hint">{t('ai.prep.details.objectiveHint')}</p>
    </>
  );
}

/** Clock time of an offset, with the offset of the contract. */
function Instant({ result, offset }) {
  const { i18n } = useTranslation();
  const at = timeAt(result, offset);
  if (!at) return '—';
  return (
    <>
      {new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
        timeStyle: 'medium',
      }).format(at)}{' '}
      <small>({signedSeconds(offset)})</small>
    </>
  );
}

/** Delivery marker of an order, or what the work is when it has none. */
function OrderLabel({ row }) {
  const { t } = useTranslation();
  if (row.special) {
    return (
      <span className="ai-tag ai-tag-warn">
        {t('ai.prep.details.specialPizza')}
      </span>
    );
  }
  return row.deliveryMarker ?? t('orders.nonTable');
}

function PlanTables({ plan }) {
  const { t } = useTranslation();
  const id = useId();
  const { result } = plan;
  return (
    <>
      <h3 id={id}>{t('ai.prep.details.tables')}</h3>
      <p className="entity-hint">{t('ai.prep.details.tablesHint')}</p>
      <div className="ai-scroll">
        <table className="ai-table" aria-labelledby={id}>
          <thead>
            <tr>
              <th scope="col">{t('ai.prep.queue.order')}</th>
              <th scope="col">{t('ai.prep.queue.confirmedAt')}</th>
              <th scope="col">{t('ai.prep.details.firstReady')}</th>
              <th scope="col">{t('ai.prep.details.lastReady')}</th>
              <th scope="col">{t('ai.prep.details.waiting')}</th>
              <th scope="col">{t('ai.prep.details.gap')}</th>
            </tr>
          </thead>
          <tbody>
            {tableRows(plan).map((table) => (
              <tr key={table.groupId}>
                <th scope="row">
                  <OrderLabel row={table} />
                  <br />
                  <code>{table.orderId ?? table.groupId}</code>
                  {table.completedPizzas > 0 && (
                    <>
                      <br />
                      <small>
                        {t('ai.prep.details.completed', {
                          count: table.completedPizzas,
                        })}
                      </small>
                    </>
                  )}
                </th>
                <td>
                  <Instant result={result} offset={table.confirmedOffset} />
                </td>
                <td>
                  <Instant result={result} offset={table.firstReadyOffset} />
                </td>
                <td>
                  <Instant result={result} offset={table.lastReadyOffset} />
                  {Number.isFinite(table.protectedDeadlineOffset) && (
                    <div>
                      {t('ai.prep.details.deadline')}{' '}
                      <Instant
                        result={result}
                        offset={table.protectedDeadlineOffset}
                      />
                    </div>
                  )}
                  {table.finishesAfterHorizon && (
                    <div>
                      <span className="ai-tag ai-tag-warn">
                        {t('ai.prep.details.afterHorizon')}
                      </span>
                    </div>
                  )}
                </td>
                <td>{seconds(table.waitingSeconds)}</td>
                <td>{seconds(table.readinessGapSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function PlanActivities({ plan }) {
  const { t } = useTranslation();
  const { result } = plan;
  const interval = (activity, resource) => (
    <>
      {resource}
      <br />
      <Instant result={result} offset={activity.startOffset} /> →{' '}
      <Instant result={result} offset={activity.endOffset} />
    </>
  );
  const state = ({ assembly, cooking }) => {
    if (cooking.state === 'completed') return 'completed';
    return [assembly.state, cooking.state].some((s) => s && s !== 'planned')
      ? 'in_progress'
      : 'planned';
  };
  return (
    <details>
      <summary>
        {t('ai.prep.details.activities', {
          count: result.activities?.length ?? 0,
        })}
      </summary>
      <p className="entity-hint">{t('ai.prep.details.activitiesHint')}</p>
      <div className="ai-scroll">
        <table className="ai-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{t('ai.prep.details.pizza')}</th>
              <th scope="col">{t('ai.prep.details.release')}</th>
              <th scope="col">{t('ai.prep.details.assembly')}</th>
              <th scope="col">{t('ai.prep.details.duration')}</th>
              <th scope="col">{t('ai.prep.details.cooking')}</th>
              <th scope="col">{t('ai.prep.details.duration')}</th>
              <th scope="col">{t('ai.prep.details.state')}</th>
            </tr>
          </thead>
          <tbody>
            {activityRows(plan).map((row) => (
              <tr key={row.pizzaId}>
                <td>{dash(row.position)}</td>
                <th scope="row">
                  <OrderLabel row={row} />
                  <br />
                  <code>{row.pizzaId}</code>
                </th>
                <td>
                  <Instant result={result} offset={row.releaseOffset} />
                </td>
                <td>{interval(row.assembly, row.assembly.employeeId)}</td>
                <td>{seconds(row.assembly.duration)}</td>
                <td>
                  {interval(
                    row.cooking,
                    t('ai.prep.details.slot', {
                      oven: row.cooking.ovenId,
                      slot: row.cooking.slot,
                    })
                  )}
                </td>
                <td>{seconds(row.cooking.duration)}</td>
                <td>{t(`ai.prep.details.states.${state(row)}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
