import { useEffect, useRef } from 'react';
import { createPizzaActors } from './animations/pizza-actors.js';
import { attachDispenserAnimation } from './animations/dispenser-animation.js';
import { lineAnchors } from './line-geometry.js';

/**
 * Animations of the assembly line (VIS08), mounted inside the line group so
 * every pizza actor uses line-local coordinates. Detached and disposed when
 * the playback or the line changes, or the scene unmounts.
 */
export default function LineAnimations({ playback, line }) {
  const groupRef = useRef(null);

  useEffect(() => {
    const group = groupRef.current;
    const lineGroup = group?.parent;
    if (!group || !lineGroup || playback.disposed || !playback.mapping.ok) {
      return undefined;
    }

    const actors = createPizzaActors(group);
    const anchors = lineAnchors(line.content?.elements ?? [], playback.mapping);
    const part = (elementId, name) =>
      lineGroup.getObjectByName(elementId)?.getObjectByName(name) ?? null;

    const detachDispenser = attachDispenserAnimation({
      playback,
      actors,
      anchors,
      release: () => part(playback.mapping.line.dispenser, 'release'),
    });

    return () => {
      detachDispenser();
      actors.dispose();
    };
  }, [playback, line]);

  return <group ref={groupRef} name="pizza-actors" />;
}
