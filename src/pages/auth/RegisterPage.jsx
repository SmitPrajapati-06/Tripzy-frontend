import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch } from 'react-redux';
import { Mail, Rocket, UserRound } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { TextField } from '../../components/ui/TextField';
import { PasswordField } from '../../components/ui/PasswordField';
import { PasswordStrength } from '../../components/ui/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { authService } from '../../services/authService';
import { toast } from '../../features/notifications/notificationSlice';
import { getErrorCode, getErrorMessage, getFieldErrors } from '../../utils/apiErrors';
import { validateConfirm, validateEmail, validateFullName, validatePassword } from '../../utils/validation';

const validators = {
  fullName: validateFullName,
  email: validateEmail,
  password: validatePassword,
  confirmPassword: (value, all) => validateConfirm(all.password, value),
};

const SERVER_FIELDS = { full_name: 'fullName', confirm_password: 'confirmPassword' };

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const form = useForm({ fullName: '', email: '', password: '', confirmPassword: '' }, validators);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSubmitting(true);
    try {
      const data = await authService.register({
        fullName: form.values.fullName.trim(),
        email: form.values.email.trim(),
        password: form.values.password,
        confirmPassword: form.values.confirmPassword,
      });
      dispatch(toast.success('Account created! Check your inbox to verify your email.'));
      navigate('/check-email', { replace: true, state: { email: data.email, justRegistered: true } });
    } catch (err) {
      const code = getErrorCode(err);
      if (code === 'email_taken') {
        form.setServerErrors({ email: getErrorMessage(err) });
      } else {
        form.setServerErrors(getFieldErrors(err), SERVER_FIELDS);
        setError(getErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AuthHeader icon={Rocket} title="Create your account" subtitle="Split costs with your crew in a few taps." />

      {error && (
        <Alert variant="error" className="mb-5">
          {error}
        </Alert>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField label="Full name" icon={UserRound} autoComplete="name" placeholder="Alex Rivera" autoFocus {...form.bind('fullName')} />
        <TextField
          label="Email address"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          {...form.bind('email')}
        />
        <div>
          <PasswordField
            label="Password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            aria-describedby="register-password-strength"
            {...form.bind('password')}
          />
          <PasswordStrength id="register-password-strength" value={form.values.password} />
        </div>
        <PasswordField label="Confirm password" autoComplete="new-password" placeholder="Type it again" {...form.bind('confirmPassword')} />

        <Button type="submit" size="lg" fullWidth loading={submitting} loadingText="Creating account…" className="!mt-6">
          Create account
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-soft">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
