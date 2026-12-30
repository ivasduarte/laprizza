import { Sprite, SpriteMaterial } from 'three';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { employeeColours } from '../timeline-model.js';

/** Height of the marker above the crust and its size (m). */
export const MARKER_HEIGHT = 0.45;
export const MARKER_SIZE = Object.freeze({ width: 0.6, height: 0.2 });

/** Space (m) between labels that would cover each other. */
export const MARKER_GAP = 0.02;
/** Labels stacked over one point before another column starts beside them. */
export const MARKER_ROWS = 4;

/**
 * Offsets (from the crust) that keep the labels of crusts at the same point
 * apart: each label takes the first free place, up and then to the side, so a
 * label on its own stays right over its crust.
 * @param crusts positions { x, y } of the crusts, in employee order.
 * @returns {{ x: number, y: number }[]} one offset per crust.
 */
export function labelOffsets(crusts) {
  const width = MARKER_SIZE.width + MARKER_GAP;
  const height = MARKER_SIZE.height + MARKER_GAP;
  const placed = [];
  return crusts.map((crust) => {
    for (let place = 0; ; place += 1) {
      const offset = {
        x: Math.floor(place / MARKER_ROWS) * width,
        y: MARKER_HEIGHT + (place % MARKER_ROWS) * height,
      };
      const x = crust.x + offset.x;
      const y = crust.y + offset.y;
      const covers = (other) =>
        Math.abs(other.x - x) < MARKER_SIZE.width &&
        Math.abs(other.y - y) < MARKER_SIZE.height;
      if (!placed.some(covers)) {
        placed.push({ x, y });
        return offset;
      }
    }
  });
}

/**
 * Canvas label for a marker, in the browser (returns null without a DOM, so
 * the marker is a plain coloured sprite).
 */
export function canvasLabel(text, colour, CanvasTexture) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgba(20, 12, 10, 0.85)';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = colour;
  g.fillRect(0, 0, 12, canvas.height);
  g.font = 'bold 34px sans-serif';
  g.textBaseline = 'middle';
  g.fillText(text, 24, canvas.height / 2);
  return new CanvasTexture(canvas);
}

/**
 * Assembly employee markers (VIS08): no animated human models; a label with
 * the employee id, in the employee's colour, floats over the crust that the
 * employee is assembling, from the planned assembly start to its end.
 * Attach after the belt animation (which creates and moves the crusts). Labels
 * of crusts standing at the same point are placed apart (see labelOffsets).
 *
 * @param options.makeLabel (text, colour) => Texture | null.
 * @returns detach function.
 */
export function attachEmployeeMarkers({
  playback,
  actors,
  makeLabel = () => null,
}) {
  const colours = employeeColours(playback.mapping);
  const materials = new Map(); // employee id -> SpriteMaterial (shared)
  const markers = new Map(); // pizza id -> { sprite, employee, start, end }
  const order = [...colours.keys()];

  const materialOf = (employeeId) => {
    if (!materials.has(employeeId)) {
      const colour = colours.get(employeeId) ?? '#ffffff';
      const map = makeLabel(employeeId, colour);
      materials.set(
        employeeId,
        new SpriteMaterial(
          map ? { map, depthTest: false } : { color: colour, depthTest: false }
        )
      );
    }
    return materials.get(employeeId);
  };

  const clear = () => {
    for (const { sprite } of markers.values()) sprite.removeFromParent();
    markers.clear();
  };

  const offEvents = playback.onEvent((event) => {
    if (event.type !== ViewerEventType.PLAN_LOADED) return;
    clear();
    for (const { pizzaId, assembly } of event.plan.activities) {
      const actor = actors.get(pizzaId);
      if (!actor || assembly.endOffset <= event.simTime) continue;
      const sprite = new Sprite(materialOf(assembly.employeeId));
      sprite.name = `employee-${assembly.employeeId}`;
      sprite.position.y = MARKER_HEIGHT;
      sprite.scale.set(MARKER_SIZE.width, MARKER_SIZE.height, 1);
      sprite.renderOrder = 10; // over the scene, always readable
      sprite.visible = false;
      actor.add(sprite);
      markers.set(pizzaId, {
        sprite,
        employee: order.indexOf(assembly.employeeId),
        start: assembly.startOffset,
        end: assembly.endOffset,
      });
    }
  });

  const offFrame = playback.onFrame((simTime) => {
    const shown = [];
    for (const marker of markers.values()) {
      const visible = marker.start <= simTime && simTime < marker.end;
      marker.sprite.visible = visible;
      if (visible) shown.push(marker);
    }
    shown.sort((a, b) => a.employee - b.employee);
    const offsets = labelOffsets(shown.map((m) => m.sprite.parent.position));
    shown.forEach(({ sprite }, i) => {
      sprite.position.x = offsets[i].x;
      sprite.position.y = offsets[i].y;
    });
  });

  return () => {
    offEvents();
    offFrame();
    clear();
    for (const material of materials.values()) {
      material.map?.dispose();
      material.dispose();
    }
  };
}
