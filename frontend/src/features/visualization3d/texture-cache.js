/**
 * Textures shared by the objects of the 3D viewer: each file is loaded once while a viewer is in
 * use. When the last user leaves they are disposed, so leaving the page frees their images (WEB10).
 *
 * @param {{load: (url: string) => Promise<{dispose: () => void}>,
 *   onError?: (url: string, error: Error) => void}} deps
 */
export function createTextureCache({ load, onError }) {
  /** url -> Promise<Texture | null> */
  const textures = new Map();
  let users = 0;

  function clear() {
    for (const pending of textures.values()) {
      pending.then((texture) => texture?.dispose());
    }
    textures.clear();
  }

  return {
    /** The texture, or null when it cannot be loaded; a later call tries a failed one again. */
    load(url) {
      if (!textures.has(url)) {
        const pending = load(url).catch((error) => {
          if (textures.get(url) === pending) textures.delete(url);
          onError?.(url, error);
          return null;
        });
        textures.set(url, pending);
      }
      return textures.get(url);
    },

    /** Keeps the textures until the returned function is called. */
    retain() {
      users += 1;
      let retained = true;
      return () => {
        if (!retained) return;
        retained = false;
        users -= 1;
        // Later, because React StrictMode leaves and returns at once.
        queueMicrotask(() => {
          if (users === 0) clear();
        });
      };
    },
  };
}
