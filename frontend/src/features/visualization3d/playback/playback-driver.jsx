import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ViewerEventType } from './kitchen-viewer-api.js';

/**
 * Advances the kitchen playback once per rendered frame (VIS08). The canvas
 * renders on demand, so frames are requested only while playback runs.
 */
export default function PlaybackDriver({ playback }) {
  const invalidate = useThree((state) => state.invalidate);

  // onEvent is a no-op on a disposed playback (StrictMode remount).
  useEffect(
    () =>
      playback.onEvent((event) => {
        if (
          event.type === ViewerEventType.STATUS_CHANGED ||
          event.type === ViewerEventType.PLAN_LOADED
        ) {
          invalidate();
        }
      }),
    [playback, invalidate]
  );

  useFrame((_, delta) => {
    if (playback.frame(delta)) invalidate();
  });

  return null;
}
