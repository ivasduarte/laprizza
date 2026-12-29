import { useEffect, useImperativeHandle, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, MOUSE, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CAMERA_BLOCKER,
  CAMERA_FOV,
  CONTROL_SPEEDS,
  OBSTACLE_MARGIN,
  constrainPan,
  easeInOut,
  isCameraPositionAllowed,
} from './camera-view.js';
import { readCamera, rememberCamera } from './camera-memory.js';
import { prefersReducedMotion as reducedMotion } from '../../shared/a11y/a11y-store.js';

/** Duration of a quick-view or focus transition (seconds). */
const FLIGHT_SECONDS = 0.7;

/** The obstacle boxes are recomputed at most every BOXES_TTL ms (elements load late). */
const BOXES_TTL = 500;

/**
 * Bounding boxes (expanded by OBSTACLE_MARGIN) of the scene objects marked as camera
 * blockers (the configuration elements).
 */
function createObstacleBoxes(scene) {
  let boxes = [];
  let computedAt = -Infinity;
  return () => {
    const now = performance.now();
    if (now - computedAt < BOXES_TTL) return boxes;
    computedAt = now;
    boxes = [];
    scene.traverse((object) => {
      if (!object.userData?.[CAMERA_BLOCKER]) return;
      const box = new Box3().setFromObject(object);
      if (!box.isEmpty()) boxes.push(box.expandByScalar(OBSTACLE_MARGIN));
    });
    return boxes;
  };
}

function moveTo(controls, view) {
  controls.enableDamping = false;
  controls.update();
  controls.target.set(view.target.x, view.target.y, view.target.z);
  controls.object.position.set(
    view.position.x,
    view.position.y,
    view.position.z
  );
  controls.update();
  controls.enableDamping = !reducedMotion();
}

/**
 * VIS07: mouse control of the PerspectiveCamera.
 * Left drag pans along the floor, right drags orbits around the target, the wheel dollies.
 * All limits come from `setup`; when it changes the controls are rebuilt
 * and the view starts again from the floor centre, or from where the camera was in that same view
 * (`viewKey`, see cameraViewKey), so that a reload does not lose it (WEB10).
 */
export default function CameraControls({
  setup,
  viewKey = null,
  ref,
  onPoseChange,
}) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const flightRef = useRef(null);
  const domElement = useThree((state) => state.gl.domElement);
  const scene = useThree((state) => state.scene);
  const controlsRef = useRef(null);
  const memoryRef = useRef(null);

  useEffect(() => {
    camera.fov = CAMERA_FOV;
    camera.near = setup.near;
    camera.far = setup.far;
    camera.updateProjectionMatrix();

    const controls = new OrbitControls(camera, domElement);
    controls.mouseButtons = {
      LEFT: MOUSE.PAN,
      MIDDLE: MOUSE.DOLLY,
      RIGHT: MOUSE.ROTATE,
    };
    Object.assign(controls, CONTROL_SPEEDS);
    // Reduced motion: the camera stops with the drag, without the inertia glide.
    controls.enableDamping = !reducedMotion();
    controls.screenSpacePanning = false; // pan slides parallel to the floor
    controls.zoomToCursor = false; // the wheel always dollies towards the target
    controls.minDistance = setup.minDistance;
    controls.maxDistance = setup.maxDistance;
    controls.minPolarAngle = setup.minPolarAngle;
    controls.maxPolarAngle = setup.maxPolarAngle;
    controls.minAzimuthAngle = setup.minAzimuthAngle;
    controls.maxAzimuthAngle = setup.maxAzimuthAngle;

    // Last camera position (and target) outside every object, restored when a pan,
    // orbit or dolly would put the camera inside an object or under the floor.
    const obstacleBoxes = createObstacleBoxes(scene);
    const lastAllowed = {
      position: camera.position.clone(),
      target: controls.target.clone(),
    };
    controls.userData = { lastAllowed };

    // Pan limit: "change" is dispatched by update() after the camera has looked at the
    // target, so moving both by the same offset keeps the orientation (no jump).
    const onChange = () => {
      const { target, position, changed } = constrainPan(
        controls.target,
        camera.position,
        setup.panBounds
      );
      if (changed) {
        controls.target.set(target.x, target.y, target.z);
        camera.position.set(position.x, position.y, position.z);
      }

      // VIS07: the camera cannot go through objects.
      if (isCameraPositionAllowed(camera.position, obstacleBoxes())) {
        lastAllowed.position.copy(camera.position);
        lastAllowed.target.copy(controls.target);
        return;
      }
      camera.position.copy(lastAllowed.position);
      controls.target.copy(lastAllowed.target);
      camera.lookAt(controls.target);
    };

    // Right drag orbits: the browser context menu must not open on the canvas.
    const onContextMenu = (event) => event.preventDefault();

    controls.addEventListener('change', onChange);
    // On-demand frame loop: a user drag or wheel asks for a new frame.
    controls.addEventListener('start', invalidate);
    controls.addEventListener('change', invalidate);
    domElement.addEventListener('contextmenu', onContextMenu);
    moveTo(controls, setup);
    // The limits of the controls also apply to the restored position.
    const saved = readCamera(viewKey);
    if (saved) moveTo(controls, saved);
    controlsRef.current = controls;

    const memory = rememberCamera(viewKey, () => ({
      position: camera.position,
      target: controls.target,
    }));
    memoryRef.current = memory;
    controls.addEventListener('change', memory.changed);
    window.addEventListener('pagehide', memory.flush);

    return () => {
      memory.flush();
      memoryRef.current = null;
      window.removeEventListener('pagehide', memory.flush);
      controls.removeEventListener('change', memory.changed);
      controls.removeEventListener('change', onChange);
      controls.removeEventListener('start', invalidate);
      controls.removeEventListener('change', invalidate);
      domElement.removeEventListener('contextmenu', onContextMenu);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, domElement, scene, setup, viewKey, invalidate]);

  // Damping needs one update per frame. A negative priority keeps R3F's own rendering.
  // With the on-demand frame loop, a frame is requested while the camera still moves
  // (damping or a quick-view transition).
  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const flight = flightRef.current;
    if (flight) {
      flight.elapsed += delta;
      const t = easeInOut(Math.min(1, flight.elapsed / flight.duration));
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, t);
      controls.object.position.lerpVectors(
        flight.fromPosition,
        flight.toPosition,
        t
      );
      if (t >= 1) {
        flightRef.current = null;
        controls.userData?.lastAllowed.position.copy(controls.object.position);
        controls.userData?.lastAllowed.target.copy(controls.target);
      }
    }
    const moved = controls.update();
    if (moved || flightRef.current) invalidate();
    onPoseChange?.(controls.object.position, controls.target);
  }, -1);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        const controls = controlsRef.current;
        if (!controls) return;
        flightRef.current = null;
        moveTo(controls, setup);
        memoryRef.current?.forget();
        controls.userData?.lastAllowed.position.copy(controls.object.position);
        controls.userData?.lastAllowed.target.copy(controls.target);
        invalidate();
      },
      /** Smooth move to a pose ({target, position}); a new move replaces a running one. */
      flyTo: (pose, duration = FLIGHT_SECONDS) => {
        const controls = controlsRef.current;
        if (!controls || !pose) return;
        flightRef.current = {
          elapsed: 0,
          duration: reducedMotion() ? 0.001 : duration,
          fromTarget: controls.target.clone(),
          fromPosition: controls.object.position.clone(),
          toTarget: new Vector3(
            pose.target.x,
            pose.target.y ?? 0,
            pose.target.z
          ),
          toPosition: new Vector3(
            pose.position.x,
            pose.position.y,
            pose.position.z
          ),
        };
        invalidate();
      },
      /**
       * Keyboard step ({azimuth, polar, zoom}, see keyboardCameraStep): turns, tilts or zooms
       * around the target. The VIS07 limits still apply (update() clamps the angles and the
       * distance; the "change" listener keeps the camera out of objects).
       */
      nudge: ({ azimuth = 0, polar = 0, zoom = 1 }) => {
        const controls = controlsRef.current;
        if (!controls) return;
        flightRef.current = null;
        const offset = controls.object.position.clone().sub(controls.target);
        const spherical = new Spherical().setFromVector3(offset);
        spherical.theta += azimuth;
        spherical.phi += polar;
        spherical.radius *= zoom;
        spherical.makeSafe();
        controls.object.position
          .copy(controls.target)
          .add(new Vector3().setFromSpherical(spherical));
        controls.update();
        invalidate();
      },
      /** Current pose (copies), e.g. to focus an object keeping the viewing direction. */
      getPose: () => {
        const controls = controlsRef.current;
        if (!controls) return null;
        return {
          position: controls.object.position.clone(),
          target: controls.target.clone(),
          aspect: controls.object.aspect,
        };
      },
    }),
    [setup, invalidate]
  );

  return null;
}
