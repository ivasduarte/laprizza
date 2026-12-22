import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KITCHEN_VIEWER_METHODS,
  ViewerEventType,
  ViewerMode,
  ViewerStatus,
  createViewerEvents,
  isKitchenViewer,
} from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';
import {
  ActivityKind,
  ActivityState,
  ComponentRole,
  ResourceType,
  SUPPORTED_CONTRACT_VERSIONS,
} from '../../src/features/visualization3d/playback/plan-contract.js';
import { createKitchenViewerMock } from '../support/kitchen-viewer-mock.js';

describe('kitchen viewer API (VIS08)', () => {
  it('accepts an object with every viewer method and rejects partial ones', () => {
    assert.equal(isKitchenViewer(createKitchenViewerMock()), true);
    const partial = Object.fromEntries(
      KITCHEN_VIEWER_METHODS.slice(1).map((name) => [name, () => {}])
    );
    assert.equal(isKitchenViewer(partial), false);
    assert.equal(isKitchenViewer(null), false);
  });

  it('keeps the enums frozen so no module can change them at runtime', () => {
    for (const value of [
      ViewerMode,
      ViewerStatus,
      ViewerEventType,
      ActivityKind,
      ActivityState,
      ComponentRole,
      ResourceType,
      SUPPORTED_CONTRACT_VERSIONS,
    ]) {
      assert.ok(Object.isFrozen(value));
    }
  });

  it('plays the contract version produced by the AI service', () => {
    assert.ok(SUPPORTED_CONTRACT_VERSIONS.includes('1.1'));
  });
});

describe('viewer events (VIS08)', () => {
  it('delivers events to subscribers until they unsubscribe', () => {
    const events = createViewerEvents();
    const received = [];
    const off = events.on((event) => received.push(event.type));
    events.emit({ type: ViewerEventType.PIZZA_READY, simTime: 1 });
    off();
    events.emit({ type: ViewerEventType.PIZZA_READY, simTime: 2 });
    assert.deepEqual(received, [ViewerEventType.PIZZA_READY]);
  });

  it('lets a listener unsubscribe while an event is being delivered', () => {
    const events = createViewerEvents();
    const received = [];
    const off = events.on(() => {
      received.push('first');
      off();
    });
    events.on(() => received.push('second'));
    events.emit({ type: ViewerEventType.PIZZA_READY, simTime: 0 });
    assert.deepEqual(received, ['first', 'second']);
    assert.equal(events.size, 1);
  });

  it('drops every listener on clear, so disposal leaves no handlers', () => {
    const events = createViewerEvents();
    events.on(() => {});
    events.on(() => {});
    events.clear();
    assert.equal(events.size, 0);
  });

  it('rejects a listener that is not a function', () => {
    assert.throws(() => createViewerEvents().on('nope'), TypeError);
  });
});

describe('kitchen viewer mock for WEB10/WEB11 tests', () => {
  it('reports a rejected plan as BLOCKED, not as a standalone fallback', () => {
    const viewer = createKitchenViewerMock({
      loadPlanResult: {
        ok: false,
        problems: [{ code: 'UNKNOWN_RESOURCE', message: 'oven-9 is unknown' }],
      },
    });
    const statuses = [];
    viewer.onEvent((event) => statuses.push([event.status, event.reason]));
    const result = viewer.loadPlan({});
    assert.equal(result.ok, false);
    assert.deepEqual(viewer.getState().mode, ViewerMode.AI_PLAN);
    assert.deepEqual(statuses, [[ViewerStatus.BLOCKED, 'oven-9 is unknown']]);
  });

  it('keeps one pizza per work item id across repeated feed updates', () => {
    const viewer = createKitchenViewerMock();
    const pizza = {
      id: 'ord-0001-0-0',
      groupId: 'grp-t01',
      sizeId: 'size-m',
      components: [],
    };
    viewer.upsertPizzas([pizza]);
    viewer.upsertPizzas([pizza]);
    assert.equal(viewer.pizzas.size, 1);
  });

  it('refuses commands after dispose and leaves no listeners', () => {
    const viewer = createKitchenViewerMock();
    viewer.onEvent(() => {});
    viewer.dispose();
    assert.equal(viewer.listenerCount, 0);
    assert.throws(() => viewer.resume(), /after dispose/);
    viewer.onEvent(() => {})(); // a no-op, like the real viewer
    assert.equal(viewer.listenerCount, 0);
  });
});
