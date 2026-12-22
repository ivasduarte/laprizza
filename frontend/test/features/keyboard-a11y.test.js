import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEYBOARD_STEP,
  keyboardCameraStep,
} from '../../src/features/visualization3d/camera-view.js';
import {
  MANAGED_ATTRIBUTE,
  SCROLL_REGION_SELECTOR,
  scrollRegionAttributes,
  scrollsHorizontally,
  syncScrollRegions,
} from '../../src/shared/ui/scroll-regions.js';
import { messages } from '../../src/shared/i18n/message.js';

describe('3D view keyboard camera', () => {
  it('maps the arrows, + / - and 0 to camera steps', () => {
    const { angle, zoom } = KEYBOARD_STEP;
    assert.deepEqual(keyboardCameraStep('ArrowLeft'), { azimuth: -angle });
    assert.deepEqual(keyboardCameraStep('ArrowRight'), { azimuth: angle });
    assert.deepEqual(keyboardCameraStep('ArrowUp'), { polar: -angle });
    assert.deepEqual(keyboardCameraStep('ArrowDown'), { polar: angle });
    assert.deepEqual(keyboardCameraStep('+'), { zoom });
    assert.deepEqual(keyboardCameraStep('='), { zoom });
    assert.deepEqual(keyboardCameraStep('-'), { zoom: 1 / zoom });
    assert.deepEqual(keyboardCameraStep('0'), { reset: true });
    assert.deepEqual(keyboardCameraStep('Home'), { reset: true });
  });

  it('leaves every other key alone (Tab, Enter, letters)', () => {
    for (const key of ['Tab', 'Enter', ' ', 'a', 'Escape'])
      assert.equal(keyboardCameraStep(key), null);
  });

  it('describes the keys in both languages', () => {
    for (const language of ['en', 'pt']) {
      const viewer = messages[language].kitchenConfig.viewer;
      for (const key of ['region', 'keys', 'helpKeys'])
        assert.ok(viewer[key], `${language} kitchenConfig.viewer.${key}`);
    }
  });
});

/** Element double: attributes in a Map, sizes and caption given by the test. */
function fakeElement({
  tagName = 'DIV',
  scrollWidth,
  clientWidth,
  caption,
  attributes = {},
}) {
  const attrs = new Map(Object.entries(attributes));
  return {
    tagName,
    scrollWidth,
    clientWidth,
    hasAttribute: (name) => attrs.has(name),
    getAttribute: (name) => attrs.get(name) ?? null,
    setAttribute: mock.fn((name, value) => attrs.set(name, value)),
    removeAttribute: mock.fn((name) => attrs.delete(name)),
    querySelector: () => (caption ? { textContent: caption } : null),
    attrs,
  };
}

describe('Keyboard-scrollable wide tables', () => {
  it('detects a box that scrolls sideways', () => {
    assert.equal(
      scrollsHorizontally({ scrollWidth: 600, clientWidth: 300 }),
      true
    );
    assert.equal(
      scrollsHorizontally({ scrollWidth: 301, clientWidth: 300 }),
      false
    );
    assert.equal(
      scrollsHorizontally({ scrollWidth: 10, clientWidth: 0 }),
      false
    );
  });

  it('makes a scrolling wrapper a named, focusable region; a table only focusable', () => {
    assert.deepEqual(
      scrollRegionAttributes(
        { scrollWidth: 600, clientWidth: 300, tagName: 'DIV' },
        'Table'
      ),
      { tabindex: '0', role: 'region', 'aria-label': 'Table' }
    );
    assert.deepEqual(
      scrollRegionAttributes(
        {
          scrollWidth: 600,
          clientWidth: 300,
          tagName: 'DIV',
          caption: ' Orders ',
        },
        'Table'
      )['aria-label'],
      'Orders'
    );
    assert.deepEqual(
      scrollRegionAttributes(
        { scrollWidth: 600, clientWidth: 300, tagName: 'TABLE' },
        'Table'
      ),
      { tabindex: '0' }
    );
    assert.equal(
      scrollRegionAttributes(
        { scrollWidth: 300, clientWidth: 300, tagName: 'DIV' },
        'Table'
      ),
      null
    );
    // An element focusable on its own (its own tabindex) is left as it is.
    assert.equal(
      scrollRegionAttributes(
        {
          scrollWidth: 600,
          clientWidth: 300,
          tagName: 'DIV',
          hasTabIndex: true,
        },
        'Table'
      ),
      null
    );
  });

  it('adds the attributes while the box scrolls and removes only its own when it stops', () => {
    const wrapper = fakeElement({ scrollWidth: 600, clientWidth: 300 });
    const own = fakeElement({
      scrollWidth: 600,
      clientWidth: 300,
      attributes: { tabindex: '-1' },
    });
    const root = { querySelectorAll: mock.fn(() => [wrapper, own]) };

    syncScrollRegions(root, 'Table');
    assert.equal(
      root.querySelectorAll.mock.calls[0].arguments[0],
      SCROLL_REGION_SELECTOR
    );
    assert.equal(wrapper.attrs.get('tabindex'), '0');
    assert.equal(wrapper.attrs.get('role'), 'region');
    assert.equal(
      wrapper.attrs.get(MANAGED_ATTRIBUTE),
      'tabindex role aria-label'
    );
    assert.equal(own.setAttribute.mock.callCount(), 0);

    wrapper.scrollWidth = 300; // wider screen / lower zoom: no more scrolling
    syncScrollRegions(root, 'Table');
    assert.equal(wrapper.attrs.size, 0);
    assert.equal(own.attrs.get('tabindex'), '-1');
  });

  it('names the regions in both languages', () => {
    assert.ok(messages.en.layout.scrollRegion);
    assert.ok(messages.pt.layout.scrollRegion);
  });
});
