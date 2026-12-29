import { useEffect } from 'react';
import { TextureLoader } from 'three';
import { createTextureCache } from './texture-cache.js';

const textureLoader = new TextureLoader();

export const textureCache = createTextureCache({
  load: (url) => textureLoader.loadAsync(url),
  onError: (url, error) =>
    console.warn(
      `[VIS04] Texture ${url} could not be loaded; using the plain material.`,
      error
    ),
});

/**
 * Keeps the downloaded textures while the component is on the page (WEB10). A page that replaces
 * its viewer uses it too, so the next viewer does not load them again.
 */
export function useSceneTextures() {
  useEffect(() => textureCache.retain(), []);
}
