import { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { Box3Helper, Color, Vector3 } from 'three';
import { clampCardAnchor } from './card-position.js';

const projected = new Vector3();

/** Clicks that moved more than this (pixels) were drags (pan/orbit), not selections. */
const CLICK_TOLERANCE = 5;

/**
 * Wraps a selectable object of the scene: hover, click (select) and double click (focus).
 * Events stop here, so a nested object is not also reported by its parent.
 */
export function Selectable({
  id,
  objects,
  onHover,
  onSelect,
  onFocus,
  children,
}) {
  return (
    <group
      ref={(node) => {
        if (node) objects.set(id, node);
        else objects.delete(id);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(id);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        onHover(null);
      }}
      onClick={(event) => {
        if (event.delta > CLICK_TOLERANCE) return;
        event.stopPropagation();
        onSelect(id);
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onFocus(id);
      }}
    >
      {children}
    </group>
  );
}

/** Outline box around the hovered or the selected object. */
export function HighlightBox({ box, color }) {
  const helper = useMemo(
    () => (box ? new Box3Helper(box, new Color(color)) : null),
    [box, color]
  );
  useEffect(
    () => () => {
      helper?.geometry.dispose();
      helper?.material.dispose();
    },
    [helper]
  );
  if (!helper) return null;
  helper.material.depthTest = false;
  helper.renderOrder = 10;
  return <primitive object={helper} />;
}

const metres = (value) => `${Math.round(value * 100) / 100} m`;

/** Card above the selected object with its name, kind, size and position. */
export function InfoCard({ box, info, labels, onClose, onFocus }) {
  const cardRef = useRef(null);
  if (!box) return null;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());

  // Projects the anchor like drei does, then keeps the whole card inside the view and
  // below the toolbar (an object near the top of the view would push it out of sight).
  const calculatePosition = (object, camera, view) => {
    projected.setFromMatrixPosition(object.matrixWorld).project(camera);
    const anchor = {
      x: ((projected.x + 1) * view.width) / 2,
      y: ((1 - projected.y) * view.height) / 2,
    };
    const card = cardRef.current;
    if (!card) return [anchor.x, anchor.y];
    const toolbar = card.closest('.viewer')?.querySelector('.viewer-toolbar');
    const top = toolbar ? toolbar.offsetTop + toolbar.offsetHeight : 0;
    return clampCardAnchor(
      anchor,
      view,
      { width: card.offsetWidth, height: card.offsetHeight },
      top
    );
  };

  return (
    <Html
      position={[center.x, box.max.y + 0.2, center.z]}
      center
      zIndexRange={[20, 10]}
      calculatePosition={calculatePosition}
    >
      <div
        ref={cardRef}
        className="viewer-card"
        role="dialog"
        aria-label={info.name}
      >
        <div className="viewer-card-head">
          <strong>{info.name}</strong>
          <button
            type="button"
            className="viewer-card-close"
            onClick={onClose}
            aria-label={labels.close}
          >
            ✕
          </button>
        </div>
        <dl>
          <dt>{labels.kind}</dt>
          <dd>{info.kind}</dd>
          <dt>{labels.size}</dt>
          <dd>
            {metres(size.x)} × {metres(size.z)} × {metres(size.y)}
          </dd>
          <dt>{labels.position}</dt>
          <dd>
            x {metres(center.x)} · z {metres(center.z)}
          </dd>
        </dl>
        {info.details?.resources.length > 0 && (
          <div className="viewer-card-section">
            <strong>{labels.resources}</strong>
            <ul>
              {info.details.resources.map((resource) => (
                <li key={resource.id}>
                  {labels.resource(resource)} ·{' '}
                  <span
                    className={
                      resource.available ? 'viewer-card-ok' : 'viewer-card-off'
                    }
                  >
                    <span aria-hidden="true">
                      {resource.available ? '✓ ' : '⏸ '}
                    </span>
                    {resource.available ? labels.available : labels.unavailable}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {info.details?.steps.length > 0 && (
          <div className="viewer-card-section">
            <strong>{labels.steps}</strong>
            <ol>
              {info.details.steps.map((step) => (
                <li key={step.id}>
                  {step.name}{' '}
                  <span className="viewer-card-stage">
                    ({labels.stage(step.stage)})
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <button type="button" className="viewer-card-focus" onClick={onFocus}>
          {labels.focus}
        </button>
      </div>
    </Html>
  );
}
