import { createHash } from 'node:crypto';
import { cached } from '../../infrastructure/cache/cache.js';
import { AppError } from '../app-error.js';

const cmp =
  (...keys) =>
  (a, b) => {
    for (const k of keys) {
      const c = String(a[k]).localeCompare(String(b[k]));
      if (c !== 0) return c;
    }
    return 0;
  };

const isUnits = (n) => Number.isInteger(n) && n >= 0;

const toDay = (value) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);

export function toSnapshotForecast(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id ?? doc.id),
    name: doc.name,
    version: doc.version,
    startDate: toDay(doc.startDate),
    endDate: toDay(doc.endDate),
    entries: (doc.entries ?? [])
      .map((e) => ({
        date: toDay(e.date),
        productId: String(e.productId),
        ...(e.sizeId ? { sizeId: String(e.sizeId) } : {}),
        quantity: e.quantity,
      }))
      .sort(cmp('date', 'productId', 'sizeId')),
  };
}

export function toSnapshotSupplierScenario(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id ?? doc.id),
    name: doc.name,
    version: doc.version,
    simulated: doc.simulated !== false,
    suppliers: (doc.suppliers ?? []).map((s) => ({ id: s.id, name: s.name })).sort(cmp('id')),
    products: (doc.products ?? [])
      .map((p) => ({
        productId: String(p.productId),
        offers: (p.offers ?? [])
          .map((o) => ({
            supplierId: o.supplierId,
            priceEur: o.priceEur,
            stockUnits: o.stockUnits,
            leadTimeDays: o.leadTimeDays,
            ...(o.supplyLimit === undefined || o.supplyLimit === null
              ? {}
              : { supplyLimit: o.supplyLimit }),
          }))
          .sort(cmp('supplierId')),
      }))
      .sort(cmp('productId')),
  };
}

/**
 * Maps kitchen operational resources, preparation definitions, versioned AI07 size rules,
 * and availability overrides/blocking intervals for AI duration calculation & replanning (BCK13.5).
 * Durations are omitted from preparationDefinitions so Prolog always computes them from rules (A6).
 */
export function toSnapshotKitchenConfiguration(
  doc,
  { ruleVersion = null, resourceConfigVersion = null } = {},
) {
  if (!doc) return null;
  const content = doc.content ?? {};
  const currentResourceVersion = content.resourceConfigVersion ?? 1;
  const history = Array.isArray(content.resourceConfigHistory) ? content.resourceConfigHistory : [];

  let activeResourceSnapshot = {
    version: currentResourceVersion,
    operationalResources: content.operationalResources ?? [],
    preparationDefinitions: content.preparationDefinitions ?? [],
  };

  if (resourceConfigVersion !== null && resourceConfigVersion !== undefined) {
    const requested = Number(resourceConfigVersion);
    if (requested === currentResourceVersion) {
      activeResourceSnapshot = {
        version: currentResourceVersion,
        operationalResources: content.operationalResources ?? [],
        preparationDefinitions: content.preparationDefinitions ?? [],
      };
    } else {
      const historical = history.find((h) => h.version === requested) ?? null;
      if (!historical) {
        throw new AppError(
          `Resource configuration version ${resourceConfigVersion} not found in kitchen configuration.`,
          404,
          null,
          'RESOURCE_CONFIG_VERSION_NOT_FOUND',
        );
      }
      activeResourceSnapshot = historical;
    }
  }

  const operationalResources = (activeResourceSnapshot.operationalResources ?? [])
    .map((r) => ({
      id: r.id,
      type: r.type,
      capacity: r.capacity,
      availability: r.availability !== false,
      ...(r.elementId ? { elementId: r.elementId } : {}),
    }))
    .sort(cmp('id'));

  const preparationDefinitions = (activeResourceSnapshot.preparationDefinitions ?? [])
    .map((d) => ({
      id: d.id,
      name: d.name,
      stage: d.stage,
      requiredResourceType: d.requiredResourceType,
      resourceIds: Array.isArray(d.resourceIds) ? [...d.resourceIds].sort() : [],
      componentTypeIds: Array.isArray(d.componentTypeIds)
        ? d.componentTypeIds.map(String).sort()
        : [],
      dependsOn: Array.isArray(d.dependsOn) ? [...d.dependsOn].sort() : [],
    }))
    .sort(cmp('id'));

  const preparationRuleVersions = (content.preparationRuleVersions ?? [])
    .map((v) => ({
      version: v.version,
      effectiveFrom: v.effectiveFrom,
      ...(v.notes ? { notes: v.notes } : {}),
      sizeRules: (v.sizeRules ?? [])
        .map((r) => ({
          pizzaSizeId: String(r.pizzaSizeId),
          assemblyRule: {
            doughBaseSeconds: r.assemblyRule.doughBaseSeconds,
            doughPerUnitSeconds: r.assemblyRule.doughPerUnitSeconds,
            sauceBaseSeconds: r.assemblyRule.sauceBaseSeconds,
            saucePerDoughUnitSeconds: r.assemblyRule.saucePerDoughUnitSeconds,
            perToppingOrCheeseEntrySeconds: r.assemblyRule.perToppingOrCheeseEntrySeconds,
          },
          cookingRule: {
            baseDurationSeconds: r.cookingRule.baseDurationSeconds,
            perDoughUnitSeconds: r.cookingRule.perDoughUnitSeconds,
            perToppingEntrySeconds: r.cookingRule.perToppingEntrySeconds,
          },
        }))
        .sort(cmp('pizzaSizeId')),
    }))
    .sort((a, b) => a.version - b.version);

  let selectedRuleVersion = null;
  if (ruleVersion !== null && ruleVersion !== undefined) {
    selectedRuleVersion =
      preparationRuleVersions.find((v) => v.version === Number(ruleVersion)) ?? null;
    if (!selectedRuleVersion) {
      throw new AppError(
        `Preparation rule version ${ruleVersion} not found in kitchen configuration.`,
        404,
        null,
        'PREPARATION_RULE_VERSION_NOT_FOUND',
      );
    }
  } else if (preparationRuleVersions.length > 0) {
    selectedRuleVersion = preparationRuleVersions.at(-1);
  }

  const resourceAvailabilityOverrides = (content.resourceAvailabilityOverrides ?? []).map((o) => ({
    id: o.id,
    resourceId: o.resourceId,
    available: Boolean(o.available),
    ...(o.effectiveCapacity !== undefined && o.effectiveCapacity !== null
      ? { effectiveCapacity: o.effectiveCapacity }
      : {}),
    reason: o.reason,
    ...(o.effectiveAt ? { effectiveAt: o.effectiveAt } : {}),
    ...(o.startAt ? { startAt: o.startAt } : {}),
    ...(o.endAt ? { endAt: o.endAt } : {}),
    ...(o.recordedBy ? { recordedBy: o.recordedBy } : {}),
    ...(o.recordedAt ? { recordedAt: o.recordedAt } : {}),
  }));

  return {
    id: String(doc._id ?? doc.id),
    name: doc.name,
    resourceConfigVersion: activeResourceSnapshot.version,
    operationalResources,
    preparationDefinitions,
    activeRuleVersion: selectedRuleVersion,
    preparationRuleVersions,
    resourceAvailabilityOverrides,
  };
}

const inputSource = (mapped, retrievedAt) =>
  mapped
    ? { source: 'backend', id: mapped.id, name: mapped.name, version: mapped.version, retrievedAt }
    : null;

const withSources = (sources, retrievedAt, forecast, supplierScenario, kitchenConfiguration) => ({
  ...sources,
  ...(forecast ? { forecast: inputSource(forecast, retrievedAt) } : {}),
  ...(supplierScenario ? { supplierScenario: inputSource(supplierScenario, retrievedAt) } : {}),
  ...(kitchenConfiguration
    ? {
        kitchenConfiguration: {
          source: 'backend',
          id: kitchenConfiguration.id,
          name: kitchenConfiguration.name,
          resourceConfigVersion: kitchenConfiguration.resourceConfigVersion,
          ...(kitchenConfiguration.activeRuleVersion
            ? { ruleVersion: kitchenConfiguration.activeRuleVersion.version }
            : {}),
          retrievedAt,
        },
      }
    : {}),
});

const STOCK_UNIT = 'abstract stock unit';

export function buildProductsExport(products, now = new Date()) {
  const rows = [];
  for (const p of products) {
    const classification = p.aggregate?.classification;
    let kind = null;
    if (classification === 'PURCHASED') kind = 'purchasedAggregate';
    else if (classification === 'PRODUCED') kind = null;
    else if (p.stockControlled === true) kind = p.sellable === true ? 'directSale' : 'rawMaterial';
    if (!kind) continue;
    rows.push({
      id: String(p._id),
      name: p.name,
      kind,
      stockUnit: STOCK_UNIT,
      sellable: p.sellable === true,
      ...(p.sellable === true && typeof p.price === 'number' && p.price > 0
        ? { sellingPriceEur: p.price }
        : {}),
    });
  }
  return { exportedAt: now.toISOString(), products: rows.sort(cmp('name', 'id')) };
}

export async function getProductsExport(aiDataRepository, clock = () => new Date()) {
  return buildProductsExport(await aiDataRepository.listProducts(), clock());
}

const KNOWN_COMPONENT_CATEGORIES = new Set(['BASE_DOUGH', 'BASE_SAUCE', 'CHEESE', 'TOPPING']);

export function toPlanningProduct(doc, componentTypesById = null) {
  const rawType = doc.pizzaComponentTypeId;
  const populatedType =
    rawType &&
    typeof rawType === 'object' &&
    ('_id' in rawType || 'id' in rawType || 'systemKey' in rawType)
      ? rawType
      : null;

  const typeId =
    rawType == null
      ? null
      : populatedType
        ? String(populatedType._id ?? populatedType.id)
        : String(rawType);

  const compType =
    populatedType ?? (typeId && componentTypesById ? componentTypesById.get(typeId) : null);
  const componentCategory =
    compType?.systemKey ??
    doc.pizzaComponentCategory ??
    (typeId && KNOWN_COMPONENT_CATEGORIES.has(typeId) ? typeId : null);

  return {
    id: String(doc._id),
    name: doc.name,
    sellable: doc.sellable === true,
    stockControlled: doc.stockControlled === true,
    isPizzaComponent: typeId != null,
    ...(typeId ? { pizzaComponentTypeId: typeId } : {}),
    ...(componentCategory ? { componentCategory } : {}),
  };
}

export function toPlanningSize(doc) {
  return { id: String(doc._id), name: doc.name };
}

/**
 * Deactivating a product does not deactivate its predefined pizza. Such a pizza cannot be sold,
 * so it is left out of the snapshot and reported: one leftover never blocks every calculation.
 * An order or a forecast that uses it is still refused by the AI service (unknown pizza).
 * @returns {{available: object[], issues: {code: string, pizzaId: string}[]}}
 */
export function splitAvailablePizzas(pizzas, productsById) {
  const available = [];
  const issues = [];
  for (const pizza of pizzas) {
    const pizzaId = String(pizza.productId);
    if (productsById.has(pizzaId)) available.push(pizza);
    else issues.push({ code: 'PIZZA_PRODUCT_UNAVAILABLE', pizzaId });
  }
  return { available, issues };
}

export function buildBom(pizzas, productsById, { reportUnmeasured = false } = {}) {
  const bom = [];
  const issues = [];
  for (const pizza of pizzas) {
    const pizzaId = String(pizza.productId);
    const componentIds = (pizza.defaultConfiguration?.componentIds ?? []).map(String);
    for (const sizeId of (pizza.sizeIds ?? []).map(String)) {
      for (const componentId of componentIds) {
        const component = productsById.get(componentId);
        if (!component) {
          issues.push({ code: 'UNKNOWN_COMPONENT', pizzaId, sizeId, componentId });
          continue;
        }
        const cfg = (component.sizeConfigurations ?? []).find(
          (c) => String(c.pizzaSizeId) === sizeId,
        );
        const quantity = cfg?.stockUnitsConsumed;
        if (component.stockControlled !== true) {
          if (!reportUnmeasured) continue;
          if (isUnits(quantity) && quantity > 0) {
            bom.push({ pizzaId, sizeId, componentId, quantity });
          } else {
            issues.push({ code: 'UNMEASURED_NON_STOCK_COMPONENT', pizzaId, sizeId, componentId });
          }
          continue;
        }
        if (!isUnits(quantity)) {
          issues.push({ code: 'MISSING_OR_INVALID_STOCK_UNITS', pizzaId, sizeId, componentId });
          continue;
        }
        bom.push({ pizzaId, sizeId, componentId, quantity });
      }
    }
  }
  return { bom, issues };
}

export function buildSnapshot(
  {
    products,
    sizes,
    pizzas,
    stock,
    forecast,
    scenario,
    componentTypes = [],
    kitchenConfiguration = null,
    ruleVersion = null,
    resourceConfigVersion = null,
  },
  now = new Date(),
) {
  const productsById = new Map(products.map((p) => [String(p._id), p]));
  const componentTypesById = new Map(componentTypes.map((t) => [String(t._id ?? t.id), t]));
  const { available, issues: pizzaIssues } = splitAvailablePizzas(pizzas, productsById);
  const { bom, issues } = buildBom(available, productsById);
  issues.push(...pizzaIssues);

  const stockEntries = [];
  for (const s of stock) {
    const productId = String(s.productId);
    const product = productsById.get(productId);
    if (!product) {
      issues.push({ code: 'STOCK_UNKNOWN_PRODUCT', productId });
    } else if (product.stockControlled !== true) {
      issues.push({ code: 'STOCK_NOT_CONTROLLED', productId });
    } else if (!isUnits(s.quantity)) {
      issues.push({ code: 'STOCK_INVALID_QUANTITY', productId });
    } else {
      stockEntries.push({ productId, quantity: s.quantity });
    }
  }

  const mappedKitchen = toSnapshotKitchenConfiguration(kitchenConfiguration, {
    ruleVersion,
    resourceConfigVersion,
  });

  const content = {
    products: products.map((p) => toPlanningProduct(p, componentTypesById)).sort(cmp('id')),
    sizes: sizes.map(toPlanningSize).sort(cmp('id')),
    bom: bom.sort(cmp('pizzaId', 'sizeId', 'componentId')),
    aggregates: [],
    stock: stockEntries.sort(cmp('productId')),
    ...(mappedKitchen ? { kitchenConfiguration: mappedKitchen } : {}),
  };

  const snapshotId = createHash('sha256')
    .update(JSON.stringify(content))
    .digest('hex')
    .slice(0, 16);

  const mappedForecast = toSnapshotForecast(forecast);
  const mappedScenario = toSnapshotSupplierScenario(scenario);
  const retrievedAt = now.toISOString();
  const sources = withSources({}, retrievedAt, mappedForecast, mappedScenario, mappedKitchen);

  return {
    meta: {
      snapshotId,
      retrievedAt,
      source: 'backend',
      simulated: false,
      ...(Object.keys(sources).length > 0 ? { sources } : {}),
    },
    ...content,
    forecast: mappedForecast,
    supplierScenario: mappedScenario,
    issues,
  };
}

const AGGREGATE_CLASSIFICATION = { PRODUCED: 'production', PURCHASED: 'purchase' };
const hashOf = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

export function buildAggregates(products) {
  return products
    .filter((p) => p.aggregate?.classification)
    .map((p) => ({
      id: String(p._id),
      classification:
        AGGREGATE_CLASSIFICATION[p.aggregate.classification] ??
        String(p.aggregate.classification).toLowerCase(),
      items: (p.aggregate.items ?? [])
        .map((item) => ({ componentId: String(item.productId), quantity: item.quantity }))
        .sort(cmp('componentId')),
    }))
    .sort(cmp('id'));
}

export function buildPizzas(pizzas) {
  return pizzas
    .map((p) => ({ id: String(p.productId), sizeIds: (p.sizeIds ?? []).map(String) }))
    .sort(cmp('id'));
}

export function buildLiveStock(products, stock, productsById, issues) {
  const quantities = new Map();
  for (const s of stock) {
    const productId = String(s.productId);
    const product = productsById.get(productId);
    if (!product) {
      issues.push({ code: 'STOCK_UNKNOWN_PRODUCT', productId });
    } else if (product.stockControlled !== true) {
      issues.push({ code: 'STOCK_NOT_CONTROLLED', productId });
    } else if (!isUnits(s.quantity)) {
      issues.push({ code: 'STOCK_INVALID_QUANTITY', productId });
    } else {
      quantities.set(productId, s.quantity);
    }
  }
  return products
    .filter((p) => p.stockControlled === true)
    .map((p) => ({ productId: String(p._id), quantity: quantities.get(String(p._id)) ?? 0 }))
    .sort(cmp('productId'));
}

export function buildScenarioStock(scenario) {
  return scenario.stock
    .map((s) => ({ productId: String(s.productId), quantity: s.quantity }))
    .sort(cmp('productId'));
}

export function buildScenarioSnapshot(
  {
    products,
    sizes,
    pizzas,
    stock,
    scenario,
    componentTypes = [],
    forecast = null,
    supplierScenario = null,
    kitchenConfiguration = null,
    ruleVersion = null,
    resourceConfigVersion = null,
  },
  stockMode,
  now = new Date(),
) {
  const productsById = new Map(products.map((p) => [String(p._id), p]));
  const componentTypesById = new Map(componentTypes.map((t) => [String(t._id ?? t.id), t]));
  const { available, issues: pizzaIssues } = splitAvailablePizzas(pizzas, productsById);
  const { bom, issues } = buildBom(available, productsById, { reportUnmeasured: true });
  issues.push(...pizzaIssues);
  const retrievedAt = now.toISOString();

  const mappedKitchen = toSnapshotKitchenConfiguration(kitchenConfiguration, {
    ruleVersion,
    resourceConfigVersion,
  });

  const catalogue = {
    products: products.map((p) => toPlanningProduct(p, componentTypesById)).sort(cmp('id')),
    sizes: sizes.map(toPlanningSize).sort(cmp('id')),
    bom: bom.sort(cmp('pizzaId', 'sizeId', 'componentId')),
    aggregates: buildAggregates(products),
    pizzas: buildPizzas(available),
  };
  const stockEntries =
    stockMode === 'live'
      ? buildLiveStock(products, stock, productsById, issues)
      : buildScenarioStock(scenario);
  const scenarioInfo = {
    id: scenario.code,
    name: scenario.name,
    version: scenario.version,
    simulated: true,
    stockMode,
  };
  const orders = [
    {
      id: `${scenario.code}#1`,
      simulated: true,
      items: (scenario.orders ?? []).map((o) => ({
        pizzaId: String(o.pizzaId),
        sizeId: String(o.sizeId),
        quantity: o.quantity,
      })),
    },
  ];

  const mappedForecast = toSnapshotForecast(forecast);
  const mappedSupplierScenario = toSnapshotSupplierScenario(supplierScenario);
  const content = {
    ...catalogue,
    stock: stockEntries,
    scenario: scenarioInfo,
    orders,
    forecast: mappedForecast,
    supplierScenario: mappedSupplierScenario,
    ...(mappedKitchen ? { kitchenConfiguration: mappedKitchen } : {}),
  };
  const fromScenario = {
    source: 'scenario',
    scenarioId: scenario.code,
    scenarioVersion: scenario.version,
    retrievedAt,
  };

  return {
    meta: {
      snapshotId: hashOf(content),
      retrievedAt,
      source: 'backend',
      simulated: true,
      sources: withSources(
        {
          catalogue: { source: 'backend', retrievedAt, version: hashOf(catalogue) },
          stock: stockMode === 'live' ? { source: 'backend-live', retrievedAt } : fromScenario,
          orders: fromScenario,
        },
        retrievedAt,
        mappedForecast,
        mappedSupplierScenario,
        mappedKitchen,
      ),
    },
    scenario: scenarioInfo,
    ...catalogue,
    stock: stockEntries,
    orders,
    forecast: mappedForecast,
    supplierScenario: mappedSupplierScenario,
    ...(mappedKitchen ? { kitchenConfiguration: mappedKitchen } : {}),
    issues,
  };
}

async function loadForecast(aiDataRepository, forecastId) {
  if (!forecastId) return aiDataRepository.getActiveForecast();
  const forecast = await aiDataRepository.findForecastById(forecastId);
  if (!forecast) throw new AppError('Forecast not found.', 404, null, 'FORECAST_NOT_FOUND');
  return forecast;
}

async function loadSupplierScenario(aiDataRepository, supplierScenarioId) {
  if (!supplierScenarioId) return aiDataRepository.getActiveSupplierScenario();
  const scenario = await aiDataRepository.findSupplierScenarioById(supplierScenarioId);
  if (!scenario) {
    throw new AppError('Supplier scenario not found.', 404, null, 'SUPPLIER_SCENARIO_NOT_FOUND');
  }
  return scenario;
}

async function loadComponentTypes(aiDataRepository) {
  if (typeof aiDataRepository.listPizzaComponentTypes !== 'function') return [];
  return aiDataRepository.listPizzaComponentTypes();
}

/**
 * Loads either a specific saved kitchen configuration by ID (A4) or the currently active one.
 */
async function loadKitchenConfiguration(aiDataRepository, kitchenConfigurationId) {
  if (kitchenConfigurationId) {
    if (typeof aiDataRepository.findKitchenConfigurationById !== 'function') {
      throw new AppError(
        'Kitchen configuration not found.',
        404,
        null,
        'KITCHEN_CONFIGURATION_NOT_FOUND',
      );
    }
    const config = await aiDataRepository.findKitchenConfigurationById(kitchenConfigurationId);
    if (!config) {
      throw new AppError(
        'Kitchen configuration not found.',
        404,
        null,
        'KITCHEN_CONFIGURATION_NOT_FOUND',
      );
    }
    return config;
  }
  if (typeof aiDataRepository.getActiveKitchenConfiguration !== 'function') return null;
  return aiDataRepository.getActiveKitchenConfiguration();
}

async function getScenarioSnapshot(
  aiDataRepository,
  clock,
  {
    scenarioId,
    stockMode,
    forecastId,
    supplierScenarioId,
    kitchenConfigurationId,
    resourceConfigVersion,
    ruleVersion,
  },
) {
  const scenario = await aiDataRepository.findActiveScenarioByCode(scenarioId);
  if (!scenario) {
    throw new AppError('AI scenario not found.', 404, null, 'AI_SCENARIO_NOT_FOUND');
  }
  if (stockMode === 'scenario' && !Array.isArray(scenario.stock)) {
    throw new AppError(
      'The scenario has no stock of its own; use stockMode=live.',
      400,
      null,
      'SCENARIO_WITHOUT_STOCK',
    );
  }
  const [
    products,
    sizes,
    pizzas,
    stock,
    forecast,
    supplierScenario,
    componentTypes,
    kitchenConfiguration,
  ] = await Promise.all([
    aiDataRepository.listProducts(),
    aiDataRepository.listSizes(),
    aiDataRepository.listPredefinedPizzas(),
    stockMode === 'live' ? aiDataRepository.listStock() : [],
    loadForecast(aiDataRepository, forecastId),
    loadSupplierScenario(aiDataRepository, supplierScenarioId),
    loadComponentTypes(aiDataRepository),
    loadKitchenConfiguration(aiDataRepository, kitchenConfigurationId),
  ]);
  return buildScenarioSnapshot(
    {
      products,
      sizes,
      pizzas,
      stock,
      scenario,
      componentTypes,
      forecast,
      supplierScenario,
      kitchenConfiguration,
      ruleVersion,
      resourceConfigVersion,
    },
    stockMode,
    clock(),
  );
}

export async function getSnapshot(aiDataRepository, clock = () => new Date(), params = {}) {
  if (params.scenarioId) return getScenarioSnapshot(aiDataRepository, clock, params);

  const {
    forecastId,
    supplierScenarioId,
    kitchenConfigurationId,
    resourceConfigVersion,
    ruleVersion,
  } = params;
  const cacheKey =
    forecastId ||
    supplierScenarioId ||
    kitchenConfigurationId ||
    resourceConfigVersion !== undefined ||
    ruleVersion !== undefined
      ? [
          'snapshot',
          forecastId ?? '',
          supplierScenarioId ?? '',
          kitchenConfigurationId ?? '',
          String(resourceConfigVersion ?? ''),
          String(ruleVersion ?? ''),
        ]
      : ['snapshot'];

  return cached('ai-data', cacheKey, 60, async () => {
    const [
      products,
      sizes,
      pizzas,
      stock,
      forecast,
      scenario,
      componentTypes,
      kitchenConfiguration,
    ] = await Promise.all([
      aiDataRepository.listProducts(),
      aiDataRepository.listSizes(),
      aiDataRepository.listPredefinedPizzas(),
      aiDataRepository.listStock(),
      loadForecast(aiDataRepository, forecastId),
      loadSupplierScenario(aiDataRepository, supplierScenarioId),
      loadComponentTypes(aiDataRepository),
      loadKitchenConfiguration(aiDataRepository, kitchenConfigurationId),
    ]);
    return buildSnapshot(
      {
        products,
        sizes,
        pizzas,
        stock,
        forecast,
        scenario,
        componentTypes,
        kitchenConfiguration,
        ruleVersion,
        resourceConfigVersion,
      },
      clock(),
    );
  });
}
