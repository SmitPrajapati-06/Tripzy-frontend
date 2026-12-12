import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from './ui/Button';
import { FullPageMessage } from './FullPageMessage';
import { bootstrapSession } from '../features/auth/authSlice';

/** We couldn't find out whether there is a session: the person may well be signed in. */
export function ServerUnreachable() {
  const dispatch = useDispatch();
  useEffect(() => {
    const retry = () => dispatch(bootstrapSession());
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [dispatch]);

  return (
    <FullPageMessage
      icon={WifiOff}
      title="We can't reach Tripzy"
      actions={
        <Button size="lg" icon={RefreshCw} onClick={() => dispatch(bootstrapSession())}>
          Try again
        </Button>
      }
    >
      Check your connection and try again. You haven't been signed out.
    </FullPageMessage>
  );
}
