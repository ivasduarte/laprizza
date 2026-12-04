import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WALL_THICKNESS,
  isDrawableWall,
  perimeterWalls,
  wallBox,
  wallCorners,
  wallsToCut,
} from '../../src/features/visualization3d/kitchen-walls.js';
import {
  CameraView,
  cameraAtPose,
  computeCameraSetup,
  constrainPan,
  easeInOut,
  focusPose,
  viewPose,
} from '../../src/features/visualization3d/camera-view.js';
import {
  Quality,
  effectiveQuality,
  initialSampler,
  sampleFrame,
} from '../../src/features/visualization3d/adaptive-quality.js';
import {
  Placement,
  lineCorners,
  outlineAt,
  placementOf,
  wallOutline,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-geometry.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const kitchen = { width: 10, length: 8, height: 3 };

describe('kitchen walls from the JSON (VIS04)', () => {
  it('proposes four textured walls whose inner faces follow the floor edges', () => {
    const walls = perimeterWalls(kitchen);
    assert.deepEqual(
      walls.map((wall) => wall.id),
      ['wall-back', 'wall-right', 'wall-front', 'wall-left']
    );
    const half = DEFAULT_WALL_THICKNESS / 2;
    assert.deepEqual(walls[0].start, { x: -5 - half, z: -4 - half });
    for (const wall of walls) {
      assert.equal(wall.height, 3);
      assert.ok(wall.material.colorMap && wall.material.normalMap);
      // The inner face of every wall is on the floor edge.
      const xs = wallCorners(wall).map((c) => Math.abs(c.x));
      const zs = wallCorners(wall).map((c) => Math.abs(c.z));
      assert.ok(Math.min(...xs) <= 5 + 1e-9 || Math.min(...zs) <= 4 + 1e-9);
    }
  });

  it('builds a box along the wall, one thickness longer to close the corners', () => {
    const box = wallBox({
      start: { x: 0, z: 0 },
      end: { x: 0, z: 4 },
      thickness: 0.2,
      height: 2.5,
    });
    assert.deepEqual(box.center, { x: 0, z: 2 });
    assert.ok(close(box.length, 4.2));
    assert.ok(close(Math.abs(box.rotationY), Math.PI / 2));
    const corners = wallCorners({
      start: { x: 0, z: 0 },
      end: { x: 0, z: 4 },
      thickness: 0.2,
      height: 2.5,
    });
    assert.ok(close(Math.min(...corners.map((c) => c.x)), -0.1));
    assert.ok(close(Math.max(...corners.map((c) => c.z)), 4.1));
  });

  it('ignores walls that cannot be drawn', () => {
    assert.equal(
      isDrawableWall({
        start: { x: 1, z: 1 },
        end: { x: 1, z: 1 },
        thickness: 0.2,
        height: 2,
      }),
      false
    );
    assert.equal(
      isDrawableWall({
        start: { x: 0, z: 0 },
        end: { x: 1, z: 0 },
        thickness: 0,
        height: 2,
      }),
      false
    );
    assert.equal(isDrawableWall(null), false);
  });

  it('cuts away the walls facing the camera, from its position only', () => {
    const walls = perimeterWalls(kitchen);
    // Camera outside, in front of the kitchen (+z): only the front wall, wherever it looks.
    assert.deepEqual([...wallsToCut(walls, { x: 0, z: 20 })], ['wall-front']);
    // From the front-right corner, both near walls are cut.
    assert.deepEqual([...wallsToCut(walls, { x: 20, z: 20 })].sort(), [
      'wall-front',
      'wall-right',
    ]);
    // A camera inside the kitchen cuts nothing.
    assert.equal(wallsToCut(walls, { x: 1, z: 1 }).size, 0);
  });
});

describe('floor plan and walls', () => {
  it('treats walls as obstacles but not the walls around the floor', () => {
    const element = {
      type: 'decoration',
      model: 'cabinet',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 0.6 },
    };
    const walls = perimeterWalls(kitchen);
    // Flush with the back wall: inside the floor, not on the wall.
    assert.equal(
      placementOf(
        outlineAt(element, { x: 0, z: -3.7 }),
        [],
        kitchen,
        -1,
        walls
      ),
      Placement.OK
    );
    const partition = {
      id: 'p',
      start: { x: 0, z: -2 },
      end: { x: 0, z: 2 },
      thickness: 0.2,
      height: 2,
    };
    assert.equal(
      placementOf(outlineAt(element, { x: 0, z: 0 }), [], kitchen, -1, [
        ...walls,
        partition,
      ]),
      Placement.OVERLAP
    );
    assert.equal(
      wallOutline({
        start: { x: 0, z: 0 },
        end: { x: 0, z: 0 },
        thickness: 0.2,
        height: 1,
      }),
      null
    );
  });
});

describe('assembly line on the plan', () => {
  it('places the line footprint at its position and rotation', () => {
    const straight = lineCorners({
      width: 9,
      length: 1.4,
      position: { x: 0, z: -7.5 },
    });
    assert.deepEqual(straight[0], { x: -4.5, z: -7.5 });
    assert.ok(close(straight[2].z, -6.1));
    // Turned 90 degrees: the line runs along z, towards -x.
    const turned = lineCorners({
      width: 2,
      length: 1,
      position: { x: 0, z: 0 },
      rotationY: 90,
    });
    const xs = turned.map((c) => c.x);
    const zs = turned.map((c) => c.z);
    assert.ok(close(Math.max(...xs) - Math.min(...xs), 1));
    assert.ok(close(Math.max(...zs) - Math.min(...zs), 2));
  });
});

describe('camera quick views (VIS07 limits)', () => {
  const setup = computeCameraSetup(kitchen);
  const polarOf = ({ target, position }) =>
    Math.acos(
      position.y /
        Math.hypot(position.x - target.x, position.y, position.z - target.z)
    );
  const azimuthOf = ({ target, position }) =>
    Math.atan2(position.x - target.x, position.z - target.z);

  it('keeps every quick view inside the polar and azimuth limits', () => {
    for (const view of Object.values(CameraView)) {
      const pose = viewPose(view, setup, { x: 2, z: 1 });
      const polar = polarOf(pose);
      assert.ok(
        polar >= setup.minPolarAngle - 1e-9 &&
          polar <= setup.maxPolarAngle + 1e-9,
        view
      );
      const azimuth = azimuthOf(pose);
      assert.ok(
        azimuth >= setup.minAzimuthAngle - 1e-9 &&
          azimuth <= setup.maxAzimuthAngle + 1e-9,
        view
      );
      assert.equal(pose.target.y, 0, view);
    }
    assert.ok(
      close(polarOf(viewPose(CameraView.TOP, setup)), setup.minPolarAngle, 1e-6)
    );
    assert.ok(
      close(azimuthOf(viewPose(CameraView.LEFT, setup)), -Math.PI / 2, 1e-6)
    );
    assert.deepEqual(viewPose(CameraView.LINE, setup, { x: 2, z: 1 }).target, {
      x: 2,
      y: 0,
      z: 1,
    });
    assert.deepEqual(
      viewPose(CameraView.PERSPECTIVE, setup).position,
      setup.position
    );
  });

  it('frames an object from the side the camera looks from, at its own height', () => {
    const current = {
      position: { x: 0, y: 6, z: 8 },
      target: { x: 0, y: 0, z: 0 },
    };
    const fridge = {
      center: { x: 2, y: 1, z: -1 },
      size: { x: 0.8, y: 2, z: 0.7 },
    };
    const pose = focusPose(current, fridge, setup);
    // Target at the middle of the fridge, not on the floor.
    assert.deepEqual(pose.target, { x: 2, y: 1, z: -1 });
    // Same side as before (camera on +z of the target), looking slightly down.
    assert.ok(pose.position.z > pose.target.z);
    assert.ok(close(pose.position.x, 2, 1e-9));
    const distance = Math.hypot(
      pose.position.x - 2,
      pose.position.y - 1,
      pose.position.z + 1
    );
    assert.ok(
      distance >= setup.minDistance - 1e-9 && distance < 4,
      `fridge distance ${distance}`
    );
    assert.ok(
      polarOf({
        target: pose.target,
        position: { ...pose.position, y: pose.position.y - 1 },
      }) <=
        setup.maxPolarAngle + 1e-9
    );
  });

  it('looks at the front of an object when it is known', () => {
    const current = {
      position: { x: 0, y: 6, z: 8 },
      target: { x: 0, y: 0, z: 0 },
    };
    const fridge = {
      center: { x: -4.5, y: 1, z: 2.4 },
      size: { x: 0.8, y: 2, z: 1 },
    };
    // Turned 90 degrees: its front looks towards +x, so the camera comes from +x.
    const pose = focusPose(current, fridge, setup, 16 / 9, Math.PI / 2);
    assert.ok(pose.position.x > fridge.center.x + 1);
    assert.ok(close(pose.position.z, 2.4, 1e-9));
    // A front beyond the VIS07 azimuth limit is kept inside it.
    const back = focusPose(current, fridge, setup, 16 / 9, Math.PI);
    assert.ok(azimuthOf(back) <= setup.maxAzimuthAngle + 1e-9);
  });

  it('frames a long object so that it fits, not from far away', () => {
    const current = {
      position: { x: 0, y: 6, z: 8 },
      target: { x: 0, y: 0, z: 0 },
    };
    const line = {
      center: { x: 0, y: 1, z: -6.8 },
      size: { x: 9, y: 2, z: 1.4 },
    };
    const pose = focusPose(current, line, setup, 16 / 9);
    const distance = Math.hypot(
      pose.position.x,
      pose.position.y - 1,
      pose.position.z + 6.8
    );
    assert.ok(distance > 5 && distance < 9, `line distance ${distance}`);
  });

  it('keeps a focused target between the floor and the kitchen height', () => {
    const current = {
      position: { x: 0, y: 6, z: 8 },
      target: { x: 0, y: 0, z: 0 },
    };
    const high = { center: { x: 0, y: 10, z: 0 }, size: { x: 1, y: 1, z: 1 } };
    assert.equal(focusPose(current, high, setup).target.y, kitchen.height);
    const { target } = constrainPan(
      { x: 0, y: 2, z: 0 },
      { x: 0, y: 5, z: 5 },
      setup.panBounds
    );
    assert.equal(target.y, 2);
    assert.equal(
      constrainPan({ x: 0, y: -1, z: 0 }, { x: 0, y: 5, z: 5 }, setup.panBounds)
        .target.y,
      0
    );
  });

  it('moves the camera itself to a point of the mini-map, keeping its height and direction', () => {
    const current = {
      position: { x: 0, y: 6, z: 12 },
      target: { x: 0, y: 0, z: 2 },
    };
    const pose = cameraAtPose(current, { x: 3, z: 1 }, setup);
    assert.deepEqual(pose.position, { x: 3, y: 6, z: 1 });
    // The target moved by the same offset, but stays inside the pan bounds.
    assert.equal(pose.target.x, 3);
    assert.ok(pose.target.z >= setup.panBounds.minZ);
    assert.equal(pose.target.y, 0);
  });

  it('eases in and out', () => {
    assert.equal(easeInOut(0), 0);
    assert.equal(easeInOut(1), 1);
    assert.ok(easeInOut(0.25) < 0.25 && easeInOut(0.75) > 0.75);
  });
});

describe('adaptive quality', () => {
  const run = (fps, frames, current) => {
    const sampler = initialSampler();
    let level = current;
    for (let i = 0; i < frames; i += 1)
      level = sampleFrame(sampler, 1 / fps, level);
    return level;
  };

  it('drops to normal when the camera moves slowly and comes back when it is fast', () => {
    assert.equal(run(20, 60, Quality.HIGH), Quality.NORMAL);
    assert.equal(run(60, 45, Quality.NORMAL), Quality.NORMAL); // one fast window is not enough
    assert.equal(run(60, 200, Quality.NORMAL), Quality.HIGH);
  });

  it('does not count idle gaps of the on-demand frame loop as slow frames', () => {
    assert.equal(run(1, 100, Quality.HIGH), Quality.HIGH);
  });

  it('uses the toolbar choice unless it is auto', () => {
    assert.equal(
      effectiveQuality(Quality.AUTO, Quality.NORMAL),
      Quality.NORMAL
    );
    assert.equal(effectiveQuality(Quality.HIGH, Quality.NORMAL), Quality.HIGH);
  });
});
