/**
 * Line-art pizza used where a product has no photo (the API has no images yet). Decorative:
 * hidden from assistive tech. The seed (product id or name) varies the toppings, so cards of
 * different products do not look identical. Colours come from the theme tokens.
 */

function hash(text) {
  let value = 2166136261;
  for (const char of String(text ?? '')) {
    value ^= char.codePointAt(0);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** Deterministic pseudo-random numbers in [0, 1) for a seed (mulberry32). */
function randomFor(seed) {
  let state = hash(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toppingsFor(seed, count = 9) {
  const random = randomFor(seed);
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + random() * 0.6;
    const radius = 12 + random() * 20;
    return {
      x: 60 + Math.cos(angle) * radius,
      y: 60 + Math.sin(angle) * radius,
      r: 4 + random() * 2.5,
      basil: random() < 0.3,
    };
  });
}

export default function PizzaIllustration({ seed, className = 'pizza-art' }) {
  const toppings = toppingsFor(seed);
  return (
    <svg
      className={className}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="pizza-art-crust" cx="60" cy="60" r="50" />
      <circle className="pizza-art-sauce" cx="60" cy="60" r="41" />
      <path
        className="pizza-art-cheese"
        d="M60 24c9 1 17 4 22 10 6 6 4 12 9 18 4 6 1 13-3 18-5 7-12 9-19 13-7 3-14 2-20-2-7-4-14-6-18-13-4-6-3-13-1-19 2-7 7-12 12-17 5-5 11-8 18-8z"
      />
      {toppings.map((topping, index) =>
        topping.basil ? (
          <ellipse
            key={index}
            className="pizza-art-basil"
            cx={topping.x}
            cy={topping.y}
            rx={topping.r + 1}
            ry={topping.r - 1.5}
            transform={`rotate(${(index * 47) % 180} ${topping.x} ${topping.y})`}
          />
        ) : (
          <circle
            key={index}
            className="pizza-art-topping"
            cx={topping.x}
            cy={topping.y}
            r={topping.r}
          />
        )
      )}
      <path
        className="pizza-art-slice"
        d="M60 10v100M10 60h100M25 25l70 70M95 25l-70 70"
      />
    </svg>
  );
}
