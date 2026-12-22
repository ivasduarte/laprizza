import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { CRUST_RADIUS, CRUST_THICKNESS } from '../line-geometry.js';

/**
 * 3D objects of the pizzas being played (VIS08), one group per pizza id,
 * added under `parent` (the assembly line group, so positions are line-local).
 * Created imperatively: tweens move them, React never re-renders them.
 */
export function createPizzaActors(parent) {
  const geometry = new CylinderGeometry(
    CRUST_RADIUS,
    CRUST_RADIUS,
    CRUST_THICKNESS,
    32
  );
  const material = new MeshStandardMaterial({
    color: '#e3c48d',
    roughness: 0.85,
  });
  const actors = new Map();

  const remove = (pizzaId) => {
    const actor = actors.get(pizzaId);
    if (!actor) return;
    parent.remove(actor);
    actors.delete(pizzaId);
  };

  return {
    /** The actor of a pizza, created on first use. */
    ensure(pizzaId) {
      let actor = actors.get(pizzaId);
      if (!actor) {
        actor = new Group();
        actor.name = `pizza-${pizzaId}`;
        actor.userData.pizzaId = pizzaId;
        const crust = new Mesh(geometry, material);
        crust.name = 'crust';
        crust.castShadow = true;
        crust.receiveShadow = true;
        actor.add(crust);
        parent.add(actor);
        actors.set(pizzaId, actor);
      }
      return actor;
    },
    get(pizzaId) {
      return actors.get(pizzaId) ?? null;
    },
    remove,
    clear() {
      for (const id of [...actors.keys()]) remove(id);
    },
    get size() {
      return actors.size;
    },
    dispose() {
      this.clear();
      geometry.dispose();
      material.dispose();
    },
  };
}
