import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, KeyRound, Mail, MailCheck } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { TextField } from '../../components/ui/TextField';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { authService } from '../../services/authService';
import { getErrorMessage } from '../../utils/apiErrors';
import { validateEmail } from '../../utils/validation';

const validators = { email: validateEmail };

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const form = useForm({ email: '' }, validators);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSubmitting(true);
    try {
      const data = await authService.forgotPassword(form.values.email.trim());
      setSent({ email: form.values.email.trim(), message: data.message });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <>
        <AuthHeader icon={MailCheck} tone="success" title="Check your email" subtitle={sent.message} />
        <p className="mb-6 rounded-2xl bg-white p-4 text-sm text-ink-soft shadow-soft ring-1 ring-brand-100">
          The reset link expires in 30 minutes and can be used once. Requested a few times? Only the newest link works.
        </p>
        <div className="space-y-3">
          <ButtonLink to="/login" size="lg" fullWidth>
            Back to sign in
          </ButtonLink>
          <Button variant="ghost" fullWidth onClick={() => setSent(null)}>
            Use a different email
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Link to="/login" className="-mt-3 mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-brand-700">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in
      </Link>
      <AuthHeader
        icon={KeyRound}
        title="Forgot your password?"
        subtitle="No stress. Enter the email you signed up with and we'll send you a reset link."
      />
      {error && (
        <Alert variant="error" className="mb-5">
          {error}
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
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
        <Button type="submit" size="lg" fullWidth loading={submitting} loadingText="Sending link…">
          Send reset link
        </Button>
      </form>
    </>
  );
}
