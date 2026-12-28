import { useEffect, useState } from 'react';
import { createKitchenPlayback } from './kitchen-playback.js';

/**
 * One kitchen playback per kitchen configuration and assembly line (VIS08).
 * It is disposed when they change or the component unmounts, so leaving and
 * re-entering the route never multiplies listeners, tweens or loops. A new
 * `session` also starts a new playback (BCK17: one per mode and Active plan).
 */
export function useKitchenPlayback(kitchen, assemblyLine, session) {
  const [playback, setPlayback] = useState(null);

  useEffect(() => {
    if (!kitchen) return undefined;
    const instance = createKitchenPlayback({ kitchen, assemblyLine });
    setPlayback(instance);
    return () => {
      instance.dispose();
      setPlayback(null);
    };
  }, [kitchen, assemblyLine, session]);

  return playback;
}
