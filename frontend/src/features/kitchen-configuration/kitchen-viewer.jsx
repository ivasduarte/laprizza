import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useKitchenConfiguration } from './use-kitchen-configuration.js';
import { getAssemblyLineErrorKey } from '../assembly-line-configuration/assembly-line-configuration-errors.js';
import KitchenScene from '../visualization3d/kitchen-scene.jsx';
import { useSceneTextures } from '../visualization3d/use-scene-textures.js';
import Loading from '../../shared/ui/feedback/loading.jsx';
import { summarizeLayout } from '../visualization3d/layout-summary.js';
import ErrorBoundary from '../../shared/ui/feedback/error-boundary.js';
import { useKitchenPlayback } from '../visualization3d/playback/use-kitchen-playback.js';
import { usePlanPlayback } from '../visualization3d/plan/use-plan-playback.js';
import {
  kitchenOf,
  kitchenOfPlan,
  missingPart,
  MissingPart,
} from '../visualization3d/plan/plan-model.js';
import { usePlanAssemblyLine } from '../visualization3d/plan/use-plan-assembly-line.js';
import PlanNotes from '../visualization3d/plan/plan-notes.jsx';
import ReplanAction from '../visualization3d/plan/replan-action.jsx';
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
 * back to a hardcoded layout (ADR-0030). Any other failure is told apart and can be tried again.
 *
 * The assembly line referenced by the kitchen (content.assemblyLine) is resolved too. If it
 * cannot be loaded, the kitchen is still shown with a visible warning, never with another line.
 *
 * With `withPlayback` (3D Visualization page), the assembly-line playback of VIS08 is
 * created for the loaded kitchen and disposed when the viewer unmounts. Users who can record
 * progress may also enter the operational mode there (BCK17).
 *
 * With a `plan` (WEB11.5) it loads the configuration that plan was calculated with, instead of the
 * active one, and plays the plan with the resources, the layout and the assembly line of its exact
 * versions (WEB10). When one of them does not exist the plan is not shown, never with another one:
 * the reason and a way to plan again take its place. The parent changes the key to show another
 * plan, and passes in `latestKitchen` that configuration as last read, for the notes. The
 * plan, its notes and its `planDetails` belong to the demonstration mode: the operational mode only
 * shows the Active plan, in the kitchen as it is now, so there the kitchen is loaded again when it
 * is outdated. `pizzaId` is the pizza to highlight in either mode (WEB08). `specialPizza` are the
 * choices of a special pizza (VIS09), shown on top of the scene in the demonstration mode.
 */
export default function KitchenViewer({
  withPlayback = false,
  plan = null,
  latestKitchen = null,
  planDetails = null,
  specialPizza = null,
  pizzaId = null,
}) {
  const { t } = useTranslation();
  useSceneTextures();
  const {
    activeConfig,
    assemblyLine,
    assemblyLineError,
    loading,
    error,
    notFound,
    loadActive,
    loadById,
  } = useKitchenConfiguration();
  const configurationId = kitchenOf(plan);
  const operational = useOperationalMode({
    enabled: withPlayback,
    kitchen: activeConfig,
    assemblyLine,
    planKitchenId: configurationId,
  });
  const isOperational = operational.mode === KitchenMode.OPERATIONAL;
  // The versions of a plan never change, so refreshing the plan does not restart the playback.
  const versions = plan?.inputVersions;
  const replaysPlan = Boolean(plan) && !isOperational;
  const kitchen = useMemo(
    () => (replaysPlan ? kitchenOfPlan(activeConfig, versions) : activeConfig),
    [activeConfig, versions, replaysPlan]
  );
  const planLine = usePlanAssemblyLine({
    enabled: replaysPlan && !loading,
    kitchen,
    version: versions?.assemblyLineVersion,
    currentLine: assemblyLine,
  });
  const line = replaysPlan ? planLine.line : assemblyLine;
  const lineError =
    replaysPlan && planLine.error
      ? t(getAssemblyLineErrorKey(planLine.error))
      : !replaysPlan && assemblyLineError;
  const playback = useKitchenPlayback(
    withPlayback ? kitchen : null,
    line,
    operational.session
  );

  // While loading, the kitchen may still be without its assembly line.
  usePlanPlayback(
    loading || planLine.loading || isOperational ? null : playback,
    plan
  );

  const loadKitchen = useCallback(() => {
    // The error is already exposed through the hook state.
    (configurationId ? loadById(configurationId) : loadActive()).catch(
      () => {}
    );
  }, [loadActive, loadById, configurationId]);
  useEffect(() => loadKitchen(), [loadKitchen]);

  const { mustReload } = operational;
  useEffect(() => {
    if (mustReload) loadKitchen();
  }, [mustReload, loadKitchen]);

  if (loading || planLine.loading) return <Loading />;

  if (error || !activeConfig) {
    const planKitchenGone = Boolean(configurationId) && notFound;
    // A failed read is not a missing kitchen: only the first one can be tried again.
    const reason = configurationId
      ? `viewerPlan.${notFound ? 'kitchenGone' : 'kitchenUnavailable'}`
      : `kitchenConfig.viewer.${notFound ? 'empty' : 'loadFailed'}`;
    return (
      <>
        <p
          className="message message-error"
          role="alert"
          data-testid={notFound ? undefined : 'viewer-kitchen-failed'}
        >
          {t(reason)}{' '}
          {!notFound && (
            <button type="button" className="secondary" onClick={loadKitchen}>
              {t('feedback.retry')}
            </button>
          )}
        </p>
        {planKitchenGone && <ReplanAction />}
      </>
    );
  }

  if (!kitchen || planLine.missing) {
    const { part, version } = kitchen
      ? { part: MissingPart.LINE, version: versions.assemblyLineVersion }
      : missingPart(activeConfig, versions);
    return (
      <>
        <p
          className="message message-error"
          role="alert"
          data-testid="viewer-version-unavailable"
        >
          {t(`viewerPlan.versionUnavailable.${part}`, {
            name: activeConfig.name,
            version,
          })}
        </p>
        <ReplanAction />
      </>
    );
  }

  const summary = summarizeLayout(kitchen, line);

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
          {line && (
            <>
              {' · '}
              {t('assemblyLine.viewer.showing', 'Assembly line')}:{' '}
              <strong data-testid="viewer-assembly-line">{line.name}</strong>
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
          <PlanNotes
            plan={plan}
            kitchen={latestKitchen ?? activeConfig}
            line={assemblyLine}
          />
        )}

        {operational.sceneStale && (
          <div
            className="message message-warning"
            role="status"
            data-testid="viewer-scene-stale"
          >
            {t('viewerPlan.sceneOutdated')}{' '}
            <button
              type="button"
              className="secondary small"
              onClick={loadKitchen}
            >
              {t('viewerPlan.loadCurrent')}
            </button>
          </div>
        )}

        {lineError && (
          <p
            className="message message-error"
            role="alert"
            style={{ margin: '0 0 1rem 0' }}
          >
            {t('assemblyLine.viewer.unavailable')} {lineError}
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
            resetKey={kitchen.id}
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
              config={kitchen}
              assemblyLine={line}
              playback={playback}
              mode={operational.mode}
              pizzaId={pizzaId}
              specialPizza={isOperational ? null : specialPizza}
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
