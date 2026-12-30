import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  clockOffset,
  comparisonTables,
  ganttOf,
  pizzaRows,
} from './comparison-model.js';
import { timeAt } from './plan-details-model.js';
import './plan-gantt.css';

/**
 * AI12.14: Gantt chart of several plans. Each employee and each oven slot is a row with one lane
 * per method, on the same time scale, so the same resource is compared at a glance. Choosing a
 * table marks its pizzas in every lane. The same times are in the table below the chart.
 */
export default function PlanGantt({ comparison }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [table, setTable] = useState('');
  const [tip, setTip] = useState(null);
  const chart = ganttOf(comparison);
  if (!chart) return null;

  const span = Math.max(1, chart.end - chart.start);
  const percent = (seconds) => `${(seconds / span) * 100}%`;
  const at = (offset) => percent(offset - chart.start);
  const methodName = (name) =>
    t(`ai.prep.algorithms.${name}`, { defaultValue: name });
  const tables = comparisonTables(comparison);
  const tableName = ({ groupId, deliveryMarker }) =>
    `${deliveryMarker ?? t('orders.nonTable')} (${groupId.slice(-6)})`;
  // The choice of a previous comparison may not exist in this one.
  const chosen = tables.some(({ groupId }) => groupId === table) ? table : '';
  const origin = timeAt(comparison, 0);

  const rowName = ({ type, id: resource, slot }) =>
    type === 'employee'
      ? t('ai.prep.compare.employee', { id: resource })
      : t('ai.prep.details.slot', { oven: resource, slot });
  const showTip = (bar, method) => (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    setTip({
      bar,
      method,
      // Kept inside the window: the tooltip is at most 18rem wide and centred on the bar.
      left: Math.min(
        window.innerWidth - 160,
        Math.max(160, box.left + box.width / 2)
      ),
      top: box.top,
    });
  };

  return (
    <section aria-labelledby={id}>
      <h3 id={id}>{t('ai.prep.compare.gantt')}</h3>
      <p className="entity-hint">
        {t('ai.prep.compare.ganttHint', {
          origin: origin
            ? new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
                timeStyle: 'medium',
              }).format(origin)
            : '—',
        })}
      </p>
      <div className="ai-row gantt-controls">
        <label htmlFor={`${id}-table`}>{t('ai.prep.compare.highlight')}</label>
        <select
          id={`${id}-table`}
          value={chosen}
          onChange={(event) => setTable(event.target.value)}
        >
          <option value="">{t('ai.prep.compare.noHighlight')}</option>
          {tables.map((item) => (
            <option key={item.groupId} value={item.groupId}>
              {tableName(item)}
            </option>
          ))}
        </select>
        <ul className="gantt-legend">
          <li>
            <span className="gantt-key" />
            {t('ai.prep.details.states.planned')}
          </li>
          <li>
            <span className="gantt-key gantt-started" />
            {t('ai.prep.compare.started')}
          </li>
          <li>
            <span className="gantt-key gantt-chosen" />
            {t('ai.prep.compare.chosen')}
          </li>
        </ul>
      </div>

      <div
        className="ai-scroll gantt"
        role="region"
        tabIndex={0}
        aria-labelledby={id}
        onScroll={() => setTip(null)}
      >
        <div
          className="gantt-body"
          style={{ '--gantt-width': `${chart.minWidth}px` }}
        >
          <div className="gantt-line gantt-axis" aria-hidden="true">
            <span className="gantt-label" />
            <span className="gantt-plot">
              {chart.ticks.map((tick) => (
                <span
                  key={tick}
                  className="gantt-tick"
                  style={{ left: at(tick) }}
                >
                  {clockOffset(tick)}
                </span>
              ))}
            </span>
          </div>
          {chart.rows.map((row) => (
            <div
              key={`${row.type}-${row.id}-${row.slot}`}
              className="gantt-row"
              data-testid={`gantt-${row.id}${row.slot ? `-${row.slot}` : ''}`}
            >
              <h4 className="gantt-resource">
                <span>{rowName(row)}</span>
              </h4>
              {row.lanes.map(({ method, bars }) => (
                <div key={method} className="gantt-line" data-method={method}>
                  <span className="gantt-label">{methodName(method)}</span>
                  <span className="gantt-plot" aria-hidden="true">
                    {chart.ticks.map((tick) => (
                      <span
                        key={tick}
                        className={`gantt-grid ${tick === 0 ? 'gantt-origin' : ''}`}
                        style={{ left: at(tick) }}
                      />
                    ))}
                    {bars.map((bar) => (
                      <span
                        key={bar.pizzaId}
                        className={[
                          'gantt-bar',
                          bar.started && 'gantt-started',
                          chosen === bar.groupId && 'gantt-chosen',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        data-pizza={bar.pizzaId}
                        style={{
                          left: at(bar.start),
                          width: percent(bar.end - bar.start),
                        }}
                        onMouseEnter={showTip(bar, method)}
                        onMouseLeave={() => setTip(null)}
                        onClick={() =>
                          setTable(chosen === bar.groupId ? '' : bar.groupId)
                        }
                      >
                        {bar.deliveryMarker}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {tip && (
        <div
          className="gantt-tip"
          role="presentation"
          style={{ left: tip.left, top: tip.top }}
        >
          <strong>{tableName(tip.bar)}</strong>
          <br />
          {t(`ai.prep.details.${tip.bar.kind}`)}: {clockOffset(tip.bar.start)} →{' '}
          {clockOffset(tip.bar.end)} ({tip.bar.end - tip.bar.start} s)
          <br />
          {methodName(tip.method)}
          <br />
          <code>{tip.bar.pizzaId}</code>
        </div>
      )}
      <ComparisonTimes
        comparison={comparison}
        methods={chart.methods}
        methodName={methodName}
        tableName={tableName}
      />
    </section>
  );
}

/** The times of the chart as text, for who can not see or point at the bars. */
function ComparisonTimes({ comparison, methods, methodName, tableName }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const interval = ({ startOffset, endOffset }) =>
    `${clockOffset(startOffset)} → ${clockOffset(endOffset)}`;
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t('ai.prep.compare.times')}</summary>
      {open && (
        <div className="ai-scroll">
          <table className="ai-table" aria-label={t('ai.prep.compare.times')}>
            <thead>
              <tr>
                <th scope="col">{t('ai.prep.details.pizza')}</th>
                {methods.map((method) => (
                  <th key={method} scope="col">
                    {methodName(method)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pizzaRows(comparison).map((row) => (
                <tr key={row.pizzaId}>
                  <th scope="row">
                    {tableName(row)}
                    <br />
                    <code>{row.pizzaId}</code>
                  </th>
                  {methods.map((method) => {
                    const activity = row.byMethod[method];
                    if (!activity) return <td key={method}>—</td>;
                    const { assembly, cooking } = activity;
                    return (
                      <td key={method}>
                        {assembly.employeeId}: {interval(assembly)}
                        <br />
                        {t('ai.prep.details.slot', {
                          oven: cooking.ovenId,
                          slot: cooking.slot,
                        })}
                        : {interval(cooking)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
