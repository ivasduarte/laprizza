import { useEffect, useRef } from 'react';
import { createPizzaActors } from './animations/pizza-actors.js';
import { attachBeltAnimation } from './animations/belt-animation.js';
import { attachArmAnimation } from './animations/arm-animation.js';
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

    const { dispenser, conveyor } = playback.mapping.line;
    const detachBelt = attachBeltAnimation({
      playback,
      actors,
      anchors,
      parts: {
        release: () => part(dispenser, 'release'),
        belt: () => part(conveyor, 'belt'),
        rollers: () => part(conveyor, 'rollers'),
      },
    });

    // After the belt animation: it creates the crusts the arms deposit on.
    const lineElements = line.content?.elements ?? [];
    const armX = new Map(
      [...playback.mapping.arms.values()]
        .flat()
        .map((id) => [
          id,
          Number(lineElements.find((e) => e.id === id)?.position?.x) || 0,
        ])
    );
    const detachArms = attachArmAnimation({
      playback,
      actors,
      anchors,
      armX,
      joints: (armId) => ({
        shoulder: part(armId, 'shoulder'),
        elbow: part(armId, 'elbow'),
      }),
    });

    return () => {
      detachArms();
      detachBelt();
      actors.dispose();
    };
  }, [playback, line]);

  return <group ref={groupRef} name="pizza-actors" />;
}
