import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { LogOut } from 'lucide-react';
import { Dialog } from './ui/Dialog';
import { Button } from './ui/Button';
import { logoutUser } from '../features/auth/authSlice';
import { toast } from '../features/notifications/notificationSlice';

export function LogoutDialog({ open, onClose }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const confirm = async () => {
    setLoading(true);
    await dispatch(logoutUser());
    setLoading(false);
    onClose();
    dispatch(toast.success('You have been signed out. See you on the next trip!'));
    navigate('/login', { replace: true });
  };

  return (
    <Dialog
      open={open}
      onClose={loading ? () => {} : onClose}
      title="Log out of Tripzy?"
      description="You'll need to sign in again to access your account on this device."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading} data-autofocus>
            Stay signed in
          </Button>
          <Button variant="dangerSolid" icon={LogOut} onClick={confirm} loading={loading} loadingText="Signing out…">
            Log out
          </Button>
        </>
      }
    />
  );
}
