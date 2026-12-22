import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KPI_CARDS,
  menuCounts,
  stockAlerts,
  userCounts,
  visibleKpis,
} from '../../src/features/home/dashboard-kpis.js';
import {
  LOW_STOCK_MAX,
  stockLevel,
} from '../../src/features/stock/stock-level.js';
import {
  lineElementIds,
  runsOn,
  stationDetails,
} from '../../src/features/visualization3d/station-details.js';
import { clampCardAnchor } from '../../src/features/visualization3d/card-position.js';
import {
  countByType,
  exportFileName,
  layoutOverview,
} from '../../src/features/kitchen-configuration/layout-overview.js';
import {
  LIST_PARAMS,
  clearedListParams,
} from '../../src/shared/ui/entity/list-params.js';
import { messages } from '../../src/shared/i18n/message.js';

describe('Staff dashboard figures', () => {
  it('stock level: 0 or less is out, up to LOW_STOCK_MAX is low', () => {
    assert.equal(stockLevel(0), 'out');
    assert.equal(stockLevel(-2), 'out');
    assert.equal(stockLevel(LOW_STOCK_MAX), 'low');
    assert.equal(stockLevel(LOW_STOCK_MAX + 1), null);
    assert.equal(stockLevel(undefined), null);
  });

  it('counts stock alerts', () => {
    assert.deepEqual(
      stockAlerts([
        { quantity: 0 },
        { quantity: 1 },
        { quantity: 9 },
        { quantity: 0 },
      ]),
      { out: 2, low: 1 }
    );
    assert.deepEqual(stockAlerts(undefined), { out: 0, low: 0 });
  });

  it('counts accounts and pending activations', () => {
    assert.deepEqual(
      userCounts([
        { isActive: true },
        { isActive: false, pendingActivation: true },
        { isActive: false, pendingActivation: false },
      ]),
      { total: 3, active: 1, pending: 1 }
    );
  });

  it('counts menu items and their categories', () => {
    assert.deepEqual(
      menuCounts([
        { category: { id: 'a' } },
        { category: { id: 'a' } },
        { category: { id: 'b' } },
        {},
      ]),
      { items: 4, categories: 2 }
    );
  });

  it('shows only the cards whose page the user may open', () => {
    const allowed = new Set(['stock:read', 'users:read']);
    assert.deepEqual(
      visibleKpis((permission) => allowed.has(permission)).map(
        (card) => card.id
      ),
      ['stock', 'users']
    );
    assert.equal(KPI_CARDS.length, 4);
  });
});

describe('3D station details', () => {
  const content = {
    operationalResources: [
      {
        id: 'oven-1',
        type: 'OVEN',
        capacity: 4,
        availability: true,
        elementId: 'oven',
      },
      {
        id: 'emp-1',
        type: 'ASSEMBLY_EMPLOYEE',
        capacity: 1,
        availability: false,
        elementId: 'arm',
      },
      {
        id: 'emp-2',
        type: 'ASSEMBLY_EMPLOYEE',
        capacity: 1,
        availability: true,
        elementId: 'table',
      },
    ],
    preparationDefinitions: [
      {
        id: 'base',
        name: 'Base',
        stage: 'ASSEMBLY',
        requiredResourceType: 'ASSEMBLY_EMPLOYEE',
      },
      {
        id: 'top',
        name: 'Toppings',
        stage: 'ASSEMBLY',
        requiredResourceType: 'ASSEMBLY_EMPLOYEE',
        resourceIds: ['emp-2'],
      },
      {
        id: 'bake',
        name: 'Bake',
        stage: 'COOKING',
        requiredResourceType: 'OVEN',
      },
    ],
  };

  it('a definition runs on resources of its type, limited by resourceIds', () => {
    assert.equal(
      runsOn(
        content.preparationDefinitions[0],
        content.operationalResources[1]
      ),
      true
    );
    assert.equal(
      runsOn(
        content.preparationDefinitions[1],
        content.operationalResources[1]
      ),
      false
    );
    assert.equal(
      runsOn(
        content.preparationDefinitions[2],
        content.operationalResources[1]
      ),
      false
    );
  });

  it('lists the resources of an element and the steps they run', () => {
    assert.deepEqual(stationDetails(content, ['oven']), {
      resources: [{ id: 'oven-1', type: 'OVEN', capacity: 4, available: true }],
      steps: [{ id: 'bake', name: 'Bake', stage: 'COOKING' }],
    });
    const arm = stationDetails(content, ['arm']);
    assert.equal(arm.resources[0].available, false);
    assert.deepEqual(
      arm.steps.map((step) => step.id),
      ['base']
    );
  });

  it('an element without a mapped resource has no details (nothing is guessed)', () => {
    assert.deepEqual(stationDetails(content, ['fridge']), {
      resources: [],
      steps: [],
    });
    assert.deepEqual(stationDetails({}, ['oven']), {
      resources: [],
      steps: [],
    });
  });

  it('an assembly line gathers the resources of its parts', () => {
    const line = {
      content: { elements: [{ id: 'arm' }, { id: 'table' }, {}] },
    };
    assert.deepEqual(lineElementIds(line), ['arm', 'table']);
    assert.deepEqual(
      stationDetails(content, lineElementIds(line)).steps.map(
        (step) => step.id
      ),
      ['base', 'top']
    );
  });
});

describe('3D info card position', () => {
  const view = { width: 800, height: 500 };
  const card = { width: 200, height: 150 };

  it('keeps the anchor when the card fits', () => {
    assert.deepEqual(
      clampCardAnchor({ x: 400, y: 300 }, view, card, 80),
      [400, 300]
    );
  });

  it('pushes the card below the toolbar and inside the sides', () => {
    assert.deepEqual(
      clampCardAnchor({ x: 20, y: 100 }, view, card, 80),
      [108, 238]
    );
    assert.deepEqual(
      clampCardAnchor({ x: 790, y: 900 }, view, card, 80),
      [692, 492]
    );
  });

  it('a view smaller than the card keeps the card below the toolbar', () => {
    assert.deepEqual(
      clampCardAnchor({ x: 50, y: 50 }, { width: 100, height: 120 }, card, 80),
      [108, 238]
    );
  });
});

describe('Readable layout details', () => {
  it('summarizes a kitchen layout', () => {
    const overview = layoutOverview({
      dimensions: { width: 8, length: 6, height: 3 },
      walls: [{}, {}, {}, {}],
      elements: [{ type: 'tool' }, { type: 'equipment' }, { type: 'tool' }],
      assemblyLine: { configurationId: 'abc' },
      operationalResources: [{ availability: true }, { availability: false }],
      preparationDefinitions: [{}, {}, {}],
    });
    assert.deepEqual(overview, {
      dimensions: { width: 8, length: 6, height: 3 },
      walls: 4,
      elements: 3,
      byType: [
        { type: 'tool', count: 2 },
        { type: 'equipment', count: 1 },
      ],
      hasAssemblyLine: true,
      resources: { total: 2, unavailable: 1 },
      steps: 3,
    });
  });

  it('copes with empty or invalid content', () => {
    const overview = layoutOverview(null);
    assert.equal(overview.dimensions, null);
    assert.equal(overview.elements, 0);
    assert.deepEqual(countByType([{}, null]), []);
  });

  it('names the export file after the layout', () => {
    assert.equal(
      exportFileName('Cozinha Principal Nº 2'),
      'cozinha-principal-n-2.json'
    );
    assert.equal(exportFileName('***'), 'layout.json');
  });

  it('has a readable name for every element type of the schemas', () => {
    const types = [
      'equipment',
      'decoration',
      'tool',
      'assembly-line',
      'counter',
      'receiving-platform',
      'crust-dispenser',
      'conveyor-belt',
      'robotic-arm',
      'wood-fired-oven',
    ];
    for (const lang of ['en', 'pt'])
      for (const type of types)
        assert.equal(
          typeof messages[lang].kitchenConfig.overview.types[type],
          'string',
          `${lang} ${type}`
        );
  });
});

describe('Empty states and error pages', () => {
  it('clearing a list removes the search and filters, and keeps the rest', () => {
    const next = clearedListParams(
      'q=pizza&page=2&categoryId=c1&exclude=a,b&id=42'
    );
    assert.equal(next.toString(), 'id=42');
    assert.ok(LIST_PARAMS.includes('q'));
  });

  it('has the texts in English and Portuguese', () => {
    for (const lang of ['en', 'pt']) {
      const m = messages[lang];
      assert.equal(typeof m.emptyState.clear, 'string');
      for (const key of [
        'notFoundCode',
        'notFoundHint',
        'deniedCode',
        'deniedHint',
        'back',
        'menu',
      ])
        assert.equal(typeof m.access[key], 'string', `${lang} access.${key}`);
      for (const key of [
        'resources',
        'steps',
        'resource',
        'available',
        'unavailable',
      ])
        assert.equal(
          typeof m.kitchenConfig.viewer.station[key],
          'string',
          `${lang} station.${key}`
        );
      assert.equal(typeof m.dashboard.title, 'string');
    }
  });
});
