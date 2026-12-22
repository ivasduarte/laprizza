import { useEffect, useState } from 'react';
import { createKitchenPlayback } from './kitchen-playback.js';

/**
 * One kitchen playback per kitchen configuration and assembly line (VIS08).
 * It is disposed when they change or the component unmounts, so leaving and
 * re-entering the route never multiplies listeners, tweens or loops.
 */
export function useKitchenPlayback(kitchen, assemblyLine) {
  const [playback, setPlayback] = useState(null);

  useEffect(() => {
    if (!kitchen) return undefined;
    const instance = createKitchenPlayback({ kitchen, assemblyLine });
    setPlayback(instance);
    return () => {
      instance.dispose();
      setPlayback(null);
    };
  }, [kitchen, assemblyLine]);

  return playback;
}
