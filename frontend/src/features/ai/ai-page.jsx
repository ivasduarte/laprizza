import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ForecastsPanel from './forecasts/forecasts-panel.jsx';
import SuppliersPanel from './suppliers/suppliers-panel.jsx';
import PlanningPanel from './planning/planning-panel.jsx';
import RunsPanel from './runs/runs-panel.jsx';
import './ai-page.css';

const TABS = ['forecasts', 'suppliers', 'execution', 'results'];

/**
 * WEB07 "AI configuration and execution" (MANAGER only: the route requires forecasts:read and
 * the back end authorizes every request). Every calculation is a simulation: stock is never
 * changed and no purchase order is created.
 */
export default function AiPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('forecasts');

  const [visited, setVisited] = useState(() => new Set(['forecasts']));
  const show = (id) => {
    setTab(id);
    setVisited((prev) => (preset.has(id) ? prev : new Set(prev).add(id)));
  };

  const [preset, setPreset] = useState(null); // { forecastId, key }
  const [openRunId, setOpenRunId] = useState(null);
  const tabRefs = useRef({});

  const select = (id) => {
    show(id);
    tabRefs.current[id]?.focus();
  };

  // Roving focus of the WAI-ARIA tabs pattern (arrows, Home, End).
  function onKeyDown(event) {
    const index = TABS.indexOf(tab);
    const moves = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      select(TABS[moves[event.key]]);
    }
  }

  const runWith = (forecast) => {
    setPreset({ forecastId: forecast.id, key: `${forecast.id}-${Date.now()}` });
    show('execution');
  };
  const openRun = (runId) => {
    setOpenRunId(runId);
    show('results');
  };

  return (
    <>
      <h1>{t('ai.title')}</h1>
      <p>{t('ai.intro')}</p>
      <p className="message message-warning">{t('ai.ui.simulationBanner')}</p>

      <div
        className="ai-tabs"
        role="tablist"
        aria-label={t('ai.sections')}
        onKeyDown={onKeyDown}
      >
        {TABS.map((id) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${id}`}
            className="ai-tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => show(id)}
          >
            {t(`ai.tabs.${id}`)}
          </button>
        ))}
      </div>

      {TABS.map((id) => (
        <section
          key={id}
          role="tabpanel"
          id={`panel-${id}`}
          aria-labelledby={`tab-${id}`}
          hidden={tab !== id}
        >
          {visited.has(id) && id === 'forecasts' && (
            <ForecastsPanel onRun={runWith} />
          )}
          {visited.has(id) && id === 'suppliers' && <SuppliersPanel />}
          {visited.has(id) && id === 'execution' && (
            <PlanningPanel
              key={preset?.key ?? 'default'}
              preset={preset}
              onOpenRun={openRun}
            />
          )}
          {visited.has(id) && id === 'results' && (
            <RunsPanel key={openRunId ?? 'none'} openRunId={openRunId} />
          )}
        </section>
      ))}
    </>
  );
}
