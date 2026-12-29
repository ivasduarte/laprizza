import { useCallback, useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';
import { feedStatus } from './pending-feed.js';

/** The data grows old without any event. */
const CHECK_INTERVAL_MS = 1_000;

/**
 * WEB10: how current the feed is, checked while the page is open. Renders again only when the
 * status changes.
 *
 * @param {{lastSyncAt: number|null, error: object|null}} feed
 * @returns {string|null} A value of FeedStatus.
 */
export function useFeedStatus({ lastSyncAt, error }) {
  const subscribe = useCallback((onChange) => {
    const off = onlineManager.subscribe(onChange);
    const timer = setInterval(onChange, CHECK_INTERVAL_MS);
    return () => {
      off();
      clearInterval(timer);
    };
  }, []);
  return useSyncExternalStore(subscribe, () =>
    feedStatus({
      lastSyncAt,
      error,
      online: onlineManager.isOnline(),
      now: Date.now(),
    })
  );
}
