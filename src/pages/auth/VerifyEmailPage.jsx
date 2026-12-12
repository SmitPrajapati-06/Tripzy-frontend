import { Spinner } from '../../components/ui/Spinner';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { BadgeCheck, LinkIcon, MailX, PartyPopper } from 'lucide-react';
import { AuthHeader } from '../../layouts/AuthLayout';
import { ButtonLink } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { ResendVerificationButton } from '../../components/ResendVerificationButton';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { authService } from '../../services/authService';
import { selectIsAuthenticated } from '../../features/auth/authSlice';
import { fetchCurrentUser } from '../../features/user/userSlice';
import { getErrorCode, getErrorMessage } from '../../utils/apiErrors';
import { validateEmail } from '../../utils/validation';

// One request per token, even when React StrictMode mounts the page twice.
const inFlight = new Map();
function verifyOnce(token) {
  if (!inFlight.has(token)) inFlight.set(token, authService.verifyEmail(token));
  return inFlight.get(token);
}

function ResendForm() {
  const [email, setEmail] = useState('');
  const error = email && validateEmail(email);
  return (
    <div className="space-y-3">
      <TextField
        label="Your email address"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={error || undefined}
      />
      <ResendVerificationButton email={error ? '' : email.trim()} variant="primary" />
    </div>
  );
}

export default function VerifyEmailPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get('token'));
  const [state, setState] = useState(token ? { status: 'verifying' } : { status: 'missing' });
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const dispatch = useDispatch();
  useDocumentTitle(state.status === 'success' ? 'Email verified' : 'Verify email');

  useEffect(() => {
    if (!token) return undefined;
    // Remove the secret token from the address bar and browser history.
    setSearchParams({}, { replace: true });
    let active = true;
    verifyOnce(token)
      .then((data) => active && setState({ status: 'success', data }))
      .catch((error) => active && setState({ status: 'error', code: getErrorCode(error), message: getErrorMessage(error) }));
    return () => {
      active = false;
    };
  }, [token, setSearchParams]);

  useEffect(() => {
    if (state.status === 'success' && isAuthenticated) dispatch(fetchCurrentUser());
  }, [state.status, isAuthenticated, dispatch]);

  if (state.status === 'verifying') {
    return (
      <div className="flex flex-col items-center py-10 text-center" role="status" aria-live="polite">
        <span className="mb-5 grid size-16 place-items-center rounded-2xl bg-brand-100 text-brand-600">
          <Spinner className="size-8" />
        </span>
        <h1 className="text-2xl font-extrabold">Verifying your email…</h1>
        <p className="mt-2 text-ink-soft">Hang tight, this only takes a second.</p>
      </div>
    );
  }

  if (state.status === 'success') {
    const changed = state.data.email_changed;
    return (
      <div className="text-center sm:text-left">
        <AuthHeader
          icon={changed ? BadgeCheck : PartyPopper}
          tone="success"
          title={changed ? 'New email confirmed' : "You're verified!"}
          subtitle={
            <>
              {state.data.message}{' '}
              <span className="block pt-1">
                Your account email is <strong className="font-semibold text-ink">{state.data.email}</strong>.
              </span>
            </>
          }
        />
        {isAuthenticated ? (
          <ButtonLink to="/profile" size="lg" fullWidth>
            Back to my profile
          </ButtonLink>
        ) : (
          <ButtonLink to="/login" size="lg" fullWidth>
            Continue to sign in
          </ButtonLink>
        )}
      </div>
    );
  }

  if (state.status === 'missing') {
    return (
      <>
        <AuthHeader
          icon={LinkIcon}
          tone="error"
          title="Verification link missing"
          subtitle="Open the link from your verification email, or request a new one below."
        />
        <ResendForm />
        <ButtonLink to="/login" variant="ghost" fullWidth className="mt-3">
          Back to sign in
        </ButtonLink>
      </>
    );
  }

  // status === 'error'
  const alreadyUsed = state.code === 'token_used';
  return (
    <>
      <AuthHeader
        icon={MailX}
        tone="error"
        title={alreadyUsed ? 'Link already used' : 'Verification failed'}
        subtitle={state.message}
      />
      {alreadyUsed ? (
        <ButtonLink to={isAuthenticated ? '/profile' : '/login'} size="lg" fullWidth>
          {isAuthenticated ? 'Go to my profile' : 'Go to sign in'}
        </ButtonLink>
      ) : (
        <>
          <ResendForm />
          <ButtonLink to="/login" variant="ghost" fullWidth className="mt-3">
            Back to sign in
          </ButtonLink>
        </>
      )}
    </>
  );
}
