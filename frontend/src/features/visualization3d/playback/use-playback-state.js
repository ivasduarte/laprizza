import { useEffect, useState } from 'react';
import { ViewerEventType } from './kitchen-viewer-api.js';

/** How often (ms) the displayed simulated time is refreshed. */
const REFRESH_INTERVAL = 250;

/** Playback state for the UI: refreshed on status/plan changes and 4x per second. */
export function usePlaybackState(playback) {
  const [state, setState] = useState(() => playback?.getState() ?? null);

  useEffect(() => {
    // A disposed playback is about to be replaced by the hook that owns it.
    if (!playback || playback.disposed) {
      setState(null);
      return undefined;
    }
    const refresh = () => setState(playback.getState());
    refresh();
    const off = playback.onEvent((event) => {
      if (
        event.type === ViewerEventType.STATUS_CHANGED ||
        event.type === ViewerEventType.PLAN_LOADED
      ) {
        refresh();
      }
    });
    const timer = setInterval(refresh, REFRESH_INTERVAL);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [playback]);

  return state;
}
