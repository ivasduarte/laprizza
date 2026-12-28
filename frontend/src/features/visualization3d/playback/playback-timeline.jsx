import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { buildTimeline, timelineShare } from './timeline-model.js';
import { formatSimTime } from './simulated-pizzas.js';

const percent = (share) => `${(share * 100).toFixed(3)}%`;

/**
 * Timeline linked to the 3D scene (VIS08): assembly employees and oven slots
 * with the planned activity bars and a cursor at the current simulated time.
 * Bars under the cursor are highlighted, like the employee labels in 3D, and
 * so are the bars of the selected pizza (WEB08).
 */
export default function PlaybackTimeline({
  playback,
  simTime,
  pizzaId = null,
}) {
  const { t } = useTranslation();
  const plan = playback.plan;
  const timeline = useMemo(
    () =>
      buildTimeline(
        plan,
        playback.mapping,
        (pizzaId) => playback.pizzas.get(pizzaId)?.special ?? false
      ),
    [plan, playback]
  );

  if (!plan || timeline.end === 0) {
    return (
      <p className="viewer-timeline-empty">
        {t('kitchenConfig.viewer.playback.timelineEmpty')}
      </p>
    );
  }
  const cursor = percent(timelineShare(simTime, timeline.end));

  return (
    <div
      className="viewer-timeline"
      role="table"
      aria-label={t('kitchenConfig.viewer.playback.timeline')}
      data-testid="playback-timeline"
    >
      {timeline.rows.map((row) => (
        <div key={row.id} className="viewer-timeline-row" role="row">
          <span className="viewer-timeline-label" role="rowheader">
            {row.colour && (
              <span
                className="viewer-timeline-swatch"
                style={{ background: row.colour }}
              />
            )}
            {row.label}
          </span>
          <span className="viewer-timeline-track" role="cell">
            {row.bars.map((bar) => {
              const active = bar.start <= simTime && simTime < bar.end;
              return (
                <span
                  key={`${bar.pizzaId}-${bar.start}`}
                  className={`viewer-timeline-bar viewer-timeline-${row.kind}${
                    active ? ' active' : ''
                  }${bar.special ? ' special' : ''}${
                    bar.pizzaId === pizzaId ? ' selected' : ''
                  }`}
                  aria-current={bar.pizzaId === pizzaId ? 'true' : undefined}
                  style={{
                    left: percent(bar.start / timeline.end),
                    width: percent((bar.end - bar.start) / timeline.end),
                    ...(row.colour ? { background: row.colour } : {}),
                  }}
                  title={`${bar.pizzaId}: ${formatSimTime(bar.start)} - ${formatSimTime(bar.end)}`}
                >
                  {bar.special ? t('viewerPlan.special.short') : bar.label}
                </span>
              );
            })}
            <span className="viewer-timeline-cursor" style={{ left: cursor }} />
          </span>
        </div>
      ))}
    </div>
  );
}
