export const CAMERA_FOV = 50;

/** Initial polar angle: an elevated three-quarter view of the whole kitchen. */
export const INITIAL_POLAR_ANGLE = (55 * Math.PI) / 180;

/** Never completely vertical to avoid flips. */
export const MIN_POLAR_ANGLE = 0.1;
/** The orbit never makes a full turn. */
export const MAX_AZIMUTH_ANGLE = (3 * Math.PI) / 4;

export const CONTROL_SPEEDS = Object.freeze({
  rotateSpeed: 0.5,
  panSpeed: 0.6,
  zoomSpeed: 1.5,
  dampingFactor: 0.08,
});

const DEFAULT_DIMENSIONS = Object.freeze({ width: 10, length: 10, height: 5 });

const degToRad = (degrees) => (degrees * Math.PI) / 180;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const positiveOr = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export function normalizeDimensions(dimensions) {
  return {
    width: positiveOr(dimensions?.width, DEFAULT_DIMENSIONS.width),
    length: positiveOr(dimensions?.length, DEFAULT_DIMENSIONS.length),
    height: positiveOr(dimensions?.height, DEFAULT_DIMENSIONS.height),
  };
}

export function floorCenter() {
  return { x: 0, y: 0, z: 0 };
}

/**
 * Largest polar angle for which the camera never sees above its own height.
 * It is also below 90º, so the camera always stays above the floor.
 */
export function maxPolarAngleForFov(fovDegrees = CAMERA_FOV) {
  return Math.PI / 2 - degToRad(fovDegrees) / 2;
}

/**
 * Initial view and limits, derived from kitchen dimensions.
 */
export function computeCameraSetup(dimensions, fovDegrees = CAMERA_FOV) {
  const { width, length, height } = normalizeDimensions(dimensions);
  const largestSide = Math.max(width, length);
  const boundingRadius = Math.hypot(width, length, height) / 2;
  const target = floorCenter();

  const maxPolarAngle = maxPolarAngleForFov(fovDegrees);
  const initialPolar = Math.min(INITIAL_POLAR_ANGLE, maxPolarAngle);

  const minDistance = Math.max(1, 0.1 * largestSide);
  const initialDistance = Math.max(
    minDistance,
    largestSide / 2 / Math.tan(degToRad(fovDegrees) / 2)
  );
  const maxDistance = 1.5 * initialDistance;
  const margin = 0.05 * largestSide;

  return {
    target,
    position: {
      x: target.x,
      y: target.y + initialDistance * Math.cos(initialPolar),
      z: target.z + initialDistance * Math.sin(initialPolar),
    },
    minDistance,
    maxDistance,
    minPolarAngle: MIN_POLAR_ANGLE,
    maxPolarAngle,
    minAzimuthAngle: -MAX_AZIMUTH_ANGLE,
    maxAzimuthAngle: MAX_AZIMUTH_ANGLE,
    near: clamp(minDistance / 20, 0.05, 0.5),
    far: maxDistance + 2 * boundingRadius + 2 * margin,
    panBounds: {
      minX: target.x - width / 2 - margin,
      maxX: target.x + width / 2 + margin,
      minZ: target.z - length / 2 - margin,
      maxZ: target.z + length / 2 + margin,
      y: target.y,
      // A focused object keeps its target at its own height (up to the kitchen height).
      minY: target.y,
      maxY: target.y + height,
    },
  };
}

export function constrainPan(target, position, bounds) {
  const clamped = {
    x: clamp(target.x, bounds.minX, bounds.maxX),
    y: clamp(target.y, bounds.minY ?? bounds.y, bounds.maxY ?? bounds.y),
    z: clamp(target.z, bounds.minZ, bounds.maxZ),
  };
  const dx = clamped.x - target.x;
  const dy = clamped.y - target.y;
  const dz = clamped.z - target.z;

  return {
    target: clamped,
    position: { x: position.x + dx, y: position.y + dy, z: position.z + dz },
    changed: dx !== 0 || dy !== 0 || dz !== 0,
  };
}

/** userData flag of the scene objects the camera cannot go through (VIS07). */
export const CAMERA_BLOCKER = 'cameraBlocker';

/** Distance (m) the camera keeps from the objects. */
export const OBSTACLE_MARGIN = 0.25;

/** The camera never goes below this height (m), so it cannot go under the floor. */
export const MIN_CAMERA_HEIGHT = 0.3;

/**
 * Whether the camera may be at `position`: above the minimum height and outside every
 * obstacle box (`{min, max}`, already expanded by the margin).
 */
export function isCameraPositionAllowed(
  position,
  boxes,
  { minHeight = MIN_CAMERA_HEIGHT } = {}
) {
  if (position.y < minHeight) return false;
  return !boxes.some(
    ({ min, max }) =>
      position.x >= min.x &&
      position.x <= max.x &&
      position.y >= min.y &&
      position.y <= max.y &&
      position.z >= min.z &&
      position.z <= max.z
  );
}

/** Quick views of the viewer toolbar (the initial view is "perspective", like Reset). */
export const CameraView = Object.freeze({
  PERSPECTIVE: 'perspective',
  TOP: 'top',
  FRONT: 'front',
  LEFT: 'left',
  RIGHT: 'right',
  LINE: 'line',
});

/** Polar angle of the front and side views (looking slightly down, inside the VIS07 limits). */
const SIDE_POLAR = (65 * Math.PI) / 180;

/**
 * Camera pose from spherical coordinates around a target, with the azimuth measured like
 * OrbitControls (0 = camera on +z, positive towards +x). The target is on the floor unless
 * it has a height.
 */
export function orbitPose(target, distance, polar, azimuth) {
  const y = target.y ?? 0;
  return {
    target: { x: target.x, y, z: target.z },
    position: {
      x: target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      y: y + distance * Math.cos(polar),
      z: target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    },
  };
}

/**
 * Target and position of a quick view, always inside the VIS07 limits of `setup`
 * (polar and azimuth ranges, distance range). `focus` is the floor point of the
 * assembly line, used by the "line" view.
 */
export function viewPose(view, setup, focus = { x: 0, z: 0 }) {
  const start = setup.position;
  const initialDistance = Math.hypot(
    start.x - setup.target.x,
    start.y,
    start.z - setup.target.z
  );
  const side = clamp(SIDE_POLAR, setup.minPolarAngle, setup.maxPolarAngle);
  const centre = setup.target;
  switch (view) {
    case CameraView.TOP:
      return orbitPose(centre, initialDistance, setup.minPolarAngle, 0);
    case CameraView.FRONT:
      return orbitPose(centre, initialDistance, side, 0);
    case CameraView.LEFT:
      return orbitPose(centre, initialDistance, side, -Math.PI / 2);
    case CameraView.RIGHT:
      return orbitPose(centre, initialDistance, side, Math.PI / 2);
    case CameraView.LINE:
      return orbitPose(
        focus,
        clamp(initialDistance * 0.45, setup.minDistance, setup.maxDistance),
        clamp(INITIAL_POLAR_ANGLE, setup.minPolarAngle, setup.maxPolarAngle),
        0
      );
    default:
      return { target: { ...setup.target }, position: { ...setup.position } };
  }
}

/** Angle in (-PI, PI]. */
const normalizeAngle = (angle) => {
  const turned =
    (((angle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return turned - Math.PI;
};

/** Polar angle of a focused object: looking slightly down at it (inside the VIS07 limits). */
const FOCUS_POLAR = (62 * Math.PI) / 180;

/** Room left around a focused object (1 = touching the edges of the view). */
const FOCUS_MARGIN = 1.35;

/**
 * Pose that frames an object: the target at the centre of its box (not on the floor, so a
 * tall object such as a fridge is not seen from above), the camera in front of the object
 * (or on the side it already looks from), slightly above, and at the distance where the whole box fits the
 * view (vertical and horizontal field of view), within the VIS07 limits.
 *
 * @param {{position: object, target: object}} current - current camera pose.
 * @param {{center: {x, y, z}, size: {x, y, z}}} object - world box of the object.
 * @param {object} setup - computeCameraSetup result.
 * @param {number} [aspect] - width / height of the view.
 * @param {number|null} [facing] - azimuth (radians) of the front of the object, if known.
 */
export function focusPose(
  current,
  object,
  setup,
  aspect = 16 / 9,
  facing = null
) {
  const vHalf = degToRad(CAMERA_FOV) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const wide = Math.max(object.size.x, object.size.z);
  const deep = Math.min(object.size.x, object.size.z);
  const fit =
    Math.max(wide / 2 / Math.tan(hHalf), object.size.y / 2 / Math.tan(vHalf)) +
    deep / 2;
  const distance = clamp(
    fit * FOCUS_MARGIN,
    setup.minDistance,
    setup.maxDistance
  );

  // In front of the object when its front is known (objects against a wall are then not
  // hidden by their neighbours), otherwise from where the camera already looks.
  const side =
    facing ??
    Math.atan2(
      current.position.x - current.target.x,
      current.position.z - current.target.z
    );
  const azimuth = clamp(
    normalizeAngle(side),
    setup.minAzimuthAngle,
    setup.maxAzimuthAngle
  );
  const polar = clamp(FOCUS_POLAR, setup.minPolarAngle, setup.maxPolarAngle);
  const target = {
    x: object.center.x,
    y: clamp(
      object.center.y,
      setup.panBounds.minY ?? 0,
      setup.panBounds.maxY ?? 0
    ),
    z: object.center.z,
  };
  return orbitPose(target, distance, polar, azimuth);
}

/**
 * Pose that moves the camera itself over a floor point (a click on the mini-map), keeping
 * its height and the direction it looks in: the target moves by the same offset, kept
 * inside the pan bounds of VIS07.
 *
 * @param {{position: object, target: object}} current - current camera pose.
 * @param {{x: number, z: number}} point - floor point where the camera goes.
 */
export function cameraAtPose(current, point, setup) {
  const bounds = setup.panBounds;
  const dx = current.target.x - current.position.x;
  const dz = current.target.z - current.position.z;
  return {
    target: {
      x: clamp(point.x + dx, bounds.minX, bounds.maxX),
      y: current.target.y,
      z: clamp(point.z + dz, bounds.minZ, bounds.maxZ),
    },
    position: { x: point.x, y: current.position.y, z: point.z },
  };
}

/** Keyboard camera steps: angle per arrow press (radians) and distance factor per +/- press. */
export const KEYBOARD_STEP = Object.freeze({
  angle: Math.PI / 18,
  zoom: 0.85,
});

/**
 * Camera step of a key of the focused 3D view: arrows turn around the target (left/right) or
 * tilt (up/down), + and - zoom, 0 or Home go back to the initial view. Null for any other key,
 * so the key keeps its normal behaviour.
 */
export function keyboardCameraStep(key) {
  const { angle, zoom } = KEYBOARD_STEP;
  switch (key) {
    case 'ArrowLeft':
      return { azimuth: -angle };
    case 'ArrowRight':
      return { azimuth: angle };
    case 'ArrowUp':
      return { polar: -angle };
    case 'ArrowDown':
      return { polar: angle };
    case '+':
    case '=':
      return { zoom };
    case '-':
    case '_':
      return { zoom: 1 / zoom };
    case '0':
    case 'Home':
      return { reset: true };
    default:
      return null;
  }
}

/** Smooth start and end of a camera move (t from 0 to 1). */
export const easeInOut = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
