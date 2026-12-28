import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useKitchenConfiguration } from './use-kitchen-configuration.js';
import KitchenScene from '../visualization3d/kitchen-scene.jsx';
import Loading from '../../shared/ui/feedback/loading.jsx';
import { summarizeLayout } from '../visualization3d/layout-summary.js';
import ErrorBoundary from '../../shared/ui/feedback/error-boundary.js';
import { useKitchenPlayback } from '../visualization3d/playback/use-kitchen-playback.js';
import { usePlanPlayback } from '../visualization3d/plan/use-plan-playback.js';
import {
  kitchenOf,
  resourcesChanged,
} from '../visualization3d/plan/plan-model.js';
import PlanNotes from '../visualization3d/plan/plan-notes.jsx';
import ModeSwitch from '../visualization3d/operational/mode-switch.jsx';
import OperationalPanel from '../visualization3d/operational/operational-panel.jsx';
import SelectedPizzaNote from '../visualization3d/operational/selected-pizza-note.jsx';
import { KitchenMode } from '../visualization3d/operational/operational-mode.js';
import { useOperationalMode } from '../visualization3d/operational/use-operational-mode.js';

/**
 * Integration point of the 3D Visualization module (VIS01-VIS07).
 *
 * It fetches the active kitchen configuration from `GET /kitchen-configurations/active`
 * when it is mounted and renders a placeholder until the Three.js scene is plugged in.
 * The parent changes its React key to force a remount (ADR-0032), which triggers a new fetch.
 * When no configuration is active (404) it shows an explicit empty state and never falls
 * back to a hardcoded layout (ADR-0030).
 *
 * The assembly line referenced by the kitchen (content.assemblyLine) is resolved too. If it
 * cannot be loaded, the kitchen is still shown with a visible warning, never with another line.
 *
 * With `withPlayback` (3D Visualization page), the assembly-line playback of VIS08 is
 * created for the loaded kitchen and disposed when the viewer unmounts. Users who can record
 * progress may also enter the operational mode there (BCK17).
 *
 * With a `plan` (WEB11.5) it loads the configuration that plan was calculated with, instead of the
 * active one, and plays the plan. The parent changes the key to show another plan, and passes in
 * `latestKitchen` that configuration as last read. If its resources change, the kitchen is loaded
 * again and the viewer blocks the plan. The plan, its notes and its `planDetails` belong to the
 * demonstration mode: the operational mode only shows the Active plan. `pizzaId` is the pizza to
 * highlight in either mode (WEB08).
 */
export default function KitchenViewer({
  withPlayback = false,
  plan = null,
  latestKitchen = null,
  planDetails = null,
  pizzaId = null,
}) {
  const { t } = useTranslation();
  const {
    activeConfig,
    assemblyLine,
    assemblyLineError,
    loading,
    error,
    loadActive,
    loadById,
  } = useKitchenConfiguration();
  const operational = useOperationalMode({
    enabled: withPlayback,
    kitchen: activeConfig,
    assemblyLine,
  });
  const playback = useKitchenPlayback(
    withPlayback ? activeConfig : null,
    assemblyLine,
    operational.session
  );

  // While loading, the kitchen may still be without its assembly line.
  const isOperational = operational.mode === KitchenMode.OPERATIONAL;
  usePlanPlayback(loading || isOperational ? null : playback, plan);

  const configurationId = kitchenOf(plan);
  const loadKitchen = useCallback(() => {
    // The error is already exposed through the hook state.
    (configurationId ? loadById(configurationId) : loadActive()).catch(
      () => {}
    );
  }, [loadActive, loadById, configurationId]);
  useEffect(() => loadKitchen(), [loadKitchen]);

  const mustReload = resourcesChanged(activeConfig, latestKitchen);
  useEffect(() => {
    if (mustReload) loadById(configurationId).catch(() => {});
  }, [mustReload, loadById, configurationId]);

  if (loading) return <Loading />;

  const summary = summarizeLayout(activeConfig, assemblyLine);

  if (error || !activeConfig) {
    return (
      <p className="message message-error" role="alert">
        {configurationId
          ? t('viewerPlan.kitchenUnavailable')
          : t(
              'kitchenConfig.viewer.empty',
              'No active kitchen configuration to display.'
            )}{' '}
        {configurationId && (
          <button type="button" className="secondary" onClick={loadKitchen}>
            {t('feedback.retry')}
          </button>
        )}
      </p>
    );
  }

  return (
    <>
      {operational.canOperate && (
        <ModeSwitch
          mode={operational.mode}
          unavailable={operational.unavailable}
          onChange={operational.setMode}
        />
      )}
      {withPlayback && pizzaId && (
        <SelectedPizzaNote
          pizzaId={pizzaId}
          operational={isOperational}
          plan={isOperational ? operational.plan : plan}
        />
      )}
      <div
        style={{
          width: '100%',
          // Fills most of the screen on every device without forcing a 600px canvas on phones.
          height: 'clamp(22rem, 70dvh, 56rem)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <p
          data-testid="viewer-active-config"
          style={{ margin: '0 0 0.25rem 0' }}
        >
          {t('kitchenConfig.viewer.showing', 'Showing')}:{' '}
          <strong>{activeConfig.name}</strong>
          {assemblyLine && (
            <>
              {' · '}
              {t('assemblyLine.viewer.showing', 'Assembly line')}:{' '}
              <strong data-testid="viewer-assembly-line">
                {assemblyLine.name}
              </strong>
            </>
          )}
        </p>

        <ul
          className="viewer-meta"
          aria-label={t('kitchenConfig.viewer.meta.title')}
        >
          {summary.dimensions && (
            <li>
              {t('kitchenConfig.viewer.meta.dimensions', summary.dimensions)}
            </li>
          )}
          <li>
            {t('kitchenConfig.viewer.meta.elements', {
              count: summary.elementCount,
            })}
          </li>
          {summary.line && (
            <li>
              {t('kitchenConfig.viewer.meta.lineElements', {
                count: summary.line.elementCount,
              })}
            </li>
          )}
          {summary.line?.wall && (
            <li>
              {t('kitchenConfig.viewer.meta.lineWall', {
                wall: t(`kitchenConfig.viewer.meta.walls.${summary.line.wall}`),
              })}
            </li>
          )}
        </ul>

        {plan && !isOperational && (
          <PlanNotes plan={plan} kitchen={latestKitchen ?? activeConfig} />
        )}

        {assemblyLineError && (
          <p
            className="message message-error"
            role="alert"
            style={{ margin: '0 0 1rem 0' }}
          >
            {t('assemblyLine.viewer.unavailable')} {assemblyLineError}
          </p>
        )}

        {/* The 3D mechanism will expand to fill the rest of the available screen */}
        <div
          style={{
            flex: 1,
            borderRadius: '14px',
            overflow: 'hidden',
            border: '2px solid var(--color-outline)',
          }}
        >
          {/* A 3D or playback error stays inside the viewer, never blanks the SPA */}
          <ErrorBoundary
            resetKey={activeConfig.id}
            fallback={(viewerError, retry) => (
              <div
                className="message message-error"
                role="alert"
                data-testid="viewer-error"
                style={{ margin: '1rem' }}
              >
                <p style={{ margin: '0 0 0.5rem 0' }}>
                  {t('kitchenConfig.viewer.crashed')}
                </p>
                <p style={{ margin: '0 0 0.75rem 0' }}>
                  <code>{viewerError.message}</code>
                </p>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={retry}
                >
                  {t('kitchenConfig.viewer.retry')}
                </button>
              </div>
            )}
          >
            <KitchenScene
              config={activeConfig}
              assemblyLine={assemblyLine}
              playback={playback}
              mode={operational.mode}
              pizzaId={pizzaId}
              onPlaybackReady={operational.onPlaybackReady}
            />
          </ErrorBoundary>
        </div>
      </div>
      {!isOperational && planDetails}
      {isOperational && (
        <OperationalPanel
          plan={operational.plan}
          unavailable={operational.unavailable}
          playback={playback}
          pizzaId={pizzaId}
        />
      )}
    </>
  );
}
