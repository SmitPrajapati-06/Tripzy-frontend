import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useDispatch } from 'react-redux';
import { LogIn, Mail, Sparkles } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { TextField } from '../../components/ui/TextField';
import { PasswordField } from '../../components/ui/PasswordField';
import { Checkbox } from '../../components/ui/Checkbox';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { loginUser } from '../../features/auth/authSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { authService } from '../../services/authService';
import { pendingInvite } from '../../services/pendingInvite';
import { getErrorMessage } from '../../utils/apiErrors';
import { firstName } from '../../utils/format';
import { required, validateEmail } from '../../utils/validation';

const validators = { email: validateEmail, password: required('Password') };

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const form = useForm({ email: '', password: '' }, validators);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [resending, setResending] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSubmitting(true);
    const result = await dispatch(
      loginUser({ email: form.values.email.trim(), password: form.values.password, rememberMe }),
    );
    setSubmitting(false);
    if (loginUser.fulfilled.match(result)) {
      dispatch(toast.success(`Welcome back, ${firstName(result.payload.user.full_name)}!`));
      const from = location.state?.from;
      // An invitation opened in this tab before signing in takes priority over the dashboard.
      const fallback = pendingInvite.get() ? '/invite' : '/dashboard';
      navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : fallback, {
        replace: true,
      });
    } else {
      setError(result.payload ?? { message: 'Sign in failed. Please try again.' });
      form.setServerErrors(result.payload?.fieldErrors);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      const data = await authService.resendVerification(form.values.email.trim());
      dispatch(toast.success(data.message, 'Check your inbox'));
      navigate('/check-email', { state: { email: form.values.email.trim() } });
    } catch (err) {
      dispatch(toast.error(getErrorMessage(err)));
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <AuthHeader icon={Sparkles} title="Welcome back" subtitle="Sign in to keep your trips and tabs in sync." />

      {error && (
        <Alert
          variant={error.code === 'email_not_verified' ? 'warning' : 'error'}
          title={error.code === 'email_not_verified' ? 'Verify your email first' : undefined}
          className="mb-5"
        >
          <p>{error.message}</p>
          {error.code === 'email_not_verified' && (
            <Button variant="ghost" size="sm" className="-ml-3 mt-1" onClick={resend} loading={resending}>
              Resend verification email
            </Button>
          )}
        </Alert>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField
          label="Email address"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          autoFocus
          {...form.bind('email')}
        />
        <PasswordField label="Password" autoComplete="current-password" placeholder="Your password" {...form.bind('password')} />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Checkbox
            label="Remember me"
            description="Stay signed in for 30 days"
            checked={rememberMe}
            onChange={setRememberMe}
          />
          <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" fullWidth icon={LogIn} loading={submitting} loadingText="Signing in…" className="!mt-6">
          Sign in
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-soft">
        New to Tripzy?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
