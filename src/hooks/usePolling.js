import { useEffect, useRef } from 'react';

/**
 * Run `refresh` every `intervalMs` while the page is visible, and right away
 * when the tab becomes visible again or the window regains focus. Nothing runs
 * while the tab is hidden. The fallback for (and safety net under) live updates.
 */
export function usePolling(refresh, intervalMs, { enabled = true } = {}) {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    const visible = () => document.visibilityState !== 'hidden';
    const start = () => {
      if (timer === null) timer = setInterval(() => visible() && refreshRef.current(), intervalMs);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (visible()) {
        refreshRef.current();
        start();
      } else {
        stop();
      }
    };
    const onFocus = () => visible() && refreshRef.current();
    if (visible()) start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [intervalMs, enabled]);
}
