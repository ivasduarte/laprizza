import crypto from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import * as defaultKitchenRepo from '../../infrastructure/kitchen-configuration/kitchen-configuration.repository.js';
import * as defaultAssemblyLineRepo from '../../infrastructure/assembly-line-configuration/assembly-line-configuration.repository.js';
import * as defaultPizzaComponentTypeRepo from '../../infrastructure/pizza-component-type/pizza-component-type.repository.js';
import * as defaultPizzaSizeRepo from '../../infrastructure/pizza-size/pizza-size.repository.js';
import * as defaultProductsRepo from '../../infrastructure/products/products.repository.js';
import { invalidate } from '../../infrastructure/cache/cache.js';

import {
  assertHistoricalAvailabilityOverridesPreserved,
  assertHistoricalRuleVersionsPreserved,
  collectSingleAvailabilityOverrideViolations,
  createKitchenConfigurationData,
  validateKitchenConfigurationContent,
} from '../../domain/kitchen-configuration/kitchen-configuration.domain.js';

import {
  KITCHEN_LAYOUT_FIELDS,
  withLayoutVersion,
} from '../../domain/layout/layout-version.domain.js';
import { DomainError } from '../../domain/domain-error.js';
import { AppError } from '../app-error.js';

const ACTIVATION_CONFLICT_CODES = [11000, 112];
const ACTIVATION_TARGET_NOT_FOUND = 'ACTIVATION_TARGET_NOT_FOUND';
const CORRELATION_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,128}$/;

function isActivationConflict(err) {
  return (
    ACTIVATION_CONFLICT_CODES.includes(err?.code) ||
    (typeof err?.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError'))
  );
}

function toAppError(err) {
  return new AppError(err.message, 400, err.details);
}

function sanitizeCorrelationId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return CORRELATION_ID_PATTERN.test(trimmed) ? trimmed : null;
}

/**
 * Id of a reference that may come as a raw ObjectId/string or as a populated document
 * (products.listProducts populates pizzaComponentTypeId). String(doc) is not the id.
 */
function refId(ref) {
  if (ref === null || ref === undefined) return null;
  return String(ref._id ?? ref);
}

/**
 * Validates that every pizzaSizeId referenced in preparationRuleVersions has at least one active
 * BASE_DOUGH product configured with a positive stockUnitsConsumed (AI07 p.20 / P2).
 * Rejects missing BASE_DOUGH types or missing active dough products whenever sizeRules are present.
 */
async function validateDoughConfiguredForSizes(
  versions,
  pizzaComponentTypeRepo = defaultPizzaComponentTypeRepo,
  productsRepo = defaultProductsRepo,
) {
  if (!Array.isArray(versions) || versions.length === 0) return;

  const hasAnySizeRule = versions.some(
    (v) => Array.isArray(v?.sizeRules) && v.sizeRules.length > 0,
  );
  if (!hasAnySizeRule) return;

  const componentTypes =
    typeof pizzaComponentTypeRepo?.listPizzaComponentTypes === 'function'
      ? await pizzaComponentTypeRepo.listPizzaComponentTypes()
      : [];
  const doughTypeIds = new Set(
    componentTypes.filter((t) => t.systemKey === 'BASE_DOUGH').map((t) => String(t._id ?? t.id)),
  );

  let doughProducts = [];
  if (doughTypeIds.size > 0) {
    const listProductsFn =
      typeof productsRepo?.listProducts === 'function'
        ? () => productsRepo.listProducts({ isActive: true })
        : typeof productsRepo?.find === 'function'
          ? () =>
              productsRepo
                .find({
                  isActive: { $ne: false },
                  pizzaComponentTypeId: { $in: [...doughTypeIds] },
                })
                .lean()
          : null;

    if (listProductsFn) {
      const products = await listProductsFn();
      doughProducts = products.filter(
        (p) =>
          p?.isActive !== false &&
          p?.pizzaComponentTypeId &&
          doughTypeIds.has(String(p.pizzaComponentTypeId._id ?? p.pizzaComponentTypeId)),
      );
    }
  }

  const violations = [];
  versions.forEach((v, vIdx) => {
    (v.sizeRules ?? []).forEach((rule, sIdx) => {
      const sizeKey = String(rule.pizzaSizeId);
      const hasValidDough = doughProducts.some((p) =>
        (p.sizeConfigurations ?? []).some(
          (c) =>
            refId(c.pizzaSizeId) === sizeKey &&
            Number.isInteger(c.stockUnitsConsumed) &&
            c.stockUnitsConsumed >= 1,
        ),
      );
      if (!hasValidDough) {
        violations.push(
          `/preparationRuleVersions/${vIdx}/sizeRules/${sIdx}/pizzaSizeId has no active BASE_DOUGH configuration for size '${sizeKey}'`,
        );
      }
    });
  });

  if (violations.length > 0) {
    const err = new DomainError(`Invalid Kitchen Configuration Content: ${violations.join(', ')}`);
    err.details = violations;
    throw err;
  }
}

/**
 * Maintains immutable versioning (`resourceConfigVersion` & `resourceConfigHistory`)
 * whenever operationalResources or preparationDefinitions change (A3).
 */
function applyResourceConfigVersioning(nextContent, previousContent = null, now = new Date()) {
  const resources = nextContent.operationalResources ?? [];
  const definitions = nextContent.preparationDefinitions ?? [];

  if (!previousContent) {
    const version = 1;
    return {
      ...nextContent,
      resourceConfigVersion: version,
      resourceConfigHistory: [
        {
          version,
          recordedAt: now.toISOString(),
          operationalResources: structuredClone(resources),
          preparationDefinitions: structuredClone(definitions),
        },
      ],
    };
  }

  const prevVersion = previousContent.resourceConfigVersion ?? 1;
  const prevHistory = Array.isArray(previousContent.resourceConfigHistory)
    ? previousContent.resourceConfigHistory
    : [
        {
          version: prevVersion,
          recordedAt: now.toISOString(),
          operationalResources: structuredClone(previousContent.operationalResources ?? []),
          preparationDefinitions: structuredClone(previousContent.preparationDefinitions ?? []),
        },
      ];

  const changed =
    !isDeepStrictEqual(previousContent.operationalResources ?? [], resources) ||
    !isDeepStrictEqual(previousContent.preparationDefinitions ?? [], definitions);

  if (!changed) {
    return {
      ...nextContent,
      resourceConfigVersion: prevVersion,
      resourceConfigHistory: prevHistory,
    };
  }

  const nextVersion = prevVersion + 1;
  return {
    ...nextContent,
    resourceConfigVersion: nextVersion,
    resourceConfigHistory: [
      ...prevHistory,
      {
        version: nextVersion,
        recordedAt: now.toISOString(),
        operationalResources: structuredClone(resources),
        preparationDefinitions: structuredClone(definitions),
      },
    ],
  };
}

async function resolveValidationContext(
  content,
  assemblyLineRepo = defaultAssemblyLineRepo,
  pizzaComponentTypeRepo = defaultPizzaComponentTypeRepo,
  pizzaSizeRepo = defaultPizzaSizeRepo,
) {
  const context = {};

  const configurationId = content?.assemblyLine?.configurationId;
  if (configurationId && typeof assemblyLineRepo?.findById === 'function') {
    const lineConfig = await assemblyLineRepo.findById(configurationId);
    const elements = lineConfig?.content?.elements ?? [];
    context.assemblyLineElementIds = elements.map((el) => el.id);
  }

  const hasComponentTypeRefs =
    Array.isArray(content?.preparationDefinitions) &&
    content.preparationDefinitions.some(
      (def) => Array.isArray(def?.componentTypeIds) && def.componentTypeIds.length > 0,
    );

  if (
    hasComponentTypeRefs &&
    typeof pizzaComponentTypeRepo?.listPizzaComponentTypes === 'function'
  ) {
    const activeTypes = await pizzaComponentTypeRepo.listPizzaComponentTypes();
    context.validComponentTypeIds = activeTypes.map((t) => String(t._id ?? t.id));
  }

  const versions = Array.isArray(content?.preparationRuleVersions)
    ? content.preparationRuleVersions
    : [];
  const hasPizzaSizeRefs = versions.some((v) => (v.sizeRules ?? []).length > 0);
  if (hasPizzaSizeRefs && typeof pizzaSizeRepo?.listPizzaSizes === 'function') {
    const activeSizes = await pizzaSizeRepo.listPizzaSizes();
    context.validPizzaSizeIds = activeSizes.map((s) => String(s._id ?? s.id));
  }

  return context;
}

export function toKitchenConfigurationDto(config) {
  return {
    id: config._id || config.id,
    name: config.name,
    content: config.content,
    isActive: config.isActive ?? false,
  };
}

export async function listConfigurations(kitchenRepo = defaultKitchenRepo) {
  const configs = await kitchenRepo.list();
  return configs.map(toKitchenConfigurationDto);
}

export async function getConfigurationById(id, kitchenRepo = defaultKitchenRepo) {
  const config = await kitchenRepo.findById(id);
  if (!config) throw new AppError('Kitchen configuration not found.', 404);
  return toKitchenConfigurationDto(config);
}

export async function createConfiguration(
  data,
  kitchenRepo = defaultKitchenRepo,
  assemblyLineRepo = defaultAssemblyLineRepo,
  pizzaComponentTypeRepo = defaultPizzaComponentTypeRepo,
  pizzaSizeRepo = defaultPizzaSizeRepo,
  productsRepo = defaultProductsRepo,
  invalidateCache = invalidate,
) {
  try {
    if (
      Array.isArray(data?.content?.resourceAvailabilityOverrides) &&
      data.content.resourceAvailabilityOverrides.length > 0
    ) {
      throw new DomainError(
        'Invalid Kitchen Configuration Content: availability overrides cannot be supplied on creation; use POST /kitchen-configurations/:id/availability-changes',
      );
    }

    const preparedContent = withLayoutVersion(
      applyResourceConfigVersioning(data?.content ?? {}),
      null,
      KITCHEN_LAYOUT_FIELDS,
    );

    const context = await resolveValidationContext(
      preparedContent,
      assemblyLineRepo,
      pizzaComponentTypeRepo,
      pizzaSizeRepo,
    );
    const validData = createKitchenConfigurationData(data.name, preparedContent, false, context);
    await validateDoughConfiguredForSizes(
      validData.content.preparationRuleVersions,
      pizzaComponentTypeRepo,
      productsRepo,
    );

    const newConfig = await kitchenRepo.create(validData);
    await invalidateCache('ai-data');
    return toKitchenConfigurationDto(newConfig);
  } catch (err) {
    if (err instanceof DomainError) throw toAppError(err);
    throw err;
  }
}

export async function updateConfiguration(
  id,
  updateData,
  kitchenRepo = defaultKitchenRepo,
  assemblyLineRepo = defaultAssemblyLineRepo,
  pizzaComponentTypeRepo = defaultPizzaComponentTypeRepo,
  pizzaSizeRepo = defaultPizzaSizeRepo,
  productsRepo = defaultProductsRepo,
  invalidateCache = invalidate,
) {
  const config = await kitchenRepo.findById(id);
  if (!config) throw new AppError('Kitchen configuration not found.', 404);

  const dataToSave = {};

  try {
    if (updateData.name !== undefined) {
      if (typeof updateData.name !== 'string' || updateData.name.trim().length === 0) {
        throw new DomainError('Name is required and cannot be empty.');
      }
      dataToSave.name = updateData.name.trim();
    }

    if (updateData.content !== undefined) {
      assertHistoricalAvailabilityOverridesPreserved(
        config.content?.resourceAvailabilityOverrides,
        updateData.content?.resourceAvailabilityOverrides,
      );

      assertHistoricalRuleVersionsPreserved(
        config.content?.preparationRuleVersions,
        updateData.content?.preparationRuleVersions,
      );

      const versionedContent = withLayoutVersion(
        applyResourceConfigVersioning(updateData.content, config.content),
        config.content,
        KITCHEN_LAYOUT_FIELDS,
      );

      const context = await resolveValidationContext(
        versionedContent,
        assemblyLineRepo,
        pizzaComponentTypeRepo,
        pizzaSizeRepo,
      );
      dataToSave.content = validateKitchenConfigurationContent(versionedContent, context);

      const existingByVersion = new Map(
        (config.content?.preparationRuleVersions ?? []).map((v) => [v.version, v]),
      );
      const newVersions = (dataToSave.content.preparationRuleVersions ?? []).filter(
        (v) => !existingByVersion.has(v.version),
      );
      await validateDoughConfiguredForSizes(newVersions, pizzaComponentTypeRepo, productsRepo);
    }
  } catch (err) {
    if (err instanceof DomainError) throw toAppError(err);
    throw err;
  }

  const updatedConfig = await kitchenRepo.update(id, dataToSave, config.__v);
  if (!updatedConfig) {
    throw new AppError(
      'Concurrent kitchen configuration update conflict; please retry.',
      409,
      null,
      'KITCHEN_CONFIGURATION_UPDATE_CONFLICT',
    );
  }
  await invalidateCache('ai-data');
  return toKitchenConfigurationDto(updatedConfig);
}

/**
 * Records an authorized resource availability change or blocking interval (BCK13.4):
 * - Validates ONLY the new override entry (B5: never blocked by unrelated catalogue changes);
 * - Server-assigns id, recordedBy, recordedAt, and sanitized correlationId (B2, B8, B11);
 * - Uses atomic optimistic-concurrency push to prevent lost updates under concurrent writes (B1);
 * - Invalidates AI snapshot cache (B3).
 */
export async function recordResourceAvailabilityChange(
  id,
  changeInput,
  actorId = null,
  kitchenRepo = defaultKitchenRepo,
  correlationId = null,
  invalidateCache = invalidate,
) {
  const config = await kitchenRepo.findById(id);
  if (!config) throw new AppError('Kitchen configuration not found.', 404);

  const existingOverrides = Array.isArray(config.content?.resourceAvailabilityOverrides)
    ? config.content.resourceAvailabilityOverrides
    : [];
  const seenIds = new Set(existingOverrides.map((o) => o.id));
  const safeCorrelationId = sanitizeCorrelationId(correlationId);

  const newEntry = {
    id: `avail-${crypto.randomUUID()}`,
    resourceId: changeInput.resourceId,
    available: Boolean(changeInput.available),
    ...(changeInput.effectiveCapacity !== undefined && changeInput.effectiveCapacity !== null
      ? { effectiveCapacity: changeInput.effectiveCapacity }
      : changeInput.available === false
        ? { effectiveCapacity: 0 }
        : {}),
    reason: changeInput.reason,
    ...(changeInput.effectiveAt !== undefined ? { effectiveAt: changeInput.effectiveAt } : {}),
    ...(changeInput.startAt !== undefined ? { startAt: changeInput.startAt } : {}),
    ...(changeInput.endAt !== undefined ? { endAt: changeInput.endAt } : {}),
    recordedBy: actorId ?? null,
    recordedAt: new Date().toISOString(),
    ...(safeCorrelationId ? { correlationId: safeCorrelationId } : {}),
  };

  const violations = collectSingleAvailabilityOverrideViolations(
    newEntry,
    config.content?.operationalResources ?? [],
    `/resourceAvailabilityOverrides/${existingOverrides.length}`,
    seenIds,
  );
  if (violations.length > 0) {
    throw new AppError(
      `Invalid Kitchen Configuration Content: ${violations.join(', ')}`,
      400,
      violations,
    );
  }

  let updatedConfig;
  if (typeof kitchenRepo.appendAvailabilityOverrideAtomic === 'function') {
    updatedConfig = await kitchenRepo.appendAvailabilityOverrideAtomic(id, config.__v, newEntry);
    if (!updatedConfig) {
      throw new AppError(
        'Concurrent availability update conflict; please retry.',
        409,
        null,
        'AVAILABILITY_UPDATE_CONFLICT',
      );
    }
  } else {
    const nextContent = {
      ...config.content,
      resourceAvailabilityOverrides: [...existingOverrides, newEntry],
    };
    updatedConfig = await kitchenRepo.update(id, { content: nextContent }, config.__v);
    if (!updatedConfig) {
      throw new AppError(
        'Concurrent availability update conflict; please retry.',
        409,
        null,
        'AVAILABILITY_UPDATE_CONFLICT',
      );
    }
  }

  await invalidateCache('ai-data');
  return toKitchenConfigurationDto(updatedConfig);
}

export async function removeConfiguration(
  id,
  kitchenRepo = defaultKitchenRepo,
  invalidateCache = invalidate,
) {
  const config = await kitchenRepo.findById(id);
  if (!config) throw new AppError('Kitchen configuration not found.', 404);

  if (config.isActive) {
    throw new AppError('Cannot delete the active kitchen configuration.', 409);
  }

  await kitchenRepo.remove(id);
  await invalidateCache('ai-data');
}

/**
 * Always async and uses the same repository defaults as create/update (B4 & B10).
 */
export async function validateConfigurationContent(
  content,
  assemblyLineRepo = defaultAssemblyLineRepo,
  pizzaComponentTypeRepo = defaultPizzaComponentTypeRepo,
  pizzaSizeRepo = defaultPizzaSizeRepo,
  productsRepo = defaultProductsRepo,
) {
  try {
    const context = await resolveValidationContext(
      content,
      assemblyLineRepo,
      pizzaComponentTypeRepo,
      pizzaSizeRepo,
    );
    validateKitchenConfigurationContent(content, context);
    await validateDoughConfiguredForSizes(
      content?.preparationRuleVersions,
      pizzaComponentTypeRepo,
      productsRepo,
    );
    return { valid: true };
  } catch (err) {
    if (err instanceof DomainError) throw toAppError(err);
    throw err;
  }
}

export async function activateConfiguration(
  id,
  kitchenRepo = defaultKitchenRepo,
  invalidateCache = invalidate,
) {
  const config = await kitchenRepo.findById(id);
  if (!config) throw new AppError('Kitchen configuration not found.', 404);

  if (config.isActive) {
    return toKitchenConfigurationDto(config);
  }

  try {
    const activated = await kitchenRepo.activateAtomic(id);
    if (!activated) throw new AppError('Failed to activate configuration.', 500);
    await invalidateCache('ai-data');
    return toKitchenConfigurationDto(activated);
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.code === ACTIVATION_TARGET_NOT_FOUND) {
      throw new AppError('Kitchen configuration not found.', 404);
    }
    if (isActivationConflict(err)) {
      throw new AppError('Another activation is in progress.', 409);
    }
    throw new AppError('Activation failed.', 500);
  }
}

export async function getActiveConfiguration(kitchenRepo = defaultKitchenRepo) {
  const activeConfig = await kitchenRepo.getActive();
  if (!activeConfig) {
    throw new AppError('No active kitchen configuration found.', 404);
  }
  return toKitchenConfigurationDto(activeConfig);
}
