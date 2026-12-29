import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useProgress } from '@react-three/drei';
import { CameraView } from './camera-view.js';
import { WallMode } from './scene-walls.jsx';
import { Quality } from './adaptive-quality.js';

/** Toolbar of the 3D viewer: reset, quick views, walls, quality, panels and full screen. */
export function ViewerToolbar({
  hasLine,
  hasSpecialPizza,
  onReset,
  onView,
  wallMode,
  onWallMode,
  quality,
  onQuality,
  panels,
  onTogglePanel,
  fullscreen,
  onFullscreen,
}) {
  const { t } = useTranslation();
  const views = [
    CameraView.TOP,
    CameraView.FRONT,
    CameraView.LEFT,
    CameraView.RIGHT,
    ...(hasLine ? [CameraView.LINE] : []),
  ];
  const toggle = (panel, label) => (
    <button
      type="button"
      className={`viewer-tool${panels[panel] ? ' on' : ''}`}
      aria-pressed={panels[panel]}
      onClick={() => onTogglePanel(panel)}
    >
      {label}
    </button>
  );
  return (
    <div
      className={`viewer-toolbar${panels.lighting ? ' has-lighting' : ''}`}
      role="toolbar"
      aria-label={t('kitchenConfig.viewer.toolbar')}
    >
      <div
        className="viewer-group"
        role="group"
        aria-label={t('kitchenConfig.viewer.camera')}
      >
        <span className="viewer-group-label">
          {t('kitchenConfig.viewer.camera')}
        </span>
        <button type="button" className="viewer-tool" onClick={onReset}>
          {t('kitchenConfig.viewer.resetView')}
        </button>
        {views.map((view) => (
          <button
            key={view}
            type="button"
            className="viewer-tool"
            onClick={() => onView(view)}
          >
            {t(`kitchenConfig.viewer.views.${view}`)}
          </button>
        ))}
      </div>
      <div
        className="viewer-group"
        role="radiogroup"
        aria-label={t('kitchenConfig.viewer.walls')}
      >
        <span className="viewer-group-label">
          {t('kitchenConfig.viewer.walls')}
        </span>
        {Object.values(WallMode).map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={wallMode === mode}
            className={`viewer-tool${wallMode === mode ? ' on' : ''}`}
            onClick={() => onWallMode(mode)}
          >
            {t(`kitchenConfig.viewer.wallModes.${mode}`)}
          </button>
        ))}
      </div>
      <div className="viewer-group">
        <label className="viewer-group-label" htmlFor="viewer-quality">
          {t('kitchenConfig.viewer.quality')}
        </label>
        <select
          id="viewer-quality"
          value={quality}
          onChange={(event) => onQuality(event.target.value)}
        >
          {Object.values(Quality).map((level) => (
            <option key={level} value={level}>
              {t(`kitchenConfig.viewer.qualities.${level}`)}
            </option>
          ))}
        </select>
        {toggle('list', t('kitchenConfig.viewer.objects'))}
        {toggle('map', t('kitchenConfig.viewer.minimap'))}
        {toggle('lighting', t('kitchenConfig.viewer.lighting'))}
        {toggle('help', t('kitchenConfig.viewer.help'))}
        {hasSpecialPizza &&
          toggle('special', t('viewerPlan.special.overlay.open'))}
        <button
          type="button"
          className="viewer-tool"
          aria-pressed={fullscreen}
          onClick={onFullscreen}
        >
          {fullscreen
            ? t('kitchenConfig.viewer.exitFullscreen')
            : t('kitchenConfig.viewer.fullscreen')}
        </button>
      </div>
    </div>
  );
}

/** Progress of the textures and models still loading (drei's loading manager). */
export function ViewerLoading() {
  const { t } = useTranslation();
  const { active, progress } = useProgress();
  if (!active) return null;
  const percent = Math.round(progress);
  return (
    <div className="viewer-loading" role="status" aria-live="polite">
      <span>{t('kitchenConfig.viewer.loading', { percent })}</span>
      <div className="viewer-progress" aria-hidden="true">
        <div style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/**
 * WEB10: the browser took the WebGL context away. It usually gives it back; the button starts a new
 * one without waiting.
 */
export function ViewerContextLost({ onReload }) {
  const { t } = useTranslation();
  return (
    <div
      className="viewer-context-lost"
      role="alert"
      data-testid="viewer-context-lost"
    >
      <p>{t('kitchenConfig.viewer.contextLost.text')}</p>
      <button type="button" className="secondary small" onClick={onReload}>
        {t('kitchenConfig.viewer.contextLost.reload')}
      </button>
    </div>
  );
}

/** Mouse and keyboard help of the viewer. */
export function ViewerHelp({ onClose }) {
  const { t } = useTranslation();
  return (
    <div className="viewer-help" role="note">
      <div className="viewer-panel-head">
        <strong>{t('kitchenConfig.viewer.helpTitle')}</strong>
        <button
          type="button"
          className="viewer-card-close"
          onClick={onClose}
          aria-label={t('kitchenConfig.viewer.close')}
        >
          ✕
        </button>
      </div>
      <ul>
        <li>{t('kitchenConfig.viewer.helpPan')}</li>
        <li>{t('kitchenConfig.viewer.helpOrbit')}</li>
        <li>{t('kitchenConfig.viewer.helpZoom')}</li>
        <li>{t('kitchenConfig.viewer.helpSelect')}</li>
        <li>{t('kitchenConfig.viewer.helpFocus')}</li>
        <li>{t('kitchenConfig.viewer.helpKeys')}</li>
      </ul>
    </div>
  );
}

/** VIS09: frame of the special pizza choices (`children`) on top of the canvas. */
export function ViewerSpecialPizza({ onClose, children }) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section
      className="viewer-special"
      aria-labelledby={titleId}
      data-testid="special-overlay"
    >
      <div className="viewer-panel-head">
        <strong id={titleId}>{t('viewerPlan.special.overlay.title')}</strong>
        <button
          type="button"
          className="viewer-card-close"
          onClick={onClose}
          aria-label={t('kitchenConfig.viewer.close')}
        >
          ✕
        </button>
      </div>
      {children}
    </section>
  );
}

/** List of the objects of the kitchen; choosing one selects it and moves the camera to it. */
export function ViewerObjectList({ items, selectedId, onChoose, onClose }) {
  const { t } = useTranslation();
  return (
    <div className="viewer-list">
      <div className="viewer-panel-head">
        <strong>{t('kitchenConfig.viewer.objects')}</strong>
        <button
          type="button"
          className="viewer-card-close"
          onClick={onClose}
          aria-label={t('kitchenConfig.viewer.close')}
        >
          ✕
        </button>
      </div>
      {items.length === 0 ? (
        <p>{t('kitchenConfig.viewer.noObjects')}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={item.id === selectedId ? 'on' : ''}
                aria-current={item.id === selectedId ? 'true' : undefined}
                onClick={() => onChoose(item.id)}
              >
                <span>{item.name}</span>
                <small>{item.kind}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
