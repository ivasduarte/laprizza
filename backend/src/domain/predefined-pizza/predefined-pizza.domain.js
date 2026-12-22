import { DomainError } from '../domain-error.js';

const DEFAULT_PREFIX = 'Invalid Predefined Pizza';

function validateIdList(ids, label, prefix = DEFAULT_PREFIX) {
  if (ids === undefined || ids === null) {
    throw new DomainError(`${prefix}: ${label} list is required.`);
  }
  if (!Array.isArray(ids)) {
    throw new DomainError(`${prefix}: ${label} list must be an array.`);
  }
  if (ids.length === 0) {
    throw new DomainError(`${prefix}: at least one ${label} is required.`);
  }

  const normalized = ids.map(String);
  if (new Set(normalized).size !== normalized.length) {
    throw new DomainError(`${prefix}: the same ${label} cannot occur more than once.`);
  }
  return normalized;
}

export function validateSizeIds(sizeIds) {
  return validateIdList(sizeIds, 'Pizza Size');
}

/** @param {string} [prefix] - Message prefix; BCK12 reuses these rules for order items. */
export function validateComponentIds(componentIds, prefix = DEFAULT_PREFIX) {
  return validateIdList(componentIds, 'Pizza Component', prefix);
}

export function validatePizzaProduct(product) {
  if (!product) {
    throw new DomainError('Invalid Predefined Pizza: Product not found.');
  }
  if (!product.isActive) {
    throw new DomainError('Invalid Predefined Pizza: Product must be active.');
  }
  if (!product.sellable) {
    throw new DomainError('Invalid Predefined Pizza: Product must be sellable.');
  }
  if (product.componentTypeId) {
    throw new DomainError(
      'Invalid Predefined Pizza: a Pizza Component cannot represent a Predefined Pizza.',
    );
  }
  return product;
}

export function validateSizes(sizeIds, sizes) {
  const byId = new Map(sizes.map((s) => [String(s.id), s]));

  const missing = sizeIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new DomainError(`Invalid Predefined Pizza: Pizza Size not found: ${missing.join(', ')}.`);
  }

  const inactive = sizeIds.map((id) => byId.get(id)).filter((s) => !s.isActive);
  if (inactive.length > 0) {
    throw new DomainError(
      `Invalid Predefined Pizza: Pizza Size must be active: ${inactive.map((s) => s.name).join(', ')}.`,
    );
  }
  return sizeIds;
}

export function validateComponents(
  componentIds,
  components,
  componentTypes,
  prefix = DEFAULT_PREFIX,
) {
  const byId = new Map(components.map((c) => [String(c.id), c]));

  const missing = componentIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new DomainError(`${prefix}: Pizza Component not found: ${missing.join(', ')}.`);
  }

  const selected = componentIds.map((id) => byId.get(id));

  const inactive = selected.filter((c) => !c.isActive);
  if (inactive.length > 0) {
    throw new DomainError(
      `${prefix}: only active products may be Pizza Components: ${inactive.map((c) => c.name).join(', ')}.`,
    );
  }

  const noType = selected.filter((c) => !c.componentTypeId);
  if (noType.length > 0) {
    throw new DomainError(
      `${prefix}: product is not designated as a Pizza Component: ${noType.map((c) => c.name).join(', ')}.`,
    );
  }

  const typeById = new Map(componentTypes.map((t) => [String(t.id), t]));
  const countByType = new Map();
  for (const component of selected) {
    if (!typeById.has(component.componentTypeId)) {
      throw new DomainError(`${prefix}: unknown Pizza Component Type for ${component.name}.`);
    }
    countByType.set(
      component.componentTypeId,
      (countByType.get(component.componentTypeId) || 0) + 1,
    );
  }

  for (const type of componentTypes) {
    const count = countByType.get(String(type.id)) || 0;
    const min = type.minQuantity ?? 0;
    const max = type.maxQuantity ?? null;

    if (count < min) {
      throw new DomainError(
        `${prefix}: Pizza Component Type "${type.name}" requires at least ${min} component(s), found ${count}.`,
      );
    }
    if (max !== null && count > max) {
      throw new DomainError(
        `${prefix}: Pizza Component Type "${type.name}" allows at most ${max} component(s), found ${count}.`,
      );
    }
  }
  return componentIds;
}

export function validateSizeAvailability(components, sizes) {
  const missing = [];
  for (const size of sizes) {
    for (const component of components) {
      if (!component.configuredSizeIds.includes(String(size.id))) {
        missing.push(`${component.name} / ${size.name}`);
      }
    }
  }
  if (missing.length > 0) {
    throw new DomainError(
      `Invalid Predefined Pizza: missing Component Size Configuration for: ${missing.join('; ')}.`,
    );
  }
}

export function validatePredefinedPizza({
  sizeIds,
  componentIds,
  sizes,
  components,
  componentTypes,
}) {
  validateSizes(sizeIds, sizes);
  validateComponents(componentIds, components, componentTypes);

  const sizeById = new Map(sizes.map((s) => [String(s.id), s]));
  const componentById = new Map(components.map((c) => [String(c.id), c]));
  validateSizeAvailability(
    componentIds.map((id) => componentById.get(id)),
    sizeIds.map((id) => sizeById.get(id)),
  );
}

/**
 * ADR-0062: optional menu price of the pizza for each of its sizes. A size without an entry is
 * priced as the sum of its component prices (ADR-0060).
 *
 * @param {{pizzaSizeId: string, price: number}[]|undefined|null} sizePrices
 * @param {string[]} sizeIds - the sizes the pizza is offered in (already validated).
 * @returns {{pizzaSizeId: string, price: number}[]}
 */
export function validateSizePrices(sizePrices, sizeIds) {
  if (sizePrices === undefined || sizePrices === null) return [];
  if (!Array.isArray(sizePrices)) {
    throw new DomainError(`${DEFAULT_PREFIX}: size prices must be an array.`);
  }
  const offered = new Set(sizeIds.map(String));
  const seen = new Set();
  return sizePrices.map((entry) => {
    const sizeId = String(entry?.pizzaSizeId ?? '');
    if (!offered.has(sizeId)) {
      throw new DomainError(
        `${DEFAULT_PREFIX}: a size price must refer to one of the pizza's sizes (${sizeId || 'missing'}).`,
      );
    }
    if (seen.has(sizeId)) {
      throw new DomainError(`${DEFAULT_PREFIX}: the same size cannot have more than one price.`);
    }
    seen.add(sizeId);
    const { price } = entry;
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      throw new DomainError(`${DEFAULT_PREFIX}: a size price must be a number >= 0.`);
    }
    if (Math.abs(Math.round(price * 100) - price * 100) > 1e-9) {
      throw new DomainError(`${DEFAULT_PREFIX}: a size price has at most 2 decimal places.`);
    }
    return { pizzaSizeId: sizeId, price };
  });
}

/** The size price of a pizza (ADR-0062), or null when the size has none. */
export function sizePriceOf(sizePrices, sizeId) {
  const entry = (sizePrices ?? []).find((p) => String(p.pizzaSizeId) === String(sizeId));
  return entry && typeof entry.price === 'number' ? entry.price : null;
}

export function createPredefinedPizzaData(productId, sizeIds, componentIds, sizePrices = []) {
  return {
    productId: String(productId),
    sizeIds,
    sizePrices,
    defaultConfiguration: { componentIds },
  };
}
