import { useEffect } from 'react';
import { syncScrollRegions } from './scroll-regions.js';

/**
 * Keeps the wide-table scroll containers inside `ref` keyboard-focusable while they scroll:
 * re-checked when the page content changes and when the window is resized or zoomed.
 */
export function useScrollRegions(ref, fallbackLabel) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        syncScrollRegions(root, fallbackLabel)
      );
    };
    schedule();
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [ref, fallbackLabel]);
}
