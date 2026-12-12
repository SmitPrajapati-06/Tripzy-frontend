import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { RefreshCw } from 'lucide-react';
import { Button } from './ui/Button';
import { authService } from '../services/authService';
import { toast } from '../features/notifications/notificationSlice';
import { getErrorMessage } from '../utils/apiErrors';

const COOLDOWN_SECONDS = 60;

export function ResendVerificationButton({ email, initialCooldown = 0, variant = 'secondary', fullWidth = true }) {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    setLoading(true);
    try {
      const data = await authService.resendVerification(email);
      dispatch(toast.success(data.message, 'Verification email requested'));
      setCooldown(COOLDOWN_SECONDS);
    } catch (error) {
      dispatch(toast.error(getErrorMessage(error)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant={variant}
      fullWidth={fullWidth}
      icon={RefreshCw}
      onClick={resend}
      loading={loading}
      loadingText="Sending…"
      disabled={!email || cooldown > 0}
    >
      {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend verification email'}
    </Button>
  );
}
