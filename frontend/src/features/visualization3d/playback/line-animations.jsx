import { useEffect, useRef } from 'react';
import { Box3, CanvasTexture, Group } from 'three';
import { createPizzaActors } from './animations/pizza-actors.js';
import { attachBeltAnimation } from './animations/belt-animation.js';
import { attachArmAnimation } from './animations/arm-animation.js';
import { attachOvenAnimation } from './animations/oven-animation.js';
import {
  attachEmployeeMarkers,
  canvasLabel,
} from './animations/employee-markers.js';
import { attachSelectedPizza } from './animations/selected-pizza.js';
import { kitchenOvenAnchors, ovenAnchors } from './oven-geometry.js';
import { lineAnchors } from './line-geometry.js';

/**
 * Animations of the assembly line (VIS08), mounted inside the line group so
 * every pizza actor uses line-local coordinates. Detached and disposed when
 * the playback or the line changes, or the scene unmounts.
 *
 * `onReady(playback)` runs once the animations listen to the playback: a plan
 * loaded before that would not be animated.
 */
export default function LineAnimations({
  playback,
  line,
  pizzaId = null,
  onReady,
}) {
  const groupRef = useRef(null);
  // Another selection must not detach the animations of the plan being played.
  const pizzaIdRef = useRef(pizzaId);
  useEffect(() => {
    pizzaIdRef.current = pizzaId;
  }, [pizzaId]);

  useEffect(() => {
    const group = groupRef.current;
    const lineGroup = group?.parent;
    if (!group || !lineGroup || playback.disposed) return undefined;
    if (!playback.mapping.ok) {
      onReady?.(playback); // loading a plan reports why it cannot be played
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

    // Ovens placed elsewhere in the kitchen: from the kitchen JSON, with the
    // top of the rendered model when it is in the scene.
    const content = playback.kitchen?.content ?? {};
    let root = lineGroup;
    while (root.parent) root = root.parent;
    const kitchenOven = (oven) => {
      const element = (content.elements ?? []).find(
        (e) => e?.id === oven.elementId
      );
      const model = element ? root.getObjectByName(element.id) : null;
      const topY = model ? new Box3().setFromObject(model).max.y : null;
      return kitchenOvenAnchors(oven, element, content.assemblyLine, topY);
    };

    const panel = new Group();
    panel.name = 'oven-slot-indicators';
    group.add(panel);
    const detachOvens = attachOvenAnimation({
      playback,
      actors,
      anchors,
      ovens: new Map(
        [...playback.mapping.ovens].map(([id, oven]) => [
          id,
          ovenAnchors(oven, lineElements) ?? kitchenOven(oven),
        ])
      ),
      panel,
    });

    // Employee labels over the crusts being assembled (VIS08.11).
    const detachMarkers = attachEmployeeMarkers({
      playback,
      actors,
      makeLabel: (text, colour) => canvasLabel(text, colour, CanvasTexture),
    });

    const detachSelected = attachSelectedPizza({
      playback,
      actors,
      pizzaId: () => pizzaIdRef.current,
    });

    // Everything listens now: a plan waiting for the scene can start.
    playback.attachScene();
    onReady?.(playback);

    return () => {
      detachSelected();
      detachMarkers();
      detachOvens();
      group.remove(panel);
      detachArms();
      detachBelt();
      actors.dispose();
    };
  }, [playback, line, onReady]);

  return <group ref={groupRef} name="pizza-actors" />;
}
