import { isDeepStrictEqual } from 'node:util';
import Ajv from 'ajv';
import { DomainError } from '../domain-error.js';
import schema from './kitchen-configuration.schema.json' with { type: 'json' };
import {
  collectRequiredTextureViolations,
  isValidAssetReference,
} from '../material/material.domain.js';
import {
  collectElementBoundsViolations,
  collectPlacementViolations,
  Frame,
} from '../spatial/bounds.domain.js';

// Kept as part of this module's API (used by existing callers and tests).
export { isValidAssetReference };

export const OperationalResourceType = Object.freeze({
  ASSEMBLY_EMPLOYEE: 'ASSEMBLY_EMPLOYEE',
  OVEN: 'OVEN',
});

export const PreparationStage = Object.freeze({
  ASSEMBLY: 'ASSEMBLY',
  COOKING: 'COOKING',
});

const ajv = new Ajv({ allErrors: true });
const validateSchema = ajv.compile(schema);

const ERROR_PREFIX = 'Invalid Kitchen Configuration Content';

function contentError(violations) {
  const error = new DomainError(`${ERROR_PREFIX}: ${violations.join(', ')}`);
  error.details = violations;
  return error;
}

const round = (value) => Math.round(value * 1000) / 1000;

/**
 * Validates the wall list against the kitchen dimensions (VIS04): unique ids, non-zero
 * length, centre line within half a thickness of the floor, height within the kitchen, and
 * textured materials.
 */
export function collectWallViolations(walls, dimensions) {
  const violations = [];
  const ids = new Set();
  walls.forEach((wall, index) => {
    const path = `/walls/${index}`;
    if (ids.has(wall.id)) violations.push(`${path}/id duplicate wall id '${wall.id}'`);
    ids.add(wall.id);

    if (wall.start.x === wall.end.x && wall.start.z === wall.end.z) {
      violations.push(`${path}/end must be different from start (the wall needs a length)`);
    }
    const reach = {
      ...dimensions,
      width: dimensions.width + wall.thickness,
      length: dimensions.length + wall.thickness,
    };
    violations.push(...collectPlacementViolations(wall.start, reach, `${path}/start`));
    violations.push(...collectPlacementViolations(wall.end, reach, `${path}/end`));
    if (wall.height > dimensions.height) {
      violations.push(
        `${path}/height must be at most ${round(dimensions.height)} (the height of the kitchen)`,
      );
    }
    violations.push(...collectRequiredTextureViolations(wall.material, `${path}/material`));
  });
  return violations;
}

/**
 * Domain rules for operational resources (BCK13.1 & A7):
 * - Unique resource IDs within the kitchen configuration;
 * - Blank/whitespace-only IDs are rejected;
 * - Assembly employees have capacity 1 (one pizza assembled at a time); ovens have capacity >= 1 (pizza slots);
 * - Finishing employees are not part of this scheduling model;
 * - Mandatory elementId must reference an existing 3D element in the kitchen or its placed assembly line.
 */
export function collectOperationalResourceViolations(resources = [], knownElementIds = new Set()) {
  const violations = [];
  const ids = new Set();

  resources.forEach((resource, index) => {
    const path = `/operationalResources/${index}`;

    if (typeof resource.id !== 'string' || resource.id.trim().length === 0) {
      violations.push(`${path}/id must be a non-blank string`);
    } else if (ids.has(resource.id)) {
      violations.push(`${path}/id duplicate operational resource id '${resource.id}'`);
    } else {
      ids.add(resource.id);
    }

    if (resource.type === OperationalResourceType.ASSEMBLY_EMPLOYEE && resource.capacity !== 1) {
      violations.push(`${path}/capacity must be 1 for ASSEMBLY_EMPLOYEE`);
    }

    if (typeof resource.elementId !== 'string' || resource.elementId.trim().length === 0) {
      violations.push(`${path}/elementId is required and must be a non-blank string`);
    } else if (!knownElementIds.has(resource.elementId)) {
      violations.push(`${path}/elementId references unknown 3D element '${resource.elementId}'`);
    }
  });

  return violations;
}

/**
 * Domain rules for preparation definitions and precedence constraints (BCK13.2 & A5):
 * - Unique preparation IDs and non-blank names;
 * - Stage matches requiredResourceType (ASSEMBLY -> ASSEMBLY_EMPLOYEE, COOKING -> OVEN);
 * - Missing resources: kitchen must declare at least one operational resource of requiredResourceType,
 *   and any explicit resourceIds must exist in operationalResources with matching type;
 * - Reuses existing BOM component types (optional knownComponentTypeIds validation);
 * - Impossible dependencies: unknown dependency IDs, self-dependencies, cycles,
 *   ASSEMBLY depending on COOKING, or COOKING without any upstream ASSEMBLY dependency.
 */
export function collectPreparationDefinitionViolations(
  definitions = [],
  operationalResources = [],
  knownComponentTypeIds = null,
) {
  const violations = [];
  if (definitions.length === 0) return violations;

  const resourcesById = new Map();
  const availableResourceTypes = new Set();
  for (const res of operationalResources) {
    if (typeof res?.id === 'string' && res.id.trim().length > 0) {
      resourcesById.set(res.id, res);
    }
    if (res?.type) {
      availableResourceTypes.add(res.type);
    }
  }

  const definitionsById = new Map();
  const indexById = new Map();

  definitions.forEach((def, index) => {
    const path = `/preparationDefinitions/${index}`;

    if (typeof def.id !== 'string' || def.id.trim().length === 0) {
      violations.push(`${path}/id must be a non-blank string`);
    } else if (definitionsById.has(def.id)) {
      violations.push(`${path}/id duplicate preparation definition id '${def.id}'`);
    } else {
      definitionsById.set(def.id, def);
      indexById.set(def.id, index);
    }

    if (typeof def.name !== 'string' || def.name.trim().length === 0) {
      violations.push(`${path}/name must be a non-blank string`);
    }

    if (
      def.stage === PreparationStage.ASSEMBLY &&
      def.requiredResourceType !== OperationalResourceType.ASSEMBLY_EMPLOYEE
    ) {
      violations.push(`${path}/requiredResourceType must be ASSEMBLY_EMPLOYEE for stage ASSEMBLY`);
    }

    if (
      def.stage === PreparationStage.COOKING &&
      def.requiredResourceType !== OperationalResourceType.OVEN
    ) {
      violations.push(`${path}/requiredResourceType must be OVEN for stage COOKING`);
    }

    if (!availableResourceTypes.has(def.requiredResourceType)) {
      violations.push(
        `${path}/requiredResourceType missing operational resource of type '${def.requiredResourceType}' in kitchen configuration`,
      );
    }

    if (Array.isArray(def.resourceIds)) {
      def.resourceIds.forEach((resId, resIdx) => {
        const resource = resourcesById.get(resId);
        if (!resource) {
          violations.push(
            `${path}/resourceIds/${resIdx} references missing operational resource '${resId}'`,
          );
        } else if (resource.type !== def.requiredResourceType) {
          violations.push(
            `${path}/resourceIds/${resIdx} resource '${resId}' has type '${resource.type}', expected '${def.requiredResourceType}'`,
          );
        }
      });
    }

    if (knownComponentTypeIds && Array.isArray(def.componentTypeIds)) {
      def.componentTypeIds.forEach((typeId, typeIdx) => {
        if (!knownComponentTypeIds.has(String(typeId))) {
          violations.push(
            `${path}/componentTypeIds/${typeIdx} references unknown or inactive pizza component type '${typeId}'`,
          );
        }
      });
    }
  });

  // Precedence validation: unknown targets, self-dependencies, and stage ordering (A5)
  definitions.forEach((def, index) => {
    const path = `/preparationDefinitions/${index}`;
    const deps = Array.isArray(def.dependsOn) ? def.dependsOn : [];

    deps.forEach((depId, depIdx) => {
      if (depId === def.id) {
        violations.push(
          `${path}/dependsOn/${depIdx} preparation step '${def.id}' cannot depend on itself`,
        );
      } else if (!definitionsById.has(depId)) {
        violations.push(
          `${path}/dependsOn/${depIdx} references unknown preparation definition '${depId}'`,
        );
      } else {
        const target = definitionsById.get(depId);
        if (def.stage === PreparationStage.ASSEMBLY && target.stage === PreparationStage.COOKING) {
          violations.push(
            `${path}/dependsOn/${depIdx} ASSEMBLY activity '${def.id}' cannot depend on COOKING activity '${depId}'`,
          );
        }
      }
    });
  });

  // Precedence cycle detection (3-color DFS: 0 = unvisited, 1 = visiting, 2 = visited)
  const state = new Map();
  const reportedCycles = new Set();

  function visit(nodeId, stack) {
    state.set(nodeId, 1);
    const node = definitionsById.get(nodeId);
    const deps = Array.isArray(node?.dependsOn) ? node.dependsOn : [];

    for (const depId of deps) {
      if (depId === nodeId || !definitionsById.has(depId)) continue;
      const depState = state.get(depId) ?? 0;
      if (depState === 1) {
        const cycleStart = stack.indexOf(depId);
        const cyclePath = [...stack.slice(cycleStart), depId].join(' -> ');
        const idx = indexById.get(nodeId);
        const key = `${idx}:${cyclePath}`;
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          violations.push(
            `/preparationDefinitions/${idx}/dependsOn impossible dependency cycle detected (${cyclePath})`,
          );
        }
      } else if (depState === 0) {
        visit(depId, [...stack, depId]);
      }
    }

    state.set(nodeId, 2);
  }

  for (const id of definitionsById.keys()) {
    if ((state.get(id) ?? 0) === 0) {
      visit(id, [id]);
    }
  }

  // Every COOKING activity must depend (directly or transitively) on at least one ASSEMBLY activity (A5)
  definitions.forEach((def, index) => {
    if (def.stage !== PreparationStage.COOKING) return;
    const visited = new Set();
    const queue = Array.isArray(def.dependsOn) ? [...def.dependsOn] : [];
    let hasAssemblyPredecessor = false;

    while (queue.length > 0) {
      const currentId = queue.shift();
      if (visited.has(currentId)) continue;
      visited.add(currentId);
      const node = definitionsById.get(currentId);
      if (!node) continue;
      if (node.stage === PreparationStage.ASSEMBLY) {
        hasAssemblyPredecessor = true;
        break;
      }
      if (Array.isArray(node.dependsOn)) {
        queue.push(...node.dependsOn);
      }
    }

    if (!hasAssemblyPredecessor) {
      violations.push(
        `/preparationDefinitions/${index}/dependsOn COOKING activity '${def.id}' must depend (directly or transitively) on an ASSEMBLY activity`,
      );
    }
  });

  return violations;
}

/**
 * Domain rules for versioned preparation & duration inputs by pizza size (BCK13.3 & B6):
 * - Strictly increasing version numbers (1, 2, 3...) without duplicates;
 * - Valid and strictly increasing ISO timestamps in effectiveFrom;
 * - Unique pizzaSizeId per version;
 * - Validates referenced pizzaSizeIds against active catalog when provided.
 */
export function collectPreparationRuleVersionViolations(versions = [], knownPizzaSizeIds = null) {
  const violations = [];
  if (versions.length === 0) return violations;

  const seenVersions = new Set();
  let previousVersion = 0;
  let previousEffectiveMs = -Infinity;

  versions.forEach((entry, vIdx) => {
    const vPath = `/preparationRuleVersions/${vIdx}`;

    if (seenVersions.has(entry.version)) {
      violations.push(`${vPath}/version duplicate rule version '${entry.version}'`);
    } else if (entry.version <= previousVersion) {
      violations.push(
        `${vPath}/version must be strictly greater than previous version (${previousVersion})`,
      );
    }
    seenVersions.add(entry.version);
    previousVersion = Math.max(previousVersion, entry.version);

    const effectiveMs = Date.parse(entry.effectiveFrom);
    if (Number.isNaN(effectiveMs)) {
      violations.push(`${vPath}/effectiveFrom must be a valid ISO date-time string`);
    } else {
      if (effectiveMs <= previousEffectiveMs) {
        violations.push(
          `${vPath}/effectiveFrom must be strictly after the previous rule version effectiveFrom`,
        );
      }
      previousEffectiveMs = effectiveMs;
    }

    const seenSizes = new Set();
    (entry.sizeRules ?? []).forEach((rule, sIdx) => {
      const sPath = `${vPath}/sizeRules/${sIdx}`;

      if (seenSizes.has(rule.pizzaSizeId)) {
        violations.push(`${sPath}/pizzaSizeId duplicate pizzaSizeId '${rule.pizzaSizeId}'`);
      }
      seenSizes.add(rule.pizzaSizeId);

      if (knownPizzaSizeIds && !knownPizzaSizeIds.has(String(rule.pizzaSizeId))) {
        violations.push(`${sPath}/pizzaSizeId references unknown pizza size '${rule.pizzaSizeId}'`);
      }
    });
  });

  return violations;
}

/**
 * Ensures previously persisted historical versions in `preparationRuleVersions` are never
 * mutated or deleted when updating a kitchen configuration (BCK13.3 & B7).
 */
export function assertHistoricalRuleVersionsPreserved(
  existingVersions = [],
  incomingVersions = [],
) {
  if (existingVersions.length === 0) return;

  const incomingByVersion = new Map((incomingVersions ?? []).map((v) => [v.version, v]));

  for (const prev of existingVersions) {
    const current = incomingByVersion.get(prev.version);
    if (!current) {
      throw new DomainError(
        `Invalid Kitchen Configuration Content: historical preparation rule version ${prev.version} cannot be deleted`,
      );
    }
    if (!isDeepStrictEqual(prev, current)) {
      throw new DomainError(
        `Invalid Kitchen Configuration Content: historical preparation rule version ${prev.version} is immutable and cannot be modified`,
      );
    }
  }
}

/**
 * Validates a single availability override entry against operationalResources (BCK13.4, A9, B5, N6).
 */
export function collectSingleAvailabilityOverrideViolations(
  entry,
  operationalResources = [],
  path = '/resourceAvailabilityOverrides/0',
  seenIds = new Set(),
) {
  const violations = [];
  const resourcesById = new Map(
    operationalResources
      .filter((r) => typeof r?.id === 'string' && r.id.trim().length > 0)
      .map((r) => [r.id, r]),
  );

  if (typeof entry.id !== 'string' || entry.id.trim().length === 0) {
    violations.push(`${path}/id must be a non-blank string`);
  } else if (seenIds.has(entry.id)) {
    violations.push(`${path}/id duplicate availability override id '${entry.id}'`);
  }

  const resource = resourcesById.get(entry.resourceId);
  if (!resource) {
    violations.push(
      `${path}/resourceId references unknown operational resource '${entry.resourceId}'`,
    );
  } else if (entry.effectiveCapacity !== undefined && entry.effectiveCapacity !== null) {
    if (!Number.isInteger(entry.effectiveCapacity) || entry.effectiveCapacity < 0) {
      violations.push(`${path}/effectiveCapacity must be a non-negative integer`);
    } else if (entry.effectiveCapacity > resource.capacity) {
      violations.push(
        `${path}/effectiveCapacity (${entry.effectiveCapacity}) cannot exceed resource capacity (${resource.capacity})`,
      );
    }
  }

  if (entry.effectiveCapacity !== undefined && entry.effectiveCapacity !== null) {
    if (entry.available === true && entry.effectiveCapacity === 0) {
      violations.push(`${path}/effectiveCapacity cannot be 0 when available is true`);
    }
    if (entry.available === false && entry.effectiveCapacity > 0) {
      violations.push(`${path}/effectiveCapacity must be 0 when available is false`);
    }
  }

  if (typeof entry.reason !== 'string' || entry.reason.trim().length === 0) {
    violations.push(`${path}/reason is required and cannot be blank`);
  }

  const hasEffectiveAt = entry.effectiveAt !== undefined && entry.effectiveAt !== null;
  const hasStartAt = entry.startAt !== undefined && entry.startAt !== null;
  const hasEndAt = entry.endAt !== undefined && entry.endAt !== null;

  if (!hasEffectiveAt && !hasStartAt && !hasEndAt) {
    violations.push(
      `${path} must specify either effectiveAt or a blocking interval (startAt and endAt)`,
    );
  }

  if (hasEffectiveAt && Number.isNaN(Date.parse(entry.effectiveAt))) {
    violations.push(`${path}/effectiveAt must be a valid ISO date-time string`);
  }

  if (hasStartAt !== hasEndAt) {
    violations.push(`${path} blocking interval requires both startAt and endAt`);
  } else if (hasStartAt && hasEndAt) {
    const startMs = Date.parse(entry.startAt);
    const endMs = Date.parse(entry.endAt);
    if (Number.isNaN(startMs)) {
      violations.push(`${path}/startAt must be a valid ISO date-time string`);
    }
    if (Number.isNaN(endMs)) {
      violations.push(`${path}/endAt must be a valid ISO date-time string`);
    }
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
      violations.push(`${path}/endAt must be strictly after startAt`);
    }
  }

  return violations;
}

export function collectAvailabilityOverrideViolations(overrides = [], operationalResources = []) {
  const violations = [];
  if (overrides.length === 0) return violations;

  const seenIds = new Set();
  overrides.forEach((entry, idx) => {
    const path = `/resourceAvailabilityOverrides/${idx}`;
    violations.push(
      ...collectSingleAvailabilityOverrideViolations(entry, operationalResources, path, seenIds),
    );
    if (typeof entry.id === 'string' && entry.id.trim().length > 0) {
      seenIds.add(entry.id);
    }
  });

  return violations;
}

/**
 * Ensures previously recorded availability overrides are preserved in history AND blocks
 * appending forged overrides via general configuration update (BCK13.4, B2 & B7).
 */
export function assertHistoricalAvailabilityOverridesPreserved(
  existingOverrides = [],
  incomingOverrides = [],
) {
  const existing = existingOverrides ?? [];
  const incoming = incomingOverrides ?? [];

  const existingById = new Map(existing.map((item) => [item.id, item]));
  const incomingById = new Map(incoming.map((item) => [item.id, item]));

  for (const prev of existing) {
    const current = incomingById.get(prev.id);
    if (!current) {
      throw new DomainError(
        `Invalid Kitchen Configuration Content: historical availability record '${prev.id}' cannot be deleted`,
      );
    }
    if (!isDeepStrictEqual(prev, current)) {
      throw new DomainError(
        `Invalid Kitchen Configuration Content: historical availability record '${prev.id}' is immutable and cannot be modified`,
      );
    }
  }

  for (const item of incoming) {
    if (!existingById.has(item.id)) {
      throw new DomainError(
        'Invalid Kitchen Configuration Content: new availability overrides must be recorded via POST /kitchen-configurations/:id/availability-changes',
      );
    }
  }
}

/**
 * Validates the configuration content against the JSON schema and domain rules.
 *
 * @param {object} content - The content object to validate.
 * @param {object} [context={}] - Optional cross-entity validation context.
 * @returns {object} The validated content object.
 * @throws {DomainError} If the content fails validation.
 */
export function validateKitchenConfigurationContent(content, context = {}) {
  const isValid = validateSchema(content);
  if (!isValid) {
    const violations = validateSchema.errors.map((err) =>
      `${err.instancePath || err.dataPath || 'root'} ${err.message}`.trim(),
    );
    throw contentError(violations);
  }

  const violations = [];
  const elementIds = new Set();

  for (const [index, element] of content.elements.entries()) {
    if (elementIds.has(element.id)) {
      violations.push(`/elements/${index}/id duplicate element id '${element.id}'`);
    }
    elementIds.add(element.id);

    if (element.modelReference !== undefined && !isValidAssetReference(element.modelReference)) {
      violations.push(
        `/elements/${index}/modelReference must be an absolute http(s) URL or a root-relative path`,
      );
    }

    violations.push(
      ...collectRequiredTextureViolations(element.material, `/elements/${index}/material`),
    );
  }

  violations.push(...collectRequiredTextureViolations(content.floor?.material, '/floor/material'));
  violations.push(...collectWallViolations(content.walls, content.dimensions));
  violations.push(
    ...collectElementBoundsViolations(content.elements, content.dimensions, Frame.KITCHEN),
  );
  if (content.assemblyLine) {
    violations.push(
      ...collectPlacementViolations(
        content.assemblyLine.position,
        content.dimensions,
        '/assemblyLine/position',
      ),
    );
  }

  const knownElementIds = new Set([...elementIds, ...(context.assemblyLineElementIds ?? [])]);
  violations.push(
    ...collectOperationalResourceViolations(content.operationalResources, knownElementIds),
  );

  const knownComponentTypeIds = context.validComponentTypeIds
    ? new Set(Array.from(context.validComponentTypeIds, String))
    : null;
  violations.push(
    ...collectPreparationDefinitionViolations(
      content.preparationDefinitions,
      content.operationalResources,
      knownComponentTypeIds,
    ),
  );

  const knownPizzaSizeIds = context.validPizzaSizeIds
    ? new Set(Array.from(context.validPizzaSizeIds, String))
    : null;
  violations.push(
    ...collectPreparationRuleVersionViolations(content.preparationRuleVersions, knownPizzaSizeIds),
  );

  violations.push(
    ...collectAvailabilityOverrideViolations(
      content.resourceAvailabilityOverrides,
      content.operationalResources,
    ),
  );

  if (violations.length > 0) throw contentError(violations);

  return content;
}

export function createKitchenConfigurationData(name, content, isActive = false, context = {}) {
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw new DomainError('Invalid Kitchen Configuration: Name is required and cannot be empty.');
  }

  const validContent = validateKitchenConfigurationContent(content, context);

  return {
    name: name.trim(),
    content: validContent,
    isActive: Boolean(isActive),
  };
}
