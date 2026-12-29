import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, useGLTF } from '@react-three/drei';
import { ACESFilmicToneMapping, Object3D, Vector3 } from 'three';
import {
  CounterModel,
  ReceivingPlatformModel,
  CrustDispenserModel,
  ConveyorBeltModel,
  RoboticArmModel,
  WoodFiredOvenModel,
} from './assembly-line-models.jsx';
import { KITCHEN_MODELS } from './kitchen-models.jsx';
import { Surface, WithMaterial } from './scene-materials.jsx';
import LightingControls from './lighting-controls.jsx';
import { DEFAULT_LIGHTING } from './lighting-defaults.js';
import CameraControls from './camera-controls.jsx';
import { cameraViewKey } from './camera-memory.js';
import {
  CAMERA_BLOCKER,
  CAMERA_FOV,
  cameraAtPose,
  computeCameraSetup,
  focusPose,
  keyboardCameraStep,
  viewPose,
} from './camera-view.js';
import SceneWalls, { WallMode } from './scene-walls.jsx';
import SceneEnvironment from './scene-environment.jsx';
import { HighlightBox, InfoCard, Selectable } from './scene-selection.jsx';
import { boxOf } from './selection-box.js';
import {
  ViewerContextLost,
  ViewerHelp,
  ViewerLoading,
  ViewerObjectList,
  ViewerSpecialPizza,
  ViewerToolbar,
} from './viewer-overlays.jsx';
import { holdPlayback, watchContext } from './context-loss.js';
import { useFullscreen } from './use-fullscreen.js';
import { lineElementIds, stationDetails } from './station-details.js';
import ViewerMinimap from './viewer-minimap.jsx';
import {
  QUALITY_SETTINGS,
  Quality,
  effectiveQuality,
  initialSampler,
  sampleFrame,
} from './adaptive-quality.js';
import { useElementLabel } from '../kitchen-configuration/floor-plan/use-element-label.js';
import './viewer.css';
import { elementMaterial, floorMaterial } from './scene-textures.js';
import PlaybackDriver from './playback/playback-driver.jsx';
import LineAnimations from './playback/line-animations.jsx';
import PlaybackPanel from './playback/playback-panel.jsx';

function Model({ url, position, rotation, scale }) {
  const { scene } = useGLTF(url);

  return (
    <primitive
      object={scene.clone()}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

const degToRad = (degrees) => (Number(degrees) || 0) * (Math.PI / 180);

const toPosition = (v) => [
  Number(v?.x) || 0,
  Number(v?.y) || 0,
  Number(v?.z) || 0,
];
const toRotation = (v) => [degToRad(v?.x), degToRad(v?.y), degToRad(v?.z)];
const toScale = (v) => [
  Number(v?.x) || 1,
  Number(v?.y) || 1,
  Number(v?.z) || 1,
];

/** VIS07: the camera cannot go through the configuration elements. */
const BLOCKER = Object.freeze({ [CAMERA_BLOCKER]: true });

/** Colour of a JSON material that sets properties but no colour. */
const DEFAULT_SURFACE_COLOR = '#c8c8c8';

const VIS03_MODELS = {
  counter: CounterModel,
  'receiving-platform': ReceivingPlatformModel,
  'crust-dispenser': CrustDispenserModel,
  'robotic-arm': RoboticArmModel,
  'wood-fired-oven': WoodFiredOvenModel,
};

/**
 * A disabled light stays in the scene (so the shaders are not recompiled) and simply
 * emits nothing.
 */
const level = (light) => (light.enabled ? light.intensity : 0);

/**
 * Height of the kitchen spotlight: above the room centre, high enough for the fully lit
 * part of its default cone (cutoff angle minus penumbra) to reach the floor corners, so
 * the whole kitchen gets the same light instead of a bright disc in the middle. Never
 * below the room height.
 */
function kitchenSpotHeight(width, length, height) {
  const { angle, penumbra } = DEFAULT_LIGHTING.spotlight;
  const innerAngle = degToRad(angle * (1 - penumbra));
  const halfDiagonal = Math.hypot(width, length) / 2;
  return Math.max(height * 0.95, halfDiagonal / Math.tan(innerAngle));
}

/**
 * VIS05/VIS06: scene lighting. Positions are fixed in world space and derived only from
 * the kitchen dimensions and the assembly line placement, so the look does not depend
 * on the camera, zoom or angle. Colour, intensity, on/off and spotlight angle/penumbra
 * come from `lighting` (edited through the VIS06 GUI).
 * - ambient + hemisphere (sky and ground colours): base visibility from any angle (no
 *   pitch-black faces);
 * - directional "sun" (shadows): volume and contours for the whole kitchen;
 * - spotlight (shadows) straight above the room centre, covering the whole floor evenly;
 * - spotlight (shadows) over the assembly line: focal light on the line.
 */
function SceneLighting({ width, length, height, lineFocus, lighting }) {
  const spotTarget = useMemo(() => new Object3D(), []);
  const lineTarget = useMemo(() => new Object3D(), []);
  const half = Math.max(width, length) * 0.75; // shadow frustum fitted to the room

  // Light-to-origin distance plus half the floor diagonal, so corners are never cut.
  const sunPos = [width * 0.6, height * 3, length * 0.6];
  const sunFar = Math.hypot(...sunPos) + Math.hypot(width, length) / 2 + 1;

  const spotHeight = kitchenSpotHeight(width, length, height);

  const { ambient, hemisphere, directional, spotlight, lineSpotlight } =
    lighting;

  return (
    <>
      <ambientLight color={ambient.color} intensity={level(ambient)} />
      <hemisphereLight
        color={hemisphere.skyColor}
        groundColor={hemisphere.groundColor}
        intensity={level(hemisphere)}
      />

      <directionalLight
        color={directional.color}
        position={sunPos}
        intensity={level(directional)}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={0.5}
        shadow-camera-far={sunFar}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />

      <primitive object={spotTarget} position={[0, 0, 0]} />
      <spotLight
        color={spotlight.color}
        position={[0, spotHeight, 0]}
        target={spotTarget}
        angle={degToRad(spotlight.angle)}
        penumbra={spotlight.penumbra}
        intensity={level(spotlight)}
        decay={0}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />

      <primitive object={lineTarget} position={lineFocus} />
      <spotLight
        color={lineSpotlight.color}
        position={[lineFocus[0], height * 0.95, lineFocus[2] + 1]}
        target={lineTarget}
        angle={degToRad(lineSpotlight.angle)}
        penumbra={lineSpotlight.penumbra}
        intensity={level(lineSpotlight)}
        decay={0}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
    </>
  );
}

/**
 * Makes every mesh of the group cast/receive shadows. Checked periodically because
 * meshes can be remounted when textures finish loading (VIS04).
 */
function ShadowGroup({ children }) {
  const ref = useRef();
  // Meshes already set up. Kept here, not in userData: some meshes share a frozen userData
  // (BLOCKER), where writing a flag throws on every frame.
  const done = useRef(new WeakSet());
  // Every rendered frame: with the on-demand frame loop, frames are rare and a mesh that
  // was remounted after its textures loaded must not wait for the next 30th frame.
  useFrame(() => {
    if (!ref.current) return;
    ref.current.traverse((o) => {
      if (o.isMesh && !done.current.has(o)) {
        o.castShadow = true;
        o.receiveShadow = true;
        done.current.add(o);
      }
    });
  });

  return <group ref={ref}>{children}</group>;
}

/**
 * One configuration element (kitchen or assembly line). Transforms are relative to the
 * parent: the kitchen origin, or the line origin for assembly line elements.
 */
function SceneElement({ element }) {
  // VIS04: material from the JSON; without a colour map, the texture of the element type.
  // Memoised so the textured material is not rebuilt on every render.
  const spec = useMemo(() => elementMaterial(element), [element]);

  if (!element || !element.position || !element.scale || !element.rotation)
    return null;

  return (
    <WithMaterial spec={spec} fallbackColor={DEFAULT_SURFACE_COLOR}>
      {(material) => (
        <SceneElementModel element={element} material={material} />
      )}
    </WithMaterial>
  );
}

function SceneElementModel({ element, material }) {
  const pos = toPosition(element.position);
  const rot = toRotation(element.rotation);
  const scl = toScale(element.scale);

  // VIS03 assembly line components. The group is named after the element id so that
  // Sprint 3 can find each component (and its named parts) to animate it.
  const Vis03Model = VIS03_MODELS[element.type];
  if (Vis03Model) {
    return (
      <group
        name={element.id}
        position={pos}
        rotation={rot}
        scale={scl}
        userData={BLOCKER}
      >
        <Vis03Model material={material} />
      </group>
    );
  }

  // Kitchen furniture (decoration/tool with a `model`): built at the real size given by
  // the scale, so legs, handles and boards are not stretched.
  const KitchenModel = KITCHEN_MODELS[element.model];
  if (KitchenModel) {
    return (
      <group name={element.id} position={pos} rotation={rot} userData={BLOCKER}>
        <KitchenModel size={scl} material={material} />
      </group>
    );
  }

  // The conveyor length comes from scale.x: slats are added, not stretched.
  if (element.type === 'conveyor-belt') {
    return (
      <group
        name={element.id}
        position={pos}
        rotation={rot}
        scale={[1, scl[1], scl[2]]}
        userData={BLOCKER}
      >
        <ConveyorBeltModel length={scl[0]} material={material} />
      </group>
    );
  }

  // 1. FORNO DE PEDRA PROCEDURAL (US2)
  if (element.type === 'equipment') {
    return (
      <group
        name={element.id}
        position={pos}
        rotation={rot}
        scale={scl}
        userData={BLOCKER}
      >
        {/* Base de pedra */}
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[2, 1, 2]} />
          <Surface material={material} color="#696969" />
        </mesh>
        {/* Cúpula de pedra (Dome) */}
        <mesh position={[0, 1, 0]}>
          <sphereGeometry args={[1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Surface material={material} color="#A9A9A9" />
        </mesh>
      </group>
    );
  }

  // 2. CORREIA TRANSPORTADORA PROCEDURAL (US3)
  if (element.type === 'assembly-line') {
    return (
      <group position={pos} rotation={rot} scale={scl} userData={BLOCKER}>
        {/* Base metálica da estrutura (cinzento metálico) */}
        <mesh position={[0, -0.2, 0]}>
          <boxGeometry args={[1, 0.4, 0.8]} />
          <Surface material={material} color="#708090" />
        </mesh>
        {/* Tapete rolante (borracha escura) */}
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[1, 0.1, 0.9]} />
          <Surface material={material} color="#1C1C1C" />
        </mesh>
      </group>
    );
  }

  // 3. FALLBACK SEGURO
  return (
    <mesh position={pos} rotation={rot} scale={scl} userData={BLOCKER}>
      <boxGeometry args={[1, 1, 1]} />
      <Surface material={material} color="#c8231a" />
    </mesh>
  );
}

/**
 * Assembly line (VIS03) placed in the kitchen by `content.assemblyLine`: a group at the
 * placement position/rotation (degrees, like the elements), with the line elements in
 * the line's local coordinates. Named so Sprint 3 animations can find it in the scene.
 */
function AssemblyLine({
  line,
  playback = null,
  pizzaId = null,
  onPlaybackReady,
}) {
  const elements = line.content?.elements || [];
  return (
    <group
      name={`assembly-line-${line.id}`}
      position={toPosition(line.placement?.position)}
      rotation={toRotation(line.placement?.rotation)}
    >
      {elements.map((element, index) => (
        <SceneElement
          key={element?.id || `line-element-${index}`}
          element={element}
        />
      ))}
      {/* VIS08: crusts and pizzas moving along the line */}
      {playback && (
        <LineAnimations
          playback={playback}
          line={line}
          pizzaId={pizzaId}
          onReady={onPlaybackReady}
        />
      )}
    </group>
  );
}

/** Background of the viewer: the canvas is transparent over this gradient (see viewer.css). */
const FOG_COLOR = '#2b1d1a';

/** How often (ms) the camera pose is sent to the mini-map. */
const POSE_INTERVAL = 120;

const HELP_KEY = 'laprizza.viewer.helpClosed';
const readHelpClosed = () => {
  try {
    return window.localStorage.getItem(HELP_KEY) === '1';
  } catch {
    return false;
  }
};
const storeHelpClosed = () => {
  try {
    window.localStorage.setItem(HELP_KEY, '1');
  } catch {
    // Storage blocked (private mode): the help simply shows again next time.
  }
};

/** Measures the frame rate while the camera moves and reports the level "auto" should use. */
function QualityProbe({ current, onChange }) {
  const sampler = useRef(initialSampler());
  useFrame((_, delta) => {
    const next = sampleFrame(sampler.current, delta, current);
    if (next !== current) onChange(next);
  });
  return null;
}

/** Re-renders once when the lighting changes (on-demand frame loop). */
function InvalidateOn({ value }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [value, invalidate]);
  return null;
}

/** Tells when the WebGL context is lost and restored, and draws again (WEB10). */
function ContextWatch({ onLost, onRestored }) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(
    () =>
      watchContext(canvas, {
        onLost,
        onRestored: () => {
          onRestored();
          // The frame loop runs on demand: without a request nothing is drawn again.
          invalidate();
        },
      }),
    [canvas, invalidate, onLost, onRestored]
  );
  return null;
}

/** VIS09: the special pizza takes the right side, where the help and the lighting open too. */
const closedBy = (panel) => {
  if (panel === 'special') return { help: false, lighting: false };
  return ['help', 'lighting'].includes(panel) ? { special: false } : {};
};

export default function KitchenScene({
  config,
  assemblyLine,
  playback = null,
  mode,
  pizzaId = null,
  specialPizza = null,
  onPlaybackReady,
}) {
  const { t } = useTranslation();
  const labelFor = useElementLabel();
  const containerRef = useRef(null);
  const keysId = useId();

  // WEB10: `canvasRun` replaces the canvas; `restores` renders again what was drawn only once.
  const [contextLost, setContextLost] = useState(false);
  const [canvasRun, setCanvasRun] = useState(0);
  const [restores, setRestores] = useState(0);
  const onContextLost = useCallback(() => setContextLost(true), []);
  const onContextRestored = useCallback(() => {
    setContextLost(false);
    setRestores((count) => count + 1);
  }, []);
  useEffect(
    () => (contextLost && playback ? holdPlayback(playback) : undefined),
    [contextLost, playback]
  );

  // VIS06: light settings edited through the lil-gui panel.
  const [lighting, setLighting] = useState(DEFAULT_LIGHTING);

  // VIS07: exposes reset(), flyTo() and getPose() of the camera controls.
  const cameraControlsRef = useRef(null);

  const [wallMode, setWallMode] = useState(WallMode.CUTAWAY);
  const [qualityChoice, setQualityChoice] = useState(Quality.AUTO);
  const [measuredQuality, setMeasuredQuality] = useState(Quality.HIGH);
  const quality = effectiveQuality(qualityChoice, measuredQuality);
  const settings = QUALITY_SETTINGS[quality];

  const [panels, setPanels] = useState(() => ({
    list: false,
    map: true,
    help: !readHelpClosed(),
    lighting: false, // VIS06 panel starts hidden: the canvas gets the whole viewer
    special: false,
  }));
  const togglePanel = (panel) =>
    setPanels((current) => ({
      ...current,
      ...closedBy(panel),
      [panel]: !current[panel],
    }));
  const [fullscreen, toggleFullscreen] = useFullscreen(containerRef);

  // Selection (hover outline, info card, focus). Objects register themselves by id.
  const objects = useRef(new Map()).current;
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredBox, setHoveredBox] = useState(null);
  const [selectedBox, setSelectedBox] = useState(null);

  // Mini-map: camera pose, throttled.
  const [pose, setPose] = useState(null);
  const lastPose = useRef({ at: 0, timer: null });
  useEffect(() => {
    const pending = lastPose.current;
    return () => clearTimeout(pending.timer);
  }, []);

  const content = config?.content;
  const dimensions = content?.dimensions;

  const safeWidth = Number(dimensions?.width) || 10;
  const safeLength = Number(dimensions?.length) || 10;
  const safeHeight = Number(dimensions?.height) || 5;

  const cameraSetup = useMemo(
    () =>
      computeCameraSetup({
        width: safeWidth,
        length: safeLength,
        height: safeHeight,
      }),
    [safeWidth, safeLength, safeHeight]
  );

  const floorSpec = content?.floor?.material;
  const floorTexture = useMemo(
    () => floorMaterial(floorSpec, { width: safeWidth, length: safeLength }),
    [floorSpec, safeWidth, safeLength]
  );

  const elements = useMemo(() => content?.elements || [], [content]);
  const lineId = assemblyLine ? `line:${assemblyLine.id}` : null;

  // Objects of the list and of the info card: kitchen elements and the assembly line.
  const items = useMemo(() => {
    const list = elements
      .filter((element) => element?.id)
      .map((element) => ({
        id: element.id,
        name: labelFor(element),
        kind: t(`kitchenConfig.viewer.types.${element.type}`, {
          defaultValue: element.type,
        }),
        // Resources mapped to this element and the activities they run (BCK13).
        details: stationDetails(content, [element.id]),
      }));
    if (lineId) {
      list.push({
        id: lineId,
        name: assemblyLine.name,
        kind: t('assemblyLine.viewer.showing'),
        details: stationDetails(content, lineElementIds(assemblyLine)),
      });
    }
    return list;
  }, [elements, lineId, assemblyLine, labelFor, t, content]);
  const infoOf = (id) => items.find((item) => item.id === id) ?? null;

  if (!dimensions) return null;

  // Fixed focus of the line spotlight: the assembly line placement (room center if none).
  const lineFocus = toPosition(assemblyLine?.placement?.position);
  const { position, near, far } = cameraSetup;

  const flyTo = (pose) => cameraControlsRef.current?.flyTo(pose);

  // Azimuth of the front of an object (+z of its model turned by its rotation), if known.
  const facingOf = (id) => {
    const degrees =
      id === lineId
        ? assemblyLine?.placement?.rotation?.y
        : elements.find((element) => element?.id === id)?.rotation?.y;
    return typeof degrees === 'number' ? (degrees * Math.PI) / 180 : null;
  };

  const focusOn = (id) => {
    const box = boxOf(objects.get(id));
    const current = cameraControlsRef.current?.getPose();
    if (!box || !current) return;
    const object = {
      center: box.getCenter(new Vector3()),
      size: box.getSize(new Vector3()),
    };
    flyTo(
      focusPose(current, object, cameraSetup, current.aspect, facingOf(id))
    );
  };

  const select = (id) => {
    const same = id === selectedId;
    setSelectedId(same ? null : id);
    setSelectedBox(same ? null : boxOf(objects.get(id)));
  };

  const chooseFromList = (id) => {
    setSelectedId(id);
    setSelectedBox(boxOf(objects.get(id)));
    focusOn(id);
  };

  const hover = (id) => {
    setHoveredId(id);
    setHoveredBox(id ? boxOf(objects.get(id)) : null);
    const canvas = containerRef.current?.querySelector('canvas');
    if (canvas) canvas.style.cursor = id ? 'pointer' : '';
  };

  const showView = (view) =>
    flyTo(viewPose(view, cameraSetup, { x: lineFocus[0], z: lineFocus[2] }));

  // A click on the mini-map takes the camera there (its dot lands where the click was).
  const pickOnMap = (point) => {
    const current = cameraControlsRef.current?.getPose();
    if (current) flyTo(cameraAtPose(current, point, cameraSetup));
  };

  // Throttled, but the last pose is always sent: with the on-demand frame loop no frame
  // follows the end of a move, so a dropped update would leave the dot behind.
  const onPoseChange = (camera) => {
    if (!panels.map) return;
    // The camera usually stands outside the kitchen: keep its mark on the mini-map edge.
    const limitX = safeWidth / 2 + 0.5;
    const limitZ = safeLength / 2 + 0.5;
    const next = {
      x: Math.max(-limitX, Math.min(limitX, camera.x)),
      z: Math.max(-limitZ, Math.min(limitZ, camera.z)),
    };
    const flush = () => {
      lastPose.current.at = performance.now();
      lastPose.current.timer = null;
      setPose((old) =>
        old &&
        Math.abs(old.x - next.x) < 0.01 &&
        Math.abs(old.z - next.z) < 0.01
          ? old
          : next
      );
    };
    clearTimeout(lastPose.current.timer);
    const wait = POSE_INTERVAL - (performance.now() - lastPose.current.at);
    if (wait <= 0) flush();
    else lastPose.current.timer = setTimeout(flush, wait);
  };
  const selectable = (id, child) => (
    <Selectable
      key={id}
      id={id}
      objects={objects}
      onHover={hover}
      onSelect={select}
      onFocus={focusOn}
    >
      {child}
    </Selectable>
  );

  const selectedInfo = selectedId ? infoOf(selectedId) : null;

  // Keyboard camera (arrows, + / -, 0): only when the view itself has the focus, so the
  // toolbar buttons and panels inside it keep their own keys.
  const onViewerKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = keyboardCameraStep(event.key);
    if (!step) return;
    event.preventDefault();
    if (step.reset) cameraControlsRef.current?.reset();
    else cameraControlsRef.current?.nudge(step);
  };

  return (
    <div
      ref={containerRef}
      className={`viewer${fullscreen ? ' viewer-fullscreen' : ''}`}
      // role="application": screen readers pass the arrow keys to the view.
      role="application"
      tabIndex={0}
      aria-label={t('kitchenConfig.viewer.region')}
      aria-describedby={keysId}
      onKeyDown={onViewerKeyDown}
    >
      <p id={keysId} className="visually-hidden">
        {t('kitchenConfig.viewer.keys')}
      </p>
      <Canvas
        key={canvasRun}
        shadows
        frameloop="demand"
        dpr={settings.dpr}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => {
          // R3F already uses ACES filmic tone mapping and sRGB output; a little more
          // exposure keeps the textures from looking dull.
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.1;
        }}
        onPointerMissed={() => {
          setSelectedId(null);
          setSelectedBox(null);
        }}
        camera={{
          position: [position.x, position.y, position.z],
          fov: CAMERA_FOV,
          near,
          far,
        }}
      >
        {/* Distant fog: depth on large kitchens, matching the background gradient */}
        <fog attach="fog" args={[FOG_COLOR, far * 0.7, far * 1.4]} />
        <InvalidateOn value={lighting} />
        <ContextWatch onLost={onContextLost} onRestored={onContextRestored} />

        {/* VIS05: fixed scene lighting */}
        <SceneLighting
          width={safeWidth}
          length={safeLength}
          height={safeHeight}
          lineFocus={lineFocus}
          lighting={lighting}
        />
        {settings.environment && <SceneEnvironment key={restores} />}

        {/* VIS07: left drag pans, right drag orbits, wheel dollies (limited to the kitchen) */}
        <CameraControls
          ref={cameraControlsRef}
          setup={cameraSetup}
          viewKey={cameraViewKey(config)}
          onPoseChange={onPoseChange}
        />
        {qualityChoice === Quality.AUTO && (
          <QualityProbe
            current={measuredQuality}
            onChange={setMeasuredQuality}
          />
        )}

        {/* Kitchen floor (VIS04: material in content.floor, textured by default) */}
        <WithMaterial spec={floorTexture} fallbackColor="#e6d5bd">
          {(material) => (
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0, 0]}
              receiveShadow
            >
              <planeGeometry args={[safeWidth, safeLength]} />
              <Surface material={material} color="#e6d5bd" />
            </mesh>
          )}
        </WithMaterial>

        {/* Soft contact shadows under the objects (high quality only) */}
        {settings.contactShadows && (
          <ContactShadows
            position={[0, 0.004, 0]}
            width={safeWidth}
            height={safeLength}
            resolution={512}
            far={Math.min(2, safeHeight)}
            blur={2.2}
            opacity={0.55}
            color="#1b0f0c"
          />
        )}

        {/* Kitchen walls from the JSON (VIS04), cut away like in The Sims */}
        <SceneWalls walls={content.walls} mode={wallMode} />

        <Suspense fallback={null}>
          <ShadowGroup>
            {elements.map((element, index) =>
              selectable(
                element?.id || `fallback-id-${index}`,
                <SceneElement element={element} />
              )
            )}

            {assemblyLine &&
              selectable(
                lineId,
                <AssemblyLine
                  line={assemblyLine}
                  playback={playback}
                  pizzaId={pizzaId}
                  onPlaybackReady={onPlaybackReady}
                />
              )}
          </ShadowGroup>
        </Suspense>

        {/* VIS08: pizza assembly-line playback (clock, scheduler, tweens) */}
        {playback && <PlaybackDriver playback={playback} />}

        {hoveredId && hoveredId !== selectedId && (
          <HighlightBox box={hoveredBox} color="#ffffff" />
        )}
        {selectedId && <HighlightBox box={selectedBox} color="#7cf0ff" />}
        {selectedInfo && (
          <InfoCard
            box={selectedBox}
            info={selectedInfo}
            labels={{
              close: t('kitchenConfig.viewer.close'),
              kind: t('kitchenConfig.viewer.kind'),
              size: t('kitchenConfig.viewer.size'),
              position: t('kitchenConfig.viewer.position'),
              focus: t('kitchenConfig.viewer.focus'),
              resources: t('kitchenConfig.viewer.station.resources'),
              steps: t('kitchenConfig.viewer.station.steps'),
              resource: (resource) =>
                t('kitchenConfig.viewer.station.resource', {
                  type: t(
                    `kitchenConfig.viewer.station.types.${resource.type}`,
                    { defaultValue: resource.type }
                  ),
                  count: resource.capacity,
                }),
              available: t('kitchenConfig.viewer.station.available'),
              unavailable: t('kitchenConfig.viewer.station.unavailable'),
              stage: (stage) =>
                t(`kitchenConfig.viewer.station.stages.${stage}`, {
                  defaultValue: stage,
                }),
            }}
            onClose={() => {
              setSelectedId(null);
              setSelectedBox(null);
            }}
            onFocus={() => focusOn(selectedId)}
          />
        )}
      </Canvas>

      <ViewerToolbar
        hasLine={Boolean(assemblyLine)}
        hasSpecialPizza={Boolean(specialPizza)}
        onReset={() => cameraControlsRef.current?.reset()}
        onView={showView}
        wallMode={wallMode}
        onWallMode={setWallMode}
        quality={qualityChoice}
        onQuality={setQualityChoice}
        panels={panels}
        onTogglePanel={togglePanel}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
      />

      {panels.list && (
        <ViewerObjectList
          items={items}
          selectedId={selectedId}
          onChoose={chooseFromList}
          onClose={() => togglePanel('list')}
        />
      )}

      {panels.map && (
        <ViewerMinimap
          content={content}
          line={assemblyLine}
          pose={pose}
          onPick={pickOnMap}
        />
      )}

      {panels.help && (
        <ViewerHelp
          onClose={() => {
            storeHelpClosed();
            togglePanel('help');
          }}
        />
      )}

      {specialPizza && panels.special && (
        <ViewerSpecialPizza onClose={() => togglePanel('special')}>
          {specialPizza}
        </ViewerSpecialPizza>
      )}

      {/* VIS08: playback mode, status, simulation and speed controls */}
      {playback && (
        <PlaybackPanel playback={playback} mode={mode} pizzaId={pizzaId} />
      )}

      <ViewerLoading />

      {contextLost && (
        <ViewerContextLost
          onReload={() => {
            setContextLost(false);
            setCanvasRun((count) => count + 1);
          }}
        />
      )}

      {/* VIS06: lighting controls (lil-gui). Hidden by default, opened from the toolbar. */}
      <LightingControls onChange={setLighting} visible={panels.lighting} />
    </div>
  );
}
