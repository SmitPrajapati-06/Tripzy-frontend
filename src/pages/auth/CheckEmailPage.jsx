import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Mail, MailCheck } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { TextField } from '../../components/ui/TextField';
import { ButtonLink } from '../../components/ui/Button';
import { ResendVerificationButton } from '../../components/ResendVerificationButton';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { validateEmail } from '../../utils/validation';

/** "Email verification" screen shown after registration (and from login). */
export default function CheckEmailPage() {
  useDocumentTitle('Verify your email');
  const location = useLocation();
  const knownEmail = location.state?.email ?? '';
  const [email, setEmail] = useState(knownEmail);
  const emailError = email && validateEmail(email);

  return (
    <>
      <AuthHeader
        icon={MailCheck}
        title="Check your inbox"
        subtitle={
          knownEmail ? (
            <>
              We sent a verification link to <strong className="font-semibold text-ink">{knownEmail}</strong>. Open it to
              activate your account.
            </>
          ) : (
            'Enter your email and we will send you a fresh verification link.'
          )
        }
      />

      <ol className="mb-6 space-y-3 rounded-3xl bg-white p-5 text-sm shadow-soft ring-1 ring-brand-100">
        {['Open the email from Tripzy', 'Tap “Verify email”', 'Sign in and start planning'].map((step, i) => (
          <li key={step} className="flex items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
              {i + 1}
            </span>
            <span className="text-ink">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mb-5 text-xs text-ink-soft">
        The link expires in 24 hours and works once. Can't find it? Check your spam or promotions folder.
      </p>

      <div className="space-y-3">
        {!knownEmail && (
          <TextField
            label="Email address"
            type="email"
            icon={Mail}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError || undefined}
          />
        )}
        <ResendVerificationButton
          email={emailError ? '' : email.trim()}
          initialCooldown={location.state?.justRegistered ? 30 : 0}
        />
        <ButtonLink to="/login" variant="ghost" fullWidth>
          Back to sign in
        </ButtonLink>
      </div>
      <p className="mt-6 text-center text-sm text-ink-soft">
        Wrong email?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:underline">
          Register again
        </Link>
      </p>
    </>
  );
}
