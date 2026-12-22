/**
 * Line-art glass used where a drink has no photo. Decorative: hidden from assistive tech.
 * The drink's name picks the liquid's tone (cola, orange, beer, wine...), so different drinks
 * do not look identical. Colours come from the drink-art classes in index.css.
 */
import { drinkTone } from './drink-tone.js';

const BUBBLES = [
  [52, 78, 2.2],
  [62, 66, 1.6],
  [57, 92, 1.8],
  [70, 84, 1.4],
  [49, 62, 1.3],
];

export default function DrinkIllustration({
  name,
  className = 'pizza-art drink-art',
}) {
  const tone = drinkTone(name);
  return (
    <svg
      className={className}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
    >
      <path className="drink-art-straw" d="M66 46 80 10h6" />
      <path
        className={`drink-art-liquid drink-art-liquid--${tone}`}
        d="M37 46h46l-6 58a6 6 0 0 1-6 5H49a6 6 0 0 1-6-5z"
      />
      {BUBBLES.map(([cx, cy, r]) => (
        <circle
          key={`${cx}-${cy}`}
          className="drink-art-bubble"
          cx={cx}
          cy={cy}
          r={r}
        />
      ))}
      <path
        className="drink-art-glass"
        d="M33 28h54l-8 77a7 7 0 0 1-7 6H48a7 7 0 0 1-7-6z"
      />
      <circle className="drink-art-lemon" cx="34" cy="32" r="11" />
      <path
        className="drink-art-lemon-slice"
        d="M34 21v22M23 32h22M26 24l16 16M42 24 26 40"
      />
    </svg>
  );
}
