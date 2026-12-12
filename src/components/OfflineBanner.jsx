import { useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';

const subscribe = (notify) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

/** Says plainly that nothing can be saved right now: Tripzy has no offline queue. */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  return (
    <div role="status">
      {!online && (
        <p className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-900">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          You're offline. What you see may be out of date, and changes can't be saved.
        </p>
      )}
    </div>
  );
}
