/**
 * Top-view drawings of the kitchen objects for the 2D floor plan (Sims-like build mode).
 *
 * Each drawing fills a `width` x `depth` box centred on (0, 0), with the front of the
 * object at +depth/2 (bottom of the plan, +z), the same as the 3D models. `texture` is the
 * id of an SVG pattern with the object's texture (from its JSON material), so the plan
 * shows the same surfaces as the 3D viewer.
 */

const fillOf = (texture, fallback) => (texture ? `url(#${texture})` : fallback);

/** Stone oven: square base, round dome and the mouth opening at the front. */
function Oven({ width, depth, texture }) {
  const r = Math.min(width, depth) * 0.42;
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.06}
        fill={fillOf(texture, '#8d8d8d')}
      />
      <circle
        cx={0}
        cy={-depth * 0.04}
        r={r}
        fill={fillOf(texture, '#a9a9a9')}
      />
      <circle cx={0} cy={-depth * 0.04} r={r} fill="url(#fp-dome)" />
      <path
        d={`M ${-r * 0.55} ${depth / 2} A ${r * 0.55} ${r * 0.55} 0 0 1 ${r * 0.55} ${depth / 2} Z`}
        fill="#1b1210"
      />
      <path
        d={`M ${-r * 0.35} ${depth / 2} A ${r * 0.35} ${r * 0.35} 0 0 1 ${r * 0.35} ${depth / 2} Z`}
        fill="#f08a24"
        opacity={0.85}
      />
    </>
  );
}

/** Steel work table: textured top with a rolled edge. */
function WorkTable({ width, depth, texture }) {
  const inset = Math.min(width, depth) * 0.08;
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.04}
        fill={fillOf(texture, '#c9ced3')}
      />
      <rect
        x={-width / 2 + inset}
        y={-depth / 2 + inset}
        width={width - 2 * inset}
        height={depth - 2 * inset}
        rx={0.03}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={0.55}
        strokeWidth={0.03}
      />
    </>
  );
}

/** Upright fridge: two doors split in the middle, handles at the front. */
function Fridge({ width, depth, texture }) {
  const handle = Math.min(width * 0.3, 0.25);
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.06}
        fill={fillOf(texture, '#eef1f4')}
      />
      <line
        x1={0}
        y1={-depth / 2 + 0.05}
        x2={0}
        y2={depth / 2}
        stroke="#5b6670"
        strokeWidth={0.025}
      />
      <rect
        x={-handle - 0.05}
        y={depth / 2 - 0.09}
        width={handle}
        height={0.05}
        rx={0.02}
        fill="#5b6670"
      />
      <rect
        x={0.05}
        y={depth / 2 - 0.09}
        width={handle}
        height={0.05}
        rx={0.02}
        fill="#5b6670"
      />
    </>
  );
}

/** Wooden shelves: frame with boards seen from above and jars on them. */
function Shelves({ width, depth, texture }) {
  const jars = Math.max(2, Math.floor(width / 0.3));
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.03}
        fill={fillOf(texture, '#7a5233')}
      />
      {Array.from({ length: jars }, (_, i) => (
        <circle
          key={i}
          cx={-width / 2 + (width / jars) * (i + 0.5)}
          cy={0}
          r={Math.min(depth * 0.28, 0.1)}
          fill={['#c8231a', '#f6b92a', '#4f8a3c'][i % 3]}
          stroke="#2a1512"
          strokeWidth={0.015}
        />
      ))}
    </>
  );
}

/** Low cabinet: wooden top, door gaps and knobs at the front. */
function Cabinet({ width, depth, texture }) {
  const doors = Math.max(1, Math.round(width / 0.5));
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.04}
        fill={fillOf(texture, '#7a5233')}
      />
      {Array.from({ length: doors - 1 }, (_, i) => {
        const x = -width / 2 + (width / doors) * (i + 1);
        return (
          <line
            key={i}
            x1={x}
            y1={-depth / 2 + 0.06}
            x2={x}
            y2={depth / 2}
            stroke="#2a1512"
            strokeWidth={0.02}
          />
        );
      })}
      {Array.from({ length: doors }, (_, i) => (
        <circle
          key={i}
          cx={-width / 2 + (width / doors) * (i + 0.5)}
          cy={depth / 2 - 0.07}
          r={0.03}
          fill="#d9c2a0"
        />
      ))}
    </>
  );
}

/** Ingredient bins: steel frame with coloured bins (tomato, cheese, basil, olives...). */
function IngredientBins({ width, depth, texture }) {
  const bins = Math.max(2, Math.round(width / 0.3));
  const gap = 0.05;
  const binWidth = (width - gap * (bins + 1)) / bins;
  const colours = ['#d7301f', '#f4d35e', '#4f8a3c', '#3b2b26', '#e9e1cf'];
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.04}
        fill={fillOf(texture, '#c9ced3')}
      />
      {Array.from({ length: bins }, (_, i) => (
        <rect
          key={i}
          x={-width / 2 + gap + i * (binWidth + gap)}
          y={-depth / 2 + gap}
          width={binWidth}
          height={depth - 2 * gap}
          rx={0.03}
          fill={colours[i % colours.length]}
          stroke="#2a1512"
          strokeOpacity={0.5}
          strokeWidth={0.015}
        />
      ))}
    </>
  );
}

/** Dough tray rack: wooden frame with dough balls on the top tray. */
function DoughTrays({ width, depth, texture }) {
  const cols = Math.max(2, Math.floor(width / 0.18));
  const rows = Math.max(1, Math.floor(depth / 0.18));
  const r = Math.min(width / cols, depth / rows) * 0.36;
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.03}
        fill={fillOf(texture, '#b88a5a')}
      />
      {Array.from({ length: cols * rows }, (_, i) => (
        <circle
          key={i}
          cx={-width / 2 + (width / cols) * ((i % cols) + 0.5)}
          cy={-depth / 2 + (depth / rows) * (Math.floor(i / cols) + 0.5)}
          r={r}
          fill="#f6e7c8"
          stroke="#c9a978"
          strokeWidth={0.015}
        />
      ))}
    </>
  );
}

/** Conveyor (kitchen element of type assembly-line): rubber belt with slats. */
function Conveyor({ width, depth, texture }) {
  const slats = Math.max(3, Math.floor(width / 0.2));
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.03}
        fill={fillOf(texture, '#2b2b2b')}
      />
      {Array.from({ length: slats }, (_, i) => {
        const x = -width / 2 + (width / slats) * (i + 0.5);
        return (
          <line
            key={i}
            x1={x}
            y1={-depth / 2 + 0.06}
            x2={x}
            y2={depth / 2 - 0.06}
            stroke="#000"
            strokeOpacity={0.35}
            strokeWidth={0.02}
          />
        );
      })}
    </>
  );
}

/** Any other element: a textured crate. */
function Crate({ width, depth, texture }) {
  return (
    <>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        rx={0.04}
        fill={fillOf(texture, '#c8231a')}
      />
      <path
        d={`M ${-width / 2} ${-depth / 2} L ${width / 2} ${depth / 2} M ${width / 2} ${-depth / 2} L ${-width / 2} ${depth / 2}`}
        stroke="#000"
        strokeOpacity={0.25}
        strokeWidth={0.03}
      />
    </>
  );
}

const BY_MODEL = Object.freeze({
  'work-table': WorkTable,
  fridge: Fridge,
  shelves: Shelves,
  cabinet: Cabinet,
  'ingredient-bins': IngredientBins,
  'dough-trays': DoughTrays,
});

const BY_TYPE = Object.freeze({ equipment: Oven, 'assembly-line': Conveyor });

/** Drawing of an element: by its furniture model, then by its type, else a crate. */
export default function ElementArt({ element, width, depth, texture }) {
  const Art = BY_MODEL[element?.model] ?? BY_TYPE[element?.type] ?? Crate;
  return <Art width={width} depth={depth} texture={texture} />;
}
