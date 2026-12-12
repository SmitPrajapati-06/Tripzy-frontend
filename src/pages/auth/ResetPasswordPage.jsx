import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, LinkIcon, LockKeyhole } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { PasswordField } from '../../components/ui/PasswordField';
import { PasswordStrength } from '../../components/ui/PasswordStrength';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { authService } from '../../services/authService';
import { selectIsAuthenticated, sessionExpired } from '../../features/auth/authSlice';
import { getErrorCode, getErrorMessage, getFieldErrors } from '../../utils/apiErrors';
import { validateConfirm, validatePassword } from '../../utils/validation';

const validators = {
  newPassword: validatePassword,
  confirmPassword: (value, all) => validateConfirm(all.newPassword, value),
};

export default function ResetPasswordPage() {
  useDocumentTitle('Reset password');
  const [searchParams, setSearchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get('token'));
  const form = useForm({ newPassword: '', confirmPassword: '' }, validators);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const dispatch = useDispatch();

  useEffect(() => {
    // Keep the secret token out of the address bar and history.
    if (token) setSearchParams({}, { replace: true });
  }, [token, setSearchParams]);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSubmitting(true);
    try {
      await authService.resetPassword({ token, ...form.values });
      // The backend signs out every device, including this one.
      if (isAuthenticated) dispatch(sessionExpired());
      setDone(true);
    } catch (err) {
      form.setServerErrors(getFieldErrors(err), { new_password: 'newPassword', confirm_password: 'confirmPassword' });
      setError({ code: getErrorCode(err), message: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <>
        <AuthHeader
          icon={LinkIcon}
          tone="error"
          title="Reset link missing"
          subtitle="Open the link from your password reset email, or request a new one."
        />
        <ButtonLink to="/forgot-password" size="lg" fullWidth>
          Request a new link
        </ButtonLink>
      </>
    );
  }

  if (done) {
    return (
      <>
        <AuthHeader
          icon={CheckCircle2}
          tone="success"
          title="Password updated"
          subtitle="Your password has been reset and every device was signed out. Sign in with your new password."
        />
        <ButtonLink to="/login" size="lg" fullWidth>
          Sign in
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <AuthHeader icon={LockKeyhole} title="Set a new password" subtitle="Pick something strong you haven't used before." />
      {error && (
        <Alert variant="error" className="mb-5">
          <p>{error.message}</p>
          {error.code === 'invalid_or_expired_token' && (
            <ButtonLink to="/forgot-password" variant="ghost" size="sm" className="-ml-3 mt-1">
              Request a new link
            </ButtonLink>
          )}
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div>
          <PasswordField
            label="New password"
            autoComplete="new-password"
            autoFocus
            aria-describedby="reset-password-strength"
            {...form.bind('newPassword')}
          />
          <PasswordStrength id="reset-password-strength" value={form.values.newPassword} />
        </div>
        <PasswordField label="Confirm new password" autoComplete="new-password" {...form.bind('confirmPassword')} />
        <Button type="submit" size="lg" fullWidth loading={submitting} loadingText="Updating password…" className="!mt-6">
          Reset password
        </Button>
      </form>
    </>
  );
}
