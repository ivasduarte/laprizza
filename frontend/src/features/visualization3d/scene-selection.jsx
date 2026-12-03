import { useEffect, useMemo } from 'react';
import { Html } from '@react-three/drei';
import { Box3Helper, Color, Vector3 } from 'three';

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
  if (!box) return null;
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  return (
    <Html
      position={[center.x, box.max.y + 0.2, center.z]}
      center
      zIndexRange={[20, 10]}
    >
      <div className="viewer-card" role="dialog" aria-label={info.name}>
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
        <button type="button" className="viewer-card-focus" onClick={onFocus}>
          {labels.focus}
        </button>
      </div>
    </Html>
  );
}
