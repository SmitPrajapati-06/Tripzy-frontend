import { RefreshCw } from 'lucide-react';
import { Shimmer } from '../ui/Skeleton';
import { Button } from '../ui/Button';

/** "Couldn't load" with a retry. With `refresh`, older data is still shown below it. */
export function SectionError({ what, error, onRetry, refresh = false }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-900 ring-1 ring-rose-200" role="alert">
      <div className="min-w-0">
        <p className="font-semibold">{refresh ? `Couldn't refresh ${what}. This may be out of date.` : `We couldn't load ${what}.`}</p>
        {error?.message && <p className="mt-0.5">{error.message}</p>}
      </div>
      <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function Bone({ className }) {
  return <Shimmer className={`rounded-2xl ${className}`} />;
}
