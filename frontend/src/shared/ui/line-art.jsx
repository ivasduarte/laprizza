/**
 * Hand-drawn style line art (basil leaf, flour dust, wood-fired oven emblem) that pairs with the
 * food illustrations and photos. Decorative only: hidden from assistive tech. Strokes use
 * currentColor, so each place picks the colour from the theme tokens.
 */

const svgProps = (className, viewBox) => ({
  className,
  viewBox,
  'aria-hidden': true,
  focusable: 'false',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
});

export function BasilLeaf({ className = 'line-art line-art-basil' }) {
  return (
    <svg {...svgProps(className, '0 0 64 64')}>
      <path d="M10 54C8 34 22 14 52 10c2 22-12 42-42 44z" />
      <path d="M10 54C22 42 32 30 44 18" />
      <path d="M22 40l-2-10M28 33l-1-10M34 27l1-9M27 43l9 0M33 36l9-1M39 29l7-2" />
    </svg>
  );
}

export function FlourDust({ className = 'line-art line-art-flour' }) {
  const dots = [
    [8, 30, 1.6],
    [16, 18, 1.1],
    [22, 36, 2.1],
    [30, 12, 1.4],
    [36, 28, 1],
    [42, 40, 1.7],
    [48, 20, 1.2],
    [56, 34, 2],
    [26, 48, 1.1],
    [50, 50, 1.4],
  ];
  return (
    <svg {...svgProps(className, '0 0 64 64')} strokeWidth={0}>
      {dots.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" />
      ))}
      <path
        d="M6 44c8-6 16-6 24-1s16 5 26-2"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeDasharray="2 5"
      />
    </svg>
  );
}

/** Round emblem: a dome oven with flames, inside a double ring. */
export function OvenEmblem({ className = 'line-art line-art-oven' }) {
  return (
    <svg {...svgProps(className, '0 0 96 96')}>
      <circle cx="48" cy="48" r="44" />
      <circle cx="48" cy="48" r="37" strokeDasharray="1 5" />
      <path d="M22 66h52" />
      <path d="M26 66V54c0-14 10-24 22-24s22 10 22 24v12" />
      <path d="M38 66V56a10 10 0 0 1 20 0v10" />
      <path d="M44 62c-2-3 0-6 2-8 0 3 2 4 3 2 1-2 0-4-1-6 4 2 6 6 4 10" />
      <path d="M48 30v-8M44 22h8" />
      <path d="M30 74h36" />
    </svg>
  );
}
