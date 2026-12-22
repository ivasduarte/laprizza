import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPaletteShortcut,
  moveActive,
  normalize,
  pageCommands,
  rankCommands,
  recordCommands,
  scoreCommand,
} from '../../../src/shared/ui/command-palette/palette-model.js';
import {
  pageList,
  paginate,
  parsePage,
} from '../../../src/shared/ui/entity/pagination.js';
import {
  isStaffFeature,
  navigationMode,
} from '../../../src/features/navigation.js';

const key = (k, mods = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('command palette shortcut', () => {
  it('opens with Ctrl+K and Cmd+K (any case)', () => {
    assert.equal(isPaletteShortcut(key('k', { ctrlKey: true })), true);
    assert.equal(isPaletteShortcut(key('K', { metaKey: true })), true);
  });

  it('ignores K alone and K with Alt or Shift', () => {
    assert.equal(isPaletteShortcut(key('k')), false);
    assert.equal(
      isPaletteShortcut(key('k', { ctrlKey: true, altKey: true })),
      false
    );
    assert.equal(
      isPaletteShortcut(key('k', { metaKey: true, shiftKey: true })),
      false
    );
    assert.equal(isPaletteShortcut(key('j', { ctrlKey: true })), false);
  });
});

describe('command palette search', () => {
  const commands = [
    { id: 'page:products', group: 'pages', label: 'Products', to: '/products' },
    {
      id: 'products:1',
      group: 'products',
      label: 'Pão de alho',
      to: '/products?id=1',
    },
    {
      id: 'products:2',
      group: 'products',
      label: 'Pizza Margherita',
      to: '/products?id=2',
    },
    {
      id: 'customers:3',
      group: 'customers',
      label: 'Ana Costa',
      hint: 'ana@example.com',
      to: '/customers?id=3',
    },
  ];

  it('ignores case and accents', () => {
    assert.equal(normalize('  Pão CAFÉ '), 'pao cafe');
    assert.deepEqual(
      rankCommands(commands, 'pao').map((c) => c.id),
      ['products:1']
    );
  });

  it('ranks a label prefix above a word start above a substring', () => {
    assert.equal(scoreCommand(commands[2], 'pizza'), 4);
    assert.equal(scoreCommand(commands[2], 'marg'), 3);
    assert.equal(scoreCommand(commands[2], 'gherita'), 2);
    assert.equal(scoreCommand(commands[2], 'xyz'), 0);
  });

  it('needs every word, also matching the hint (customer e-mail)', () => {
    assert.deepEqual(
      rankCommands(commands, 'ana example').map((c) => c.id),
      ['customers:3']
    );
    assert.deepEqual(rankCommands(commands, 'ana pizza'), []);
  });

  it('keeps the original order on ties and honours the limit', () => {
    assert.deepEqual(
      rankCommands(commands, '').map((c) => c.id),
      commands.map((c) => c.id)
    );
    assert.equal(rankCommands(commands, '', 2).length, 2);
  });

  it('builds page commands with the translated label', () => {
    const translate = mock.fn((k) => `T(${k})`);
    const result = pageCommands(
      [{ id: 'products', labelKey: 'nav.products', path: '/products' }],
      translate
    );
    assert.equal(translate.mock.callCount(), 1);
    assert.deepEqual(translate.mock.calls[0].arguments, ['nav.products']);
    assert.deepEqual(result, [
      {
        id: 'page:products',
        group: 'pages',
        label: 'T(nav.products)',
        to: '/products',
      },
    ]);
  });

  it('builds record commands as ?id= links or # anchors, skipping incomplete records', () => {
    const hint = mock.fn((r) => r.email);
    const customers = recordCommands(
      [{ id: 'a b', name: 'Ana', email: 'ana@x.pt' }, { id: 'x' }, null],
      { group: 'customers', path: '/customers', hint }
    );
    assert.deepEqual(customers, [
      {
        id: 'customers:a b',
        group: 'customers',
        label: 'Ana',
        hint: 'ana@x.pt',
        to: '/customers?id=a%20b',
      },
    ]);
    assert.equal(hint.mock.callCount(), 1);

    const [layout] = recordCommands([{ id: 'k1', name: 'Main' }], {
      group: 'kitchen',
      path: '/kitchen-configuration',
      hash: true,
    });
    assert.equal(layout.to, '/kitchen-configuration#kitchen-k1');
  });

  it('moves the highlight with wrap-around, Home and End', () => {
    assert.equal(moveActive(2, 'ArrowDown', 3), 0);
    assert.equal(moveActive(0, 'ArrowUp', 3), 2);
    assert.equal(moveActive(1, 'Home', 3), 0);
    assert.equal(moveActive(1, 'End', 3), 2);
    assert.equal(moveActive(1, 'a', 3), 1);
    assert.equal(moveActive(0, 'ArrowDown', 0), -1);
  });
});

describe('pagination', () => {
  const items = Array.from({ length: 42 }, (_, i) => i + 1);

  it('parses the page from the URL, defaulting to 1', () => {
    assert.equal(parsePage('3'), 3);
    for (const bad of [null, '', '0', '-2', '1.5', 'x']) {
      assert.equal(parsePage(bad), 1, String(bad));
    }
  });

  it('gives the slice and the "Showing 1–15 of 42" numbers', () => {
    const first = paginate(items, 1);
    assert.deepEqual(
      {
        page: first.page,
        pages: first.pages,
        from: first.from,
        to: first.to,
        total: first.total,
      },
      { page: 1, pages: 3, from: 1, to: 15, total: 42 }
    );
    assert.deepEqual(first.items, items.slice(0, 15));
    const last = paginate(items, 3);
    assert.deepEqual([last.from, last.to, last.items.length], [31, 42, 12]);
  });

  it('clamps a page past the end (e.g. after a search) and handles an empty list', () => {
    assert.equal(paginate(items, 99).page, 3);
    assert.deepEqual(paginate([], 4), {
      items: [],
      page: 1,
      pages: 1,
      total: 0,
      from: 0,
      to: 0,
    });
    assert.equal(paginate(undefined, 1).total, 0);
  });

  it('lists first, last and neighbour pages with gaps', () => {
    assert.deepEqual(pageList(6, 10), [1, null, 5, 6, 7, null, 10]);
    assert.deepEqual(pageList(1, 3), [1, 2, 3]);
    assert.deepEqual(pageList(1, 1), [1]);
    assert.deepEqual(pageList(3, 4), [1, 2, 3, 4]);
  });
});

describe('navigation mode', () => {
  const home = { id: 'home', path: '/' };
  const newOrder = {
    id: 'orders',
    requiresAuth: false,
    permission: 'orders:create',
  };
  const myOrders = {
    id: 'my',
    requiresAuth: true,
    permission: 'orders:read:own',
  };
  const products = {
    id: 'products',
    requiresAuth: true,
    permission: 'products:read',
  };

  it('treats only authenticated, non-own permissions as staff features', () => {
    assert.equal(isStaffFeature(home), false);
    assert.equal(isStaffFeature(newOrder), false);
    assert.equal(isStaffFeature(myOrders), false);
    assert.equal(isStaffFeature(products), true);
  });

  it('uses the sidebar for staff and the top bar for guests and customers', () => {
    assert.equal(navigationMode([home, newOrder]), 'topbar');
    assert.equal(navigationMode([home, newOrder, myOrders]), 'topbar');
    assert.equal(navigationMode([home, products]), 'sidebar');
  });
});
