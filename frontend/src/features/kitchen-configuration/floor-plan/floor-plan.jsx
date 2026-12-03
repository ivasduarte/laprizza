import { useId, useMemo, useRef, useState } from 'react';
import {
  GRID_STEP,
  Placement,
  footprint,
  outline,
  outlineAt,
  placementOf,
  snapCenter,
  yRotation,
} from './floor-plan-geometry.js';
import { newElement } from './floor-plan-content.js';
import ElementArt from './floor-plan-art.jsx';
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
  children,
}) {
  const svgRef = useRef(null);
  const prefix = `fp${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const [drag, setDrag] = useState(null); // { index, offset, center, placement }
  const [ghost, setGhost] = useState(null); // { center, placement } of the catalogue item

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
      dimensions
    );
    setDrag({
      ...drag,
      center,
      moved: true,
      placement: placementOf(
        outlineAt(element, center),
        elements,
        dimensions,
        drag.index,
        walls
      ),
    });
  };

  const endDrag = () => {
    if (!drag) return;
    const { position } = elements[drag.index];
    const changed =
      drag.center.x !== position.x || drag.center.z !== position.z;
    if (changed && drag.placement === Placement.OK)
      onMove?.(drag.index, drag.center);
    setDrag(null);
  };

  // ---------- dropping a catalogue item (HTML drag and drop) ----------

  const ghostFor = (event) => {
    const point = pointAt(event);
    if (!point || !dropItem) return null;
    const probe = newElement(dropItem, elements, point);
    const center = snapCenter(probe, point, dimensions);
    return {
      center,
      placement: placementOf(
        outlineAt(probe, center),
        elements,
        dimensions,
        -1,
        walls
      ),
    };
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
      onDropItem?.(dropItem, target.center);
  };

  // ---------- keyboard ----------

  const keyDown = (event, index) => {
    const command = KEY_COMMANDS[event.key];
    if (readOnly || !command) return;
    event.preventDefault();
    onCommand?.(index, command);
  };

  const bounds = planBounds(dimensions, walls);
  const view = `${bounds.minX} ${bounds.minZ} ${bounds.width} ${bounds.length}`;
  const assemblyLine = content.assemblyLine?.position;
  const ghostElement =
    ghost && dropItem ? newElement(dropItem, elements, ghost.center) : null;
  const selected = !readOnly && !drag ? elements[selectedIndex] : null;
  const selectedBox = selected ? outline(selected) : null;

  return (
    <svg
      ref={svgRef}
      className={`floor-plan${readOnly ? ' floor-plan-readonly' : ''}${drag ? ' dragging' : ''}`}
      viewBox={view}
      role="group"
      aria-label={ariaLabel}
      onPointerMove={continueDrag}
      onPointerUp={endDrag}
      onPointerCancel={() => setDrag(null)}
      onPointerDown={(event) => {
        if (readOnly) {
          const point = onPick && pointAt(event);
          if (point) onPick(point);
          return;
        }
        if (event.target === event.currentTarget) onSelect?.(-1);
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
        onPointerDown={() => !readOnly && onSelect?.(-1)}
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
      {walls.map((wall, index) => (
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
      ))}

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

      {elements.map((element, index) => {
        if (drag?.moved && drag.index === index) return null;
        const placement = placementOf(
          outline(element),
          elements,
          dimensions,
          index,
          walls
        );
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
      {children}
    </svg>
  );
}
