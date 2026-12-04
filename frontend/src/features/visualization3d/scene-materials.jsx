import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import {
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
} from 'three';

/**
 * Materials of the 3D objects (VIS04). The material of each object comes from the back
 * end as JSON (`element.material`, `content.floor.material`):
 *   { color, colorMap, roughnessMap, bumpMap, normalMap, roughness, metalness, repeat }
 * The viewer may add `offset` ({ x, y }, in texture repetitions) to line up the textures of
 * the parts of one surface (e.g. the two parts of a wall); it is not part of the JSON.
 *
 * Performance:
 * - textures are only loaded when the JSON references them (1k JPGs from public/textures);
 * - each file is downloaded once and cached by URL (textureCache); the per-object copies
 *   needed for `repeat` share the same image source, so it is uploaded to the GPU once;
 * - materials and texture copies are disposed when the object leaves the scene;
 * - while textures load, the object is drawn with its plain material (no empty frame).
 *
 * A texture that cannot be loaded never throws: the object keeps its plain material and a
 * warning is logged. (React Three Fiber reports every error thrown while rendering, even
 * one caught by an error boundary, as an uncaught error of the page, so loading with
 * Suspense and an error boundary would still report each missing file as a page error.)
 */

const MAX_ANISOTROPY = 4;

const TEXTURE_SLOTS = {
  colorMap: 'map',
  roughnessMap: 'roughnessMap',
  bumpMap: 'bumpMap',
  normalMap: 'normalMap',
};

const hasTextures = (spec) => Boolean(spec?.colorMap);

/** Plain (untextured) material from the JSON colour and properties. */
function usePlainMaterial(spec, fallbackColor) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: spec?.color ?? fallbackColor,
        roughness: spec?.roughness ?? 1,
        metalness: spec?.metalness ?? 0,
      }),
    [spec?.color, spec?.roughness, spec?.metalness, fallbackColor]
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

const textureLoader = new TextureLoader();

/** url -> Promise<Texture | null>; a failed load is dropped so a later mount retries it. */
const textureCache = new Map();

function loadTexture(url) {
  if (!textureCache.has(url)) {
    const pending = textureLoader.loadAsync(url).catch((error) => {
      textureCache.delete(url);
      console.warn(
        `[VIS04] Texture ${url} could not be loaded; using the plain material.`,
        error
      );
      return null;
    });
    textureCache.set(url, pending);
  }
  return textureCache.get(url);
}

/**
 * Loads the maps of `spec` ({ slot: url }). Returns the loaded textures by slot, or null
 * while they load, when the spec has no textures or when any of them failed.
 */
function useLoadedTextures(spec) {
  const urls = useMemo(
    () =>
      hasTextures(spec)
        ? Object.fromEntries(
            Object.entries(TEXTURE_SLOTS)
              .filter(([property]) => spec[property])
              .map(([property, slot]) => [slot, spec[property]])
          )
        : {},
    [spec]
  );
  const key = JSON.stringify(urls);
  const [loaded, setLoaded] = useState({ key: null, textures: null });

  useEffect(() => {
    const entries = Object.entries(JSON.parse(key));
    if (entries.length === 0) return undefined;
    let cancelled = false;
    Promise.all(entries.map(([, url]) => loadTexture(url))).then((textures) => {
      if (cancelled) return;
      const complete = textures.every(Boolean);
      setLoaded({
        key,
        textures: complete
          ? Object.fromEntries(
              entries.map(([slot], index) => [slot, textures[index]])
            )
          : null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return loaded.key === key ? loaded.textures : null;
}

/** Textured material of `spec`, or null while its textures load or if any failed. */
function useTexturedMaterial(spec) {
  const maxAnisotropy = useThree((state) =>
    state.gl.capabilities.getMaxAnisotropy()
  );
  const loaded = useLoadedTextures(spec);

  const repeatX = spec?.repeat?.x ?? 1;
  const repeatY = spec?.repeat?.y ?? 1;
  const offsetX = spec?.offset?.x ?? 0;
  const offsetY = spec?.offset?.y ?? 0;

  const material = useMemo(() => {
    if (!loaded) return null;
    const textures = {};
    for (const [slot, texture] of Object.entries(loaded)) {
      // Copy so that each object can have its own repeat; the image source is shared.
      const copy = texture.clone();
      copy.wrapS = RepeatWrapping;
      copy.wrapT = RepeatWrapping;
      copy.repeat.set(repeatX, repeatY);
      copy.offset.set(offsetX, offsetY);
      copy.anisotropy = Math.min(MAX_ANISOTROPY, maxAnisotropy);
      if (slot === 'map') copy.colorSpace = SRGBColorSpace;
      copy.needsUpdate = true;
      textures[slot] = copy;
    }
    return new MeshStandardMaterial({
      color: spec.color ?? '#ffffff',
      roughness: spec.roughness ?? 1,
      metalness: spec.metalness ?? 0,
      ...textures,
    });
  }, [
    loaded,
    repeatX,
    repeatY,
    offsetX,
    offsetY,
    maxAnisotropy,
    spec?.color,
    spec?.roughness,
    spec?.metalness,
  ]);

  useEffect(
    () => () => {
      if (!material) return;
      for (const slot of Object.values(TEXTURE_SLOTS))
        material[slot]?.dispose();
      material.dispose();
    },
    [material]
  );

  return material;
}

/**
 * Resolves the material of one object and renders `children(material)`.
 * - no `spec`: `children(null)`, so the model keeps its own default colours;
 * - `spec` without textures: a plain material with its colour and properties;
 * - `spec` with textures: the plain material while loading or on failure, then the
 *   textured material.
 */
export function WithMaterial({ spec, fallbackColor, children }) {
  if (!spec) return children(null);
  return (
    <ResolvedMaterial spec={spec} fallbackColor={fallbackColor}>
      {children}
    </ResolvedMaterial>
  );
}

function ResolvedMaterial({ spec, fallbackColor, children }) {
  const plain = usePlainMaterial(spec, fallbackColor);
  const textured = useTexturedMaterial(spec);
  return children(textured ?? plain);
}

/**
 * Material of a mesh surface: the resolved material when there is one, otherwise the
 * model's own default colour (so models without a JSON material look as before).
 */
export function Surface({ material, color }) {
  return material ? (
    // Shared by several meshes and disposed by its owner (WithMaterial), never per mesh.
    <primitive object={material} attach="material" dispose={null} />
  ) : (
    <meshStandardMaterial color={color} />
  );
}
