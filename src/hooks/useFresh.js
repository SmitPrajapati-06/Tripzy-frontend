import { useEffect, useRef } from 'react';

/** Load on mount, when `key` changes, and when the data was marked stale - once each. */
export function useFresh(load, stale, key = '') {
  const loaded = useRef(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    if (!stale && loaded.current === key) return;
    loaded.current = key;
    loadRef.current();
  }, [stale, key]);
}
