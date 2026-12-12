import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { Home, RefreshCw, TriangleAlert } from 'lucide-react';
import { Button, buttonClasses } from '../components/ui/Button';
import { FullPageMessage } from '../components/FullPageMessage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { isOutdatedBuild, reportError } from '../services/errorReporting';

const RELOADED = 'tripzy.reloaded';

/** Reload once for a new version; never loop if that didn't help. */
function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOADED));
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(RELOADED, String(Date.now()));
    window.location.reload();
  } catch {
    // No storage: the button below still works.
  }
}

/** Shown instead of a blank screen when a page crashes or can't be loaded. */
export function RouteError() {
  const error = useRouteError();
  const outdated = isOutdatedBuild(error);
  useDocumentTitle('Something went wrong');

  useEffect(() => {
    if (outdated) reloadOnce();
    else reportError(error);
  }, [error, outdated]);

  return (
    <FullPageMessage
      icon={TriangleAlert}
      title={outdated ? "This page couldn't load" : 'Something went wrong'}
      actions={
        <>
          <Button size="lg" icon={RefreshCw} onClick={() => window.location.reload()}>
            Reload the page
          </Button>
          <a href="/dashboard" className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
            <Home className="size-4" aria-hidden="true" /> Go to the dashboard
          </a>
        </>
      }
    >
      {outdated
        ? 'Tripzy was probably just updated, or your connection dropped. Reload to continue.'
        : "This page ran into a problem. If you were saving something, check that it's there before trying again."}
    </FullPageMessage>
  );
}
