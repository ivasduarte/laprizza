import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  GRID_STEP,
  Placement,
  footprint,
  lineCorners,
  outline,
  outlineAt,
  snapCenter,
  yRotation,
} from './floor-plan-geometry.js';
import { newElement } from './floor-plan-content.js';
import ElementArt from './floor-plan-art.jsx';
import { levelOf, placementAt, snapStepOf } from './floor-plan-stacking.js';
import {
  objectHandles,
  resizedFootprint,
  toLocal,
  withFootprint,
} from './floor-plan-object-resize.js';
import {
  Edge,
  outlineChanged,
  resizedOutline,
  wallsAround,
} from './floor-plan-resize.js';
import {
  fullView,
  panBy,
  wheelFactor,
  zoomAt,
  zoomView,
} from './floor-plan-zoom.js';
import './floor-plan.css';
import {
  elementPatternId,
  planPatterns,
  wallPatternId,
} from './floor-plan-textures.js';
import {
  isDrawableWall,
  wallCorners,
} from '../../visualization3d/kitchen-walls.js';

/** Space around the floor and the walls, so the floating buttons are not cut at the edges. */
const MARGIN = 0.6;

/** Drawing area: the floor and every wall (walls may stand half a thickness outside it). */
function planBounds({ width, length }, walls) {
  const xs = [-width / 2, width / 2];
  const zs = [-length / 2, length / 2];
  for (const wall of walls) {
    for (const corner of wallCorners(wall)) {
      xs.push(corner.x);
      zs.push(corner.z);
    }
  }
  return {
    minX: Math.min(...xs) - MARGIN,
    minZ: Math.min(...zs) - MARGIN,
    width: Math.max(...xs) - Math.min(...xs) + 2 * MARGIN,
    length: Math.max(...zs) - Math.min(...zs) + 2 * MARGIN,
  };
}

const KEY_COMMANDS = Object.freeze({
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  r: 'rotate',
  R: 'rotate',
  Delete: 'remove',
  Backspace: 'remove',
});

/** Pointer position in kitchen metres (the SVG user space is the kitchen frame). */
function toPlanPoint(svg, clientX, clientY) {
  const matrix = svg?.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(clientX, clientY).matrixTransform(
    matrix.inverse()
  );
  return { x: point.x, z: point.y };
}

function TexturePattern({ pattern }) {
  return (
    <pattern
      id={pattern.id}
      patternUnits="userSpaceOnUse"
      width={pattern.width}
      height={pattern.height}
    >
      <image
        href={pattern.href}
        width={pattern.width}
        height={pattern.height}
        preserveAspectRatio="xMidYMid slice"
      />
    </pattern>
  );
}

function GridLines({ width, length }) {
  const lines = [];
  for (let x = GRID_STEP; x < width - 1e-6; x += GRID_STEP) {
    const at = -width / 2 + x;
    lines.push(
      <line key={`x${x}`} x1={at} y1={-length / 2} x2={at} y2={length / 2} />
    );
  }
  for (let z = GRID_STEP; z < length - 1e-6; z += GRID_STEP) {
    const at = -length / 2 + z;
    lines.push(
      <line key={`z${z}`} x1={-width / 2} y1={at} x2={width / 2} y2={at} />
    );
  }
  return <g className="floor-plan-grid">{lines}</g>;
}

/** An element drawn from above at `center`, turned by its y rotation. */
function PlacedElement({
  element,
  center,
  texture,
  className,
  filter,
  children,
  ...rest
}) {
  const { width, depth } = footprint(element);
  return (
    <g className={className} {...rest}>
      {children}
      <g
        transform={`translate(${center.x} ${center.z}) rotate(${-yRotation(element)})`}
        filter={filter}
      >
        <ElementArt
          element={element}
          width={width}
          depth={depth}
          texture={texture}
        />
        <rect
          className="floor-plan-outline"
          x={-width / 2}
          y={-depth / 2}
          width={width}
          height={depth}
          rx={0.05}
        />
      </g>
    </g>
  );
}

/** Grid cells under a dragged outline: green where it fits, red where it does not. */
function Footprint({ box, placement }) {
  return (
    <rect
      className={`floor-plan-cells ${placement}`}
      x={box.minX}
      y={box.minZ}
      width={box.maxX - box.minX}
      height={box.maxZ - box.minZ}
    />
  );
}

/** Round floating button next to the selected element (Sims-like). */
function FloatingButton({ x, z, r, label, symbol, tone, onActivate }) {
  return (
    <g
      className={`floor-plan-fab ${tone}`}
      role="button"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onActivate();
      }}
    >
      <title>{label}</title>
      <circle cx={x} cy={z} r={r} />
      <text
        x={x}
        y={z}
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontSize: r * 1.3 }}
      >
        {symbol}
      </text>
    </g>
  );
}

/** Draggable sides and corners of the floor: [edges, cursor] for each handle. */
const HANDLES = Object.freeze([
  { id: 'left', edges: [Edge.LEFT], cursor: 'ew-resize' },
  { id: 'right', edges: [Edge.RIGHT], cursor: 'ew-resize' },
  { id: 'back', edges: [Edge.BACK], cursor: 'ns-resize' },
  { id: 'front', edges: [Edge.FRONT], cursor: 'ns-resize' },
  { id: 'back-left', edges: [Edge.BACK, Edge.LEFT], cursor: 'nwse-resize' },
  { id: 'front-right', edges: [Edge.FRONT, Edge.RIGHT], cursor: 'nwse-resize' },
  { id: 'back-right', edges: [Edge.BACK, Edge.RIGHT], cursor: 'nesw-resize' },
  { id: 'front-left', edges: [Edge.FRONT, Edge.LEFT], cursor: 'nesw-resize' },
]);

/** Thickness (metres) of the grab area of a side, mostly outside the floor (on the wall). */
const GRAB_IN = 0.12;
const GRAB_OUT = 0.4;

/** Grab area of a handle on the floor `box`, as an SVG rect. */
function handleRect(handle, box) {
  const has = (edge) => handle.edges.includes(edge);
  const span = (min, max, low, high) =>
    low
      ? [min - GRAB_OUT, min + GRAB_IN]
      : high
        ? [max - GRAB_IN, max + GRAB_OUT]
        : [min + GRAB_IN, max - GRAB_IN];
  const [x1, x2] = span(box.minX, box.maxX, has(Edge.LEFT), has(Edge.RIGHT));
  const [z1, z2] = span(box.minZ, box.maxZ, has(Edge.BACK), has(Edge.FRONT));
  return { x: x1, y: z1, width: x2 - x1, height: z2 - z1 };
}

/** Arrow keys on a focused handle move its sides by one grid step. */
const KEY_STEPS = Object.freeze({
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
});

/**
 * Sides and corners of the floor that resize the kitchen when dragged, like the edges of
 * an app window (the opposite side stays where it is).
 */
function ResizeHandles({ box, labels, onStart, onKeyResize }) {
  return (
    <g className="floor-plan-handles">
      {HANDLES.map((handle) => (
        <rect
          key={handle.id}
          className={`floor-plan-handle ${handle.edges.length === 2 ? 'corner' : 'side'}`}
          {...handleRect(handle, box)}
          style={{ cursor: handle.cursor }}
          tabIndex={handle.edges.length === 1 ? 0 : -1}
          role="button"
          aria-label={
            labels?.[handle.edges.length === 1 ? handle.id : 'corner']
          }
          onPointerDown={(event) => onStart(event, handle.edges)}
          onKeyDown={(event) => {
            const step = KEY_STEPS[event.key];
            if (!step) return;
            event.preventDefault();
            onKeyResize(handle.edges, step[0] * GRID_STEP, step[1] * GRID_STEP);
          }}
        >
          <title>
            {labels?.[handle.edges.length === 1 ? handle.id : 'corner']}
          </title>
        </rect>
      ))}
    </g>
  );
}

/** New floor outline while a side is dragged, with its size. */
function ResizePreview({ box, unit }) {
  const width = Math.round((box.maxX - box.minX) * 100) / 100;
  const length = Math.round((box.maxZ - box.minZ) * 100) / 100;
  return (
    <g className="floor-plan-resize-preview" aria-hidden="true">
      <rect
        x={box.minX}
        y={box.minZ}
        width={box.maxX - box.minX}
        height={box.maxZ - box.minZ}
      />
      <text
        className="floor-plan-tag"
        x={(box.minX + box.maxX) / 2}
        y={(box.minZ + box.maxZ) / 2}
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontSize: unit * 2 }}
      >
        {`${width} × ${length} m`}
      </text>
    </g>
  );
}

/**
 * Name tag and the turn/remove buttons of the selected element. They go on the side of
 * the element with more room (right or left, above or below), so they never cover the
 * element or fall outside the drawing near a wall.
 */
function SelectionControls({
  box,
  dimensions,
  unit,
  label,
  actionLabels,
  onRotate,
  onRemove,
}) {
  const r = unit * 1.05;
  const gap = unit * 0.5;
  const right =
    dimensions.width / 2 - box.maxX >= box.minX + dimensions.width / 2;
  const x = right ? box.maxX + gap + r : box.minX - gap - r;
  const middle = (box.minZ + box.maxZ) / 2;
  const tagAbove =
    box.minZ + dimensions.length / 2 >= dimensions.length / 2 - box.maxZ;
  return (
    <g className="floor-plan-selection">
      <text
        className="floor-plan-tag"
        x={(box.minX + box.maxX) / 2}
        y={tagAbove ? box.minZ - unit * 0.6 : box.maxZ + unit * 1.4}
        textAnchor="middle"
      >
        {label}
      </text>
      <FloatingButton
        x={x}
        z={middle - r - unit * 0.15}
        r={r}
        label={actionLabels.rotate}
        symbol="⟳"
        tone="rotate"
        onActivate={onRotate}
      />
      <FloatingButton
        x={x}
        z={middle + r + unit * 0.15}
        r={r}
        label={actionLabels.remove}
        symbol="✕"
        tone="remove"
        onActivate={onRemove}
      />
    </g>
  );
}

/**
 * 2D floor plan of a kitchen configuration (WEB06 correction), in the style of the build
 * mode of The Sims: textured floor and walls seen from above, objects drawn with their
 * textures and a shadow, a 0.5 m grid, floating buttons to turn or remove the selected
 * object and, while dragging, the cells under the object lit green (fits) or red (leaves
 * the kitchen or lands on another object). A red drop is cancelled.
 *
 * Read-only when `readOnly`. Changes are reported through the callbacks; the parent
 * applies them to the JSON content.
 */
export default function FloorPlan({
  content,
  readOnly = false,
  selectedIndex = -1,
  onSelect,
  onMove,
  onCommand,
  dropItem = null,
  onDropItem,
  labelFor,
  ariaLabel,
  actionLabels = {},
  onPick,
  onResize,
  resizeLabels,
  onResizeElement,
  line = null,
  zoomable = true,
  children,
}) {
  const svgRef = useRef(null);
  const prefix = `fp${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const [drag, setDrag] = useState(null); // { index, offset, center, placement }
  const [ghost, setGhost] = useState(null); // { center, placement } of the catalogue item
  const [resize, setResize] = useState(null); // { edges, start, outline } while a wall is dragged
  const [objectResize, setObjectResize] = useState(null); // { index, sides, start, candidate, placement }
  const [zoom, setZoom] = useState(null); // { zoom, cx, cz }; null = whole drawing
  const pointers = useRef(new Map()); // background pointers (pan with one, pinch with two)
  const gesture = useRef(null);

  const { dimensions, elements } = content;
  const walls = useMemo(
    () => (content.walls ?? []).filter(isDrawableWall),
    [content.walls]
  );
  const { width, length } = dimensions;
  const patterns = useMemo(
    () => planPatterns(prefix, content),
    [prefix, content]
  );
  const unit = Math.max(0.2, Math.min(width, length) / 40); // text and buttons scale with the room

  const pointAt = (event) =>
    toPlanPoint(svgRef.current, event.clientX, event.clientY);
  const textureOf = (element) => elementPatternId(prefix, element);

  // ---------- moving an element (pointer: mouse, pen or touch) ----------

  const startDrag = (event, index) => {
    if (readOnly || event.button > 0) return;
    const point = pointAt(event);
    const { position } = elements[index];
    if (!point || !position) return;
    event.preventDefault();
    event.currentTarget.focus?.({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onSelect?.(index);
    setDrag({
      index,
      offset: { x: point.x - position.x, z: point.z - position.z },
      center: { x: position.x, z: position.z },
      placement: Placement.OK,
      moved: false,
    });
  };

  const continueDrag = (event) => {
    if (!drag) return;
    const point = pointAt(event);
    if (!point) return;
    const element = elements[drag.index];
    const center = snapCenter(
      element,
      { x: point.x - drag.offset.x, z: point.z - drag.offset.z },
      dimensions,
      undefined,
      snapStepOf(element, GRID_STEP)
    );
    const { placement, y } = placementAt(content, element, center, drag.index);
    setDrag({ ...drag, center, moved: true, placement, y });
  };

  const endDrag = () => {
    if (!drag) return;
    const { position } = elements[drag.index];
    const changed =
      drag.center.x !== position.x || drag.center.z !== position.z;
    if (changed && drag.placement === Placement.OK)
      onMove?.(drag.index, drag.center, drag.y);
    setDrag(null);
  };

  // ---------- resizing an object (dragging its sides, in its own frame) ----------

  const canResizeObjects = !readOnly && Boolean(onResizeElement);

  const startObjectResize = (event, index, sides) => {
    if (!canResizeObjects || event.button > 0) return;
    const point = pointAt(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const element = elements[index];
    setObjectResize({
      index,
      sides,
      start: toLocal(element, point),
      candidate: element,
      placement: Placement.OK,
      y: levelOf(element),
    });
  };

  const continueObjectResize = (event) => {
    const point = pointAt(event);
    if (!point) return;
    const element = elements[objectResize.index];
    const local = toLocal(element, point);
    const size = resizedFootprint(
      element,
      objectResize.sides,
      local.u - objectResize.start.u,
      local.v - objectResize.start.v
    );
    const candidate = withFootprint(element, size);
    const { placement, y } = placementAt(
      content,
      candidate,
      size.center,
      objectResize.index
    );
    setObjectResize({ ...objectResize, candidate, placement, y });
  };

  const endObjectResize = () => {
    const { index, candidate, placement, y } = objectResize;
    const before = elements[index];
    const changed =
      candidate.scale.x !== before.scale?.x ||
      candidate.scale.z !== before.scale?.z;
    if (changed && placement === Placement.OK) {
      onResizeElement(index, {
        ...candidate,
        position: { ...candidate.position, y },
      });
    }
    setObjectResize(null);
  };

  // ---------- resizing the kitchen (dragging a side or a corner of the floor) ----------

  const canResize = !readOnly && Boolean(onResize);

  const startResize = (event, edges) => {
    if (!canResize || event.button > 0) return;
    const point = pointAt(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setResize({
      edges,
      start: point,
      outline: resizedOutline(dimensions, edges, 0, 0),
    });
  };

  const continueResize = (event) => {
    const point = pointAt(event);
    if (!point) return;
    setResize({
      ...resize,
      outline: resizedOutline(
        dimensions,
        resize.edges,
        point.x - resize.start.x,
        point.z - resize.start.z
      ),
    });
  };

  const endResize = () => {
    if (outlineChanged(dimensions, resize.outline)) onResize(resize.outline);
    setResize(null);
  };

  const keyResize = (edges, dx, dz) => {
    const next = resizedOutline(dimensions, edges, dx, dz);
    if (outlineChanged(dimensions, next)) onResize(next);
  };

  // ---------- zoom (wheel, pinch) and pan (dragging the empty floor) ----------

  const bounds = planBounds(dimensions, walls);
  const view = zoom
    ? zoomView(bounds, zoom.zoom, zoom.cx, zoom.cz)
    : fullView(bounds);
  const latest = useRef({ bounds, view });
  latest.current = { bounds, view };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !zoomable) return undefined;
    const onWheel = (event) => {
      const point = toPlanPoint(svg, event.clientX, event.clientY);
      if (!point) return;
      event.preventDefault(); // zoom the plan, not the page
      const { bounds: area, view: current } = latest.current;
      setZoom(zoomAt(area, current, wheelFactor(event.deltaY), point));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomable]);

  /** Metres of the plan per screen pixel (the same on both axes). */
  const metresPerPixel = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect?.width ? view.width / rect.width : 0;
  };

  const startGesture = (event) => {
    if (!zoomable || (event.pointerType === 'mouse' && event.button !== 0))
      return false;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    svgRef.current?.setPointerCapture?.(event.pointerId);
    gesture.current = null;
    return true;
  };

  const continueGesture = (event) => {
    if (!pointers.current.has(event.pointerId)) return false;
    const previous = new Map(pointers.current);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const scale = metresPerPixel();
    if (!scale) return true;
    const { bounds: area, view: current } = latest.current;
    if (pointers.current.size >= 2) {
      // Pinch: zoom by the change of the distance between the two fingers, around their middle.
      const [a, b] = [...pointers.current.values()];
      const [pa, pb] = [...pointers.current.keys()].map((id) =>
        previous.get(id)
      );
      const now = Math.hypot(a.x - b.x, a.y - b.y);
      const before = pa && pb ? Math.hypot(pa.x - pb.x, pa.y - pb.y) : now;
      const middle = toPlanPoint(
        svgRef.current,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2
      );
      if (before > 0 && middle)
        setZoom(zoomAt(area, current, now / before, middle));
      gesture.current = 'pinch';
    } else if (current.zoom > 1 && gesture.current !== 'pinch') {
      const before = previous.get(event.pointerId);
      setZoom(
        panBy(
          area,
          current,
          (event.clientX - before.x) * scale,
          (event.clientY - before.y) * scale
        )
      );
      gesture.current = 'pan';
    }
    return true;
  };

  const endGesture = (event) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  };

  // ---------- dropping a catalogue item (HTML drag and drop) ----------

  const ghostFor = (event) => {
    const point = pointAt(event);
    if (!point || !dropItem) return null;
    const probe = newElement(dropItem, elements, point);
    const center = snapCenter(
      probe,
      point,
      dimensions,
      undefined,
      snapStepOf(probe, GRID_STEP)
    );
    const { placement, y } = placementAt(content, probe, center);
    return { center, placement, y };
  };

  const dragOver = (event) => {
    if (readOnly || !dropItem) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setGhost(ghostFor(event));
  };

  const drop = (event) => {
    if (readOnly || !dropItem) return;
    event.preventDefault();
    const target = ghostFor(event);
    setGhost(null);
    if (target?.placement === Placement.OK)
      onDropItem?.(dropItem, target.center, target.y);
  };

  // ---------- keyboard ----------

  const keyDown = (event, index) => {
    const command = KEY_COMMANDS[event.key];
    if (readOnly || !command) return;
    event.preventDefault();
    onCommand?.(index, command);
  };

  const assemblyLine = content.assemblyLine?.position;
  const ghostElement =
    ghost && dropItem ? newElement(dropItem, elements, ghost.center) : null;
  // Objects on a table are drawn after it (higher bases last).
  const drawOrder = elements
    .map((element, index) => ({ element, index }))
    .sort((a, b) => levelOf(a.element) - levelOf(b.element));
  const selected =
    !readOnly && !drag && !objectResize ? elements[selectedIndex] : null;
  const selectedBox = selected ? outline(selected) : null;

  return (
    <svg
      ref={svgRef}
      className={`floor-plan${readOnly ? ' floor-plan-readonly' : ''}${drag ? ' dragging' : ''}${zoomable && view.zoom > 1 ? ' zoomed' : ''}`}
      viewBox={`${view.minX} ${view.minZ} ${view.width} ${view.length}`}
      role="group"
      aria-label={ariaLabel}
      onPointerMove={(event) => {
        if (resize) continueResize(event);
        else if (objectResize) continueObjectResize(event);
        else if (drag) continueDrag(event);
        else continueGesture(event);
      }}
      onPointerUp={(event) => {
        if (resize) endResize();
        else if (objectResize) endObjectResize();
        else if (drag) endDrag();
        endGesture(event);
      }}
      onPointerCancel={(event) => {
        setDrag(null);
        setResize(null);
        setObjectResize(null);
        endGesture(event);
      }}
      onPointerDown={(event) => {
        // A pick (mini-map) takes any point, objects included.
        if (readOnly && onPick) {
          const point = pointAt(event);
          if (point) onPick(point);
          return;
        }
        // Objects, handles and buttons handle their own pointers.
        if (
          event.target.closest?.(
            '.floor-plan-element, .floor-plan-handle, .floor-plan-fab, .floor-plan-obj-handle'
          )
        )
          return;
        if (!readOnly) onSelect?.(-1);
        startGesture(event);
      }}
      onDoubleClick={(event) => {
        if (
          zoomable &&
          !event.target.closest?.('.floor-plan-element, .floor-plan-handle')
        )
          setZoom(null);
      }}
      onDragOver={dragOver}
      onDragLeave={(event) => {
        // Moving over the drawings inside the plan also fires dragleave.
        if (!event.currentTarget.contains(event.relatedTarget)) setGhost(null);
      }}
      onDrop={drop}
      style={{ fontSize: unit }}
    >
      <defs>
        <TexturePattern pattern={patterns.floor} />
        {[...patterns.elements.values()].map((pattern) => (
          <TexturePattern key={pattern.id} pattern={pattern} />
        ))}
        <radialGradient id="fp-dome" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
        </radialGradient>
        <filter
          id={`${prefix}-shadow`}
          x="-30%"
          y="-30%"
          width="160%"
          height="160%"
        >
          <feDropShadow
            dx={0.06}
            dy={0.1}
            stdDeviation={0.06}
            floodColor="#000"
            floodOpacity={0.45}
          />
        </filter>
        <filter
          id={`${prefix}-lift`}
          x="-30%"
          y="-30%"
          width="160%"
          height="160%"
        >
          <feDropShadow
            dx={0.15}
            dy={0.25}
            stdDeviation={0.12}
            floodColor="#000"
            floodOpacity={0.4}
          />
        </filter>
      </defs>

      <rect
        className="floor-plan-floor"
        x={-width / 2}
        y={-length / 2}
        width={width}
        height={length}
        fill={`url(#${patterns.floor.id})`}
      />
      <rect
        className="floor-plan-floor-shade"
        x={-width / 2}
        y={-length / 2}
        width={width}
        height={length}
      />
      {!readOnly && <GridLines width={width} length={length} />}

      {/* Walls of the JSON (VIS04), seen from above with their textures */}
      {(resize ? wallsAround(walls, resize.outline) : walls).map(
        (wall, index) => (
          <polygon
            key={`${wall.id}-${index}`}
            className="floor-plan-wall"
            points={wallCorners(wall)
              .map((corner) => `${corner.x},${corner.z}`)
              .join(' ')}
            fill={`url(#${wallPatternId(prefix, wall)})`}
          >
            <title>{wall.id}</title>
          </polygon>
        )
      )}

      {line && (
        <polygon
          className="floor-plan-line"
          points={lineCorners(line)
            .map((corner) => `${corner.x},${corner.z}`)
            .join(' ')}
        >
          <title>{line.name}</title>
        </polygon>
      )}
      {assemblyLine && (
        <g className="floor-plan-line-marker" aria-hidden="true">
          <circle cx={assemblyLine.x} cy={assemblyLine.z} r={unit * 1.1} />
          <circle cx={assemblyLine.x} cy={assemblyLine.z} r={unit * 0.45} />
        </g>
      )}

      {drag && (
        <Footprint
          box={outlineAt(elements[drag.index], drag.center)}
          placement={drag.placement}
        />
      )}
      {ghostElement && (
        <Footprint
          box={outlineAt(ghostElement, ghost.center)}
          placement={ghost.placement}
        />
      )}

      {drawOrder.map(({ element, index }) => {
        if (drag?.moved && drag.index === index) return null;
        if (objectResize?.index === index) return null;
        const placement = placementAt(
          content,
          element,
          { x: element.position?.x ?? 0, z: element.position?.z ?? 0 },
          index
        ).placement;
        const label = labelFor?.(element) ?? element.id;
        const classes = [
          'floor-plan-element',
          index === selectedIndex ? 'selected' : '',
          placement === Placement.OK ? '' : 'invalid',
        ].join(' ');
        return (
          <PlacedElement
            key={`${element.id}-${index}`}
            element={element}
            center={{
              x: element.position?.x ?? 0,
              z: element.position?.z ?? 0,
            }}
            texture={textureOf(element)}
            className={classes.trim()}
            filter={`url(#${prefix}-shadow)`}
            {...(readOnly
              ? {}
              : {
                  tabIndex: 0,
                  role: 'button',
                  'aria-label': label,
                  'aria-pressed': index === selectedIndex,
                  onPointerDown: (event) => startDrag(event, index),
                  onFocus: () => onSelect?.(index),
                  onKeyDown: (event) => keyDown(event, index),
                })}
          >
            <title>{`${label} (${element.id})`}</title>
          </PlacedElement>
        );
      })}

      {drag?.moved && (
        <PlacedElement
          element={elements[drag.index]}
          center={drag.center}
          texture={textureOf(elements[drag.index])}
          className={`floor-plan-ghost ${drag.placement}`}
          filter={`url(#${prefix}-lift)`}
        />
      )}
      {ghostElement && (
        <PlacedElement
          element={ghostElement}
          center={ghost.center}
          texture={textureOf(ghostElement)}
          className={`floor-plan-ghost ${ghost.placement}`}
          filter={`url(#${prefix}-lift)`}
        />
      )}

      {objectResize && (
        <>
          <Footprint
            box={outlineAt(
              objectResize.candidate,
              objectResize.candidate.position
            )}
            placement={objectResize.placement}
          />
          <PlacedElement
            element={objectResize.candidate}
            center={objectResize.candidate.position}
            texture={textureOf(objectResize.candidate)}
            className={`floor-plan-ghost ${objectResize.placement}`}
            filter={`url(#${prefix}-lift)`}
          />
        </>
      )}
      {selected && canResizeObjects && (
        <g className="floor-plan-obj-handles">
          {objectHandles(selected).map((handle) => (
            <rect
              key={handle.sides.join('-')}
              className={`floor-plan-obj-handle${handle.sides.length === 2 ? ' corner' : ''}`}
              x={handle.point.x - unit * 0.35}
              y={handle.point.z - unit * 0.35}
              width={unit * 0.7}
              height={unit * 0.7}
              rx={unit * 0.12}
              onPointerDown={(event) =>
                startObjectResize(event, selectedIndex, handle.sides)
              }
            >
              <title>{resizeLabels?.object}</title>
            </rect>
          ))}
        </g>
      )}
      {selected && selectedBox && (
        <SelectionControls
          box={selectedBox}
          dimensions={dimensions}
          unit={unit}
          label={labelFor?.(selected) ?? selected.id}
          actionLabels={actionLabels}
          onRotate={() => onCommand?.(selectedIndex, 'rotate')}
          onRemove={() => onCommand?.(selectedIndex, 'remove')}
        />
      )}
      {canResize && !drag && (
        <ResizeHandles
          box={{
            minX: -width / 2,
            maxX: width / 2,
            minZ: -length / 2,
            maxZ: length / 2,
          }}
          labels={resizeLabels}
          onStart={startResize}
          onKeyResize={keyResize}
        />
      )}
      {resize && <ResizePreview box={resize.outline} unit={unit} />}
      {children}
    </svg>
  );
}
