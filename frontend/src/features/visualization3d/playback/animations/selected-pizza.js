import { Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { CRUST_RADIUS } from '../line-geometry.js';

/** Same colour as the outline of a selected object. */
const SELECTED_COLOUR = '#7cf0ff';

/**
 * WEB08: ring around the pizza selected in the address. It is a child of the pizza actor, so it
 * moves and disappears with it. Attach after the belt animation (which creates the crusts).
 *
 * @param options.pizzaId () => string | null: read in each frame.
 * @returns detach function.
 */
export function attachSelectedPizza({ playback, actors, pizzaId }) {
  const geometry = new TorusGeometry(CRUST_RADIUS * 1.25, 0.02, 8, 48);
  const material = new MeshBasicMaterial({ color: SELECTED_COLOUR });
  const ring = new Mesh(geometry, material);
  ring.name = 'selected-pizza';
  ring.rotation.x = Math.PI / 2;

  const offFrame = playback.onFrame(() => {
    const actor = actors.get(pizzaId());
    if (ring.parent === actor) return;
    if (actor) actor.add(ring);
    else ring.removeFromParent();
  });

  return () => {
    offFrame();
    ring.removeFromParent();
    geometry.dispose();
    material.dispose();
  };
}
