import { useEffect, useState } from 'react';

/** Whether the element is in full screen, kept in sync with the browser (Esc exits). */
export function useFullscreen(ref) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () =>
      setOn(Boolean(ref.current) && document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [ref]);
  const toggle = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else ref.current?.requestFullscreen?.().catch(() => {});
  };
  return [on, toggle];
}
