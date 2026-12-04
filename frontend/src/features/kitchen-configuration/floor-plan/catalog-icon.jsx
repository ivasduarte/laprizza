import { useId } from 'react';
import ElementArt from './floor-plan-art.jsx';
import { footprint } from './floor-plan-geometry.js';

/** Top-view picture of a catalogue item, drawn like on the plan (with its texture). */
export default function CatalogIcon({ item }) {
  const id = `ci${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const probe = { type: item.type, model: item.model, scale: item.scale };
  const { width, depth } = footprint(probe);
  const side = Math.max(width, depth) * 1.25;
  return (
    <svg
      className="floor-plan-card-icon"
      viewBox={`${-side / 2} ${-side / 2} ${side} ${side}`}
      aria-hidden="true"
    >
      <defs>
        <pattern id={id} patternUnits="userSpaceOnUse" width={1} height={1}>
          <image
            href={item.material.colorMap}
            width={1}
            height={1}
            preserveAspectRatio="xMidYMid slice"
          />
        </pattern>
        <radialGradient id="fp-dome" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <ElementArt element={probe} width={width} depth={depth} texture={id} />
    </svg>
  );
}
