import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { Surface, WithMaterial } from './scene-materials.jsx';
import { withTexture, WALL_TEXTURE } from './scene-textures.js';
import {
  CUTAWAY_HEIGHT,
  WALL_TILE,
  isDrawableWall,
  wallBox,
  wallsToCut,
} from './kitchen-walls.js';

/** How the walls are shown, like the wall modes of The Sims. */
export const WallMode = Object.freeze({
  UP: 'up',
  CUTAWAY: 'cutaway',
  DOWN: 'down',
});

const BASEBOARD_HEIGHT = 0.1;
const BASEBOARD_DEPTH = 0.015;
const BASEBOARD_COLOR = '#3b2b26';
const WALL_COLOR = '#d9cbb5';

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Material of a wall part: the JSON material (or the default wall texture) with one texture
 * repetition every WALL_TILE metres, so the texture is not stretched over long walls. A
 * `repeat` given in the JSON is kept.
 */
function partMaterial(spec, width, height) {
  const repeat = {
    x: Math.max(0.1, round2(width / WALL_TILE)),
    y: Math.max(0.05, round2(height / WALL_TILE)),
  };
  const textured = withTexture(spec, WALL_TEXTURE, repeat);
  return textured.repeat ? textured : { ...textured, repeat };
}

/** A box part of a wall, from `bottom` to `top` metres high. */
function WallPart({ name, spec, length, thickness, bottom, top }) {
  const height = top - bottom;
  const material = useMemo(
    () => partMaterial(spec, length, height),
    [spec, length, height]
  );
  if (height <= 0) return null;
  return (
    <WithMaterial spec={material} fallbackColor={WALL_COLOR}>
      {(resolved) => (
        <mesh name={name} position={[0, bottom + height / 2, 0]} receiveShadow>
          <boxGeometry args={[length, height, thickness]} />
          <Surface material={resolved} color={WALL_COLOR} />
        </mesh>
      )}
    </WithMaterial>
  );
}

/**
 * One JSON wall: a lower part that always stays (the cutaway height), the upper part that
 * is hidden when the wall is cut away, and a baseboard on both faces.
 */
function SceneWall({ wall, upperRef }) {
  const box = wallBox(wall);
  const stub = Math.min(CUTAWAY_HEIGHT, box.height);
  return (
    <group
      name={`wall-${wall.id}`}
      position={[box.center.x, 0, box.center.z]}
      rotation={[0, box.rotationY, 0]}
    >
      <WallPart
        name={`wall-${wall.id}-base`}
        spec={wall.material}
        length={box.length}
        thickness={box.thickness}
        bottom={0}
        top={stub}
      />
      <group ref={upperRef} name={`wall-${wall.id}-upper`}>
        <WallPart
          name={`wall-${wall.id}-top`}
          spec={wall.material}
          length={box.length}
          thickness={box.thickness}
          bottom={stub}
          top={box.height}
        />
      </group>
      <mesh position={[0, BASEBOARD_HEIGHT / 2, 0]}>
        <boxGeometry
          args={[
            box.length - 0.002,
            BASEBOARD_HEIGHT,
            box.thickness + 2 * BASEBOARD_DEPTH,
          ]}
        />
        <meshStandardMaterial color={BASEBOARD_COLOR} roughness={0.6} />
      </mesh>
    </group>
  );
}

const camera2D = new Vector3();

/**
 * Walls of the kitchen built from the JSON (VIS04). In "cutaway" mode the walls between the
 * camera and the point it looks at keep only their lower part, so the room is always
 * visible from outside, like a dollhouse; "down" lowers every wall and "up" shows them all.
 *
 * @param {{walls: object[], mode: string, getTarget: () => {x: number, z: number}}} props
 */
export default function SceneWalls({
  walls,
  mode = WallMode.CUTAWAY,
  getTarget,
}) {
  const drawable = useMemo(() => (walls ?? []).filter(isDrawableWall), [walls]);
  const uppers = useRef(new Map());
  const camera = useThree((state) => state.camera);

  useFrame(() => {
    let cut = null;
    if (mode === WallMode.CUTAWAY) {
      camera2D.copy(camera.position);
      const target = getTarget?.() ?? { x: 0, z: 0 };
      cut = wallsToCut(drawable, { x: camera2D.x, z: camera2D.z }, target);
    }
    for (const wall of drawable) {
      const upper = uppers.current.get(wall.id);
      if (!upper) continue;
      upper.visible =
        mode === WallMode.UP ||
        (mode === WallMode.CUTAWAY && !cut.has(wall.id));
    }
  });

  return drawable.map((wall, index) => (
    <SceneWall
      key={`${wall.id}-${index}`}
      wall={wall}
      upperRef={(node) => {
        if (node) uppers.current.set(wall.id, node);
        else uppers.current.delete(wall.id);
      }}
    />
  ));
}
