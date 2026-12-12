import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { PasswordField } from '../../components/ui/PasswordField';
import { PasswordStrength } from '../../components/ui/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { PageHeader } from './ProfileHeader';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { changePassword } from '../../features/user/userSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { required, validateConfirm, validatePassword } from '../../utils/validation';

const validators = {
  currentPassword: required('Current password'),
  newPassword: (value, all) =>
    validatePassword(value) || (value && value === all.currentPassword ? 'New password must be different from the current one' : null),
  confirmPassword: (value, all) => validateConfirm(all.newPassword, value),
};

export default function ChangePasswordPage() {
  useDocumentTitle('Change password');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const form = useForm({ currentPassword: '', newPassword: '', confirmPassword: '' }, validators);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSaving(true);
    const result = await dispatch(changePassword(form.values));
    setSaving(false);
    if (changePassword.fulfilled.match(result)) {
      form.reset();
      dispatch(toast.success('Password changed. Other devices have been signed out.'));
      navigate('/profile');
      return;
    }
    const { code, message, fieldErrors } = result.payload ?? {};
    if (code === 'invalid_current_password') form.setServerErrors({ currentPassword: message });
    else {
      form.setServerErrors(fieldErrors, {
        current_password: 'currentPassword',
        new_password: 'newPassword',
        confirm_password: 'confirmPassword',
      });
      setError(message ?? 'Could not change your password.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <PageHeader title="Change password" description="Use a strong password you don't use anywhere else." backTo="/profile" />
      <Card>
        <CardHeader icon={KeyRound} title="Update your password" description="You'll stay signed in here; all other devices will be signed out." />
        {error && (
          <Alert variant="error" className="mb-5">
            {error}
          </Alert>
        )}
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <PasswordField label="Current password" autoComplete="current-password" {...form.bind('currentPassword')} />
          <div>
            <PasswordField label="New password" autoComplete="new-password" aria-describedby="change-password-strength" {...form.bind('newPassword')} />
            <PasswordStrength id="change-password-strength" value={form.values.newPassword} />
          </div>
          <PasswordField label="Confirm new password" autoComplete="new-password" {...form.bind('confirmPassword')} />
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate('/profile')} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" icon={ShieldCheck} loading={saving} loadingText="Updating…">
              Update password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
