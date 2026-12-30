import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KitchenMode } from '../operational/operational-mode.js';
import { ViewerMode, ViewerStatus } from './kitchen-viewer-api.js';
import { SPEED_PRESETS } from './simulation-clock.js';
import { createSimulatedPizza, formatSimTime } from './simulated-pizzas.js';
import { timeAt } from '../../ai/preparation/plan-details-model.js';
import { waitingForOven } from './playback-scheduler.js';
import { usePlaybackState } from './use-playback-state.js';
import PlaybackTimeline from './playback-timeline.jsx';

/**
 * Playback controls of the animated kitchen (VIS08): mode and status always
 * visible, standalone simulation start, simulated pizzas, pause and the
 * presentation speed factor. The mode of the page (BCK17) is always visible,
 * and nothing is simulated in operational mode.
 */
export default function PlaybackPanel({
  playback,
  mode = KitchenMode.DEMONSTRATION,
  pizzaId = null,
}) {
  const { t, i18n } = useTranslation();
  const state = usePlaybackState(playback);
  const nextPizza = useRef(1);
  const [showTimeline, setShowTimeline] = useState(true);
  if (!state) return null;

  const key = (name) => t(`kitchenConfig.viewer.playback.${name}`);
  const operational = mode === KitchenMode.OPERATIONAL;
  const standalone = state.mode === ViewerMode.STANDALONE;
  const canPause = state.status === ViewerStatus.RUNNING;
  const canResume = state.status === ViewerStatus.PAUSED;
  const modeLabel = !state.mode
    ? key('noPlan')
    : standalone
      ? key('standalone')
      : t('kitchenConfig.viewer.playback.aiPlan', { id: state.planId ?? '-' });
  const [problem, ...otherProblems] = state.problems;
  const reason = problem
    ? t(`viewerPlan.problems.${problem.code}`, {
        ...problem,
        defaultValue: problem.message,
      })
    : state.reason;

  // The same instant as in the details of the plan: its origin plus the simulated time.
  const planTime = standalone ? null : timeAt(playback.plan, state.simTime);

  const waiting = waitingForOven(playback.plan, state.simTime);

  const addPizza = () => {
    playback.upsertPizzas([createSimulatedPizza(nextPizza.current)]);
    nextPizza.current += 1;
  };

  return (
    <section
      className="viewer-playback"
      aria-label={key('title')}
      data-testid="viewer-playback"
    >
      <div className="viewer-playback-row">
        <span
          className={`viewer-badge viewer-badge-${operational ? 'operational' : 'simulation'}`}
          data-testid="viewer-kitchen-mode"
        >
          {t(`kitchenConfig.viewer.operational.mode.${mode}`)}
        </span>
        <span
          className={`viewer-badge viewer-badge-${standalone ? 'simulation' : state.mode ? 'plan' : 'idle'}`}
          data-testid="playback-mode"
        >
          {modeLabel}
        </span>
        {!standalone && state.simulation && (
          <span
            className="viewer-badge viewer-badge-simulation"
            data-testid="playback-simulation"
          >
            {t('viewerPlan.simulation')}
          </span>
        )}
        <span
          className={`viewer-badge viewer-status-${state.status}`}
          role="status"
          data-testid="playback-status"
        >
          {t(`kitchenConfig.viewer.playback.status.${state.status}`)}
        </span>
        <span className="viewer-playback-time" data-testid="playback-time">
          t = {formatSimTime(state.simTime)}
        </span>
        {planTime && (
          <span className="viewer-playback-time" data-testid="playback-clock">
            {t('viewerPlan.clock', {
              time: new Intl.DateTimeFormat(
                i18n.resolvedLanguage ?? i18n.language,
                { timeStyle: 'medium' }
              ).format(planTime),
            })}
          </span>
        )}
      </div>

      {/* Not a live region: the count changes often while the plan plays. */}
      {waiting > 0 && (
        <p className="viewer-playback-note" data-testid="playback-waiting-oven">
          {t('kitchenConfig.viewer.playback.waitingOven', { count: waiting })}
        </p>
      )}

      {reason && (
        <p className="viewer-playback-reason" role="alert">
          {reason}
          {otherProblems.length > 0 && (
            <>
              {' '}
              {t('viewerPlan.moreProblems', { count: otherProblems.length })}
            </>
          )}
        </p>
      )}

      <div className="viewer-playback-row">
        <div className="viewer-group">
          {!operational && (
            <>
              <button
                type="button"
                className="viewer-tool"
                onClick={() => playback.startStandalone()}
              >
                {key('startStandalone')}
              </button>
              <button
                type="button"
                className="viewer-tool"
                onClick={addPizza}
                disabled={!standalone}
              >
                {key('addPizza')}
              </button>
            </>
          )}
          <button
            type="button"
            className="viewer-tool"
            onClick={() => (canPause ? playback.pause() : playback.resume())}
            disabled={!canPause && !canResume}
          >
            {canResume ? key('resume') : key('pause')}
          </button>
          <button
            type="button"
            className={`viewer-tool${showTimeline ? ' on' : ''}`}
            aria-pressed={showTimeline}
            onClick={() => setShowTimeline((shown) => !shown)}
          >
            {key('timeline')}
          </button>
        </div>
        <div
          className="viewer-group"
          role="radiogroup"
          aria-label={key('speed')}
        >
          <span className="viewer-group-label">{key('speed')}</span>
          {SPEED_PRESETS.map((factor) => (
            <button
              key={factor}
              type="button"
              role="radio"
              aria-checked={state.speed === factor}
              className={`viewer-tool${state.speed === factor ? ' on' : ''}`}
              onClick={() => playback.setSpeed(factor)}
            >
              {factor}×
            </button>
          ))}
        </div>
      </div>

      {showTimeline && (
        <PlaybackTimeline
          playback={playback}
          simTime={state.simTime}
          pizzaId={pizzaId}
        />
      )}
    </section>
  );
}
