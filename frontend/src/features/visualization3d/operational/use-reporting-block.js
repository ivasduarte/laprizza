import { useCallback, useSyncExternalStore } from 'react';
import { reportingBlock } from './operational-mode.js';

/** The speed changes without an event of the viewer. */
const CHECK_INTERVAL_MS = 250;

/** Why nothing can be reported now, or null. Renders again only when the answer changes. */
export function useReportingBlock(playback, snapshotId) {
  const subscribe = useCallback(
    (onChange) => {
      const off = playback?.onEvent(onChange);
      const timer = setInterval(onChange, CHECK_INTERVAL_MS);
      return () => {
        off?.();
        clearInterval(timer);
      };
    },
    [playback]
  );
  return useSyncExternalStore(subscribe, () =>
    reportingBlock(playback?.getState(), snapshotId)
  );
}
