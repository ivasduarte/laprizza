import { ComponentRole, ResourceType } from './plan-contract.js';

/**
 * Maps the plan's resources and the pizza components to the 3D objects of the
 * kitchen (VIS08). The scene groups are named after their JSON element ids, so
 * every entry here is an element id to find with `scene.getObjectByName`.
 *
 * - Operational resources point to their 3D element through `elementId`
 *   (BCK13); the 3D scene is never an independent authority on resources.
 * - Robotic arms are assigned by component role (one arm group per role),
 *   in their order along the line: sauce first, then cheese, then toppings.
 *
 * A missing mapping is reported as a problem: playback is blocked, never
 * remapped to another object.
 */

export const MappingProblem = Object.freeze({
  UNMAPPED_RESOURCE: 'UNMAPPED_RESOURCE',
  MISSING_LINE_PART: 'MISSING_LINE_PART',
  NO_ROBOTIC_ARM: 'NO_ROBOTIC_ARM',
});

/** Line element types the animation needs, one of each. */
export const LinePart = Object.freeze({
  DISPENSER: 'crust-dispenser',
  PLATFORM: 'receiving-platform',
  CONVEYOR: 'conveyor-belt',
});

export const ROBOTIC_ARM = 'robotic-arm';

/** Roles deposited by the arms, in deposition order along the line. */
export const ARM_ROLES = Object.freeze([
  ComponentRole.SAUCE,
  ComponentRole.CHEESE,
  ComponentRole.TOPPING,
]);

/**
 * @param options.resources content.operationalResources of the kitchen configuration.
 * @param options.kitchenElements content.elements of the kitchen configuration.
 * @param options.lineElements content.elements of the placed assembly line.
 * @returns {{ ok: boolean, problems: object[], employees: Map, ovens: Map,
 *   line: object, arms: Map }}
 */
export function buildSceneMapping({
  resources = [],
  kitchenElements = [],
  lineElements = [],
}) {
  const problems = [];
  const elementIds = new Set(
    [...kitchenElements, ...lineElements]
      .map((element) => element?.id)
      .filter(Boolean)
  );

  const employees = new Map();
  const ovens = new Map();
  for (const resource of resources) {
    if (!elementIds.has(resource.elementId)) {
      problems.push({
        code: MappingProblem.UNMAPPED_RESOURCE,
        resourceId: resource.id,
        message: `Resource ${resource.id} points to unknown 3D element ${resource.elementId}`,
      });
      continue;
    }
    if (resource.type === ResourceType.ASSEMBLY_EMPLOYEE) {
      employees.set(resource.id, { elementId: resource.elementId });
    } else if (resource.type === ResourceType.OVEN) {
      ovens.set(resource.id, {
        elementId: resource.elementId,
        capacity: resource.capacity,
      });
    }
  }

  const line = {};
  for (const [key, type] of Object.entries(LinePart)) {
    // The main belt is the longest one; shorter ones are branches to ovens.
    const element = lineElements
      .filter((e) => e?.type === type)
      .reduce(
        (best, e) =>
          !best || (Number(e.scale?.x) || 1) > (Number(best.scale?.x) || 1)
            ? e
            : best,
        null
      );
    if (element) {
      line[key.toLowerCase()] = element.id;
    } else {
      problems.push({
        code: MappingProblem.MISSING_LINE_PART,
        message: `The assembly line has no ${type}`,
      });
    }
  }

  const armIds = lineElements
    .filter((e) => e?.type === ROBOTIC_ARM)
    .sort((a, b) => (a.position?.x ?? 0) - (b.position?.x ?? 0))
    .map((e) => e.id);
  if (!armIds.length) {
    problems.push({
      code: MappingProblem.NO_ROBOTIC_ARM,
      message: 'The assembly line has no robotic arm',
    });
  }

  return {
    ok: problems.length === 0,
    problems,
    employees,
    ovens,
    line,
    arms: armsByRole(armIds),
  };
}

/**
 * Splits the arms, in line order, into one consecutive group per role. With
 * fewer arms than roles, neighbouring roles share an arm.
 */
export function armsByRole(armIds) {
  const groups = new Map();
  if (!armIds.length) return groups;
  const n = armIds.length;
  const roles = ARM_ROLES.length;
  ARM_ROLES.forEach((role, r) => {
    const from = Math.floor((r * n) / roles);
    const to = Math.floor(((r + 1) * n) / roles);
    groups.set(
      role,
      to > from ? armIds.slice(from, to) : [armIds[Math.min(from, n - 1)]]
    );
  });
  return groups;
}

/**
 * Deposition steps of a pizza: each sauce, cheese or topping BOM entry is
 * placed by an arm of its role group, entries of one role taking turns.
 * The dough is not an arm step (it comes from the dispenser).
 */
export function depositionSteps(pizza, arms) {
  const used = new Map();
  return ARM_ROLES.flatMap((role) =>
    pizza.components
      .filter((component) => component.role === role)
      .map((component) => {
        const group = arms.get(role) ?? [];
        const turn = used.get(role) ?? 0;
        used.set(role, turn + 1);
        return {
          componentId: component.id,
          role,
          armId: group[turn % group.length],
        };
      })
  );
}
