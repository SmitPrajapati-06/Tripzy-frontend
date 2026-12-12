import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  LinkIcon,
  LogIn,
  MapPin,
  PartyPopper,
  RefreshCw,
  ShieldOff,
  UserPlus,
  UserRoundX,
  Users,
  XCircle,
} from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { Button, ButtonLink } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Spinner } from '../components/ui/Spinner';
import { TripCover } from '../components/trips/TripCover';
import { UserAvatar } from '../components/avatar/UserAvatar';
import { RoleBadge } from '../components/members/RoleBadge';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { logoutUser, selectAuthStatus } from '../features/auth/authSlice';
import { selectCurrentUser } from '../features/user/userSlice';
import { acceptInvitation, declineInvitation } from '../features/members/membersSlice';
import { toast } from '../features/notifications/notificationSlice';
import { memberService } from '../services/memberService';
import { pendingInvite } from '../services/pendingInvite';
import { toSerializableError } from '../utils/apiErrors';
import { ROLES } from '../utils/members';
import { formatDate } from '../utils/format';
import { formatDateRange, memberLabel } from '../utils/trips';

function Shell({ children }) {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-surface px-4 py-6 sm:px-8 sm:py-10">
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-brand-200/60 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 -left-20 size-80 rounded-full bg-pink-200/50 blur-3xl" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-lg">
        <div className="mb-6 flex justify-center sm:mb-8">
          <Link to="/" aria-label="Tripzy home">
            <Logo />
          </Link>
        </div>
        <main className="animate-fade-up">{children}</main>
        <p className="mt-8 text-center text-xs text-ink-soft">© {new Date().getFullYear()} Tripzy</p>
      </div>
    </div>
  );
}

function StateCard({ icon: Icon, tone = 'brand', title, children }) {
  const tones = {
    brand: 'bg-brand-100 text-brand-600',
    warn: 'bg-amber-100 text-amber-600',
    bad: 'bg-rose-100 text-rose-600',
    good: 'bg-emerald-100 text-emerald-600',
  };
  return (
    <section className="rounded-[2rem] bg-white p-6 text-center shadow-soft ring-1 ring-brand-100 sm:p-8">
      <span className={`mx-auto mb-4 grid size-14 place-items-center rounded-2xl ${tones[tone]}`}>
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
      <div className="mt-2 space-y-4 text-sm text-ink-soft">{children}</div>
    </section>
  );
}

const CLOSED_STATES = {
  expired: { icon: Hourglass, tone: 'warn', title: 'This invitation has expired', text: 'Ask the trip admin to send you a new invitation.' },
  revoked: { icon: ShieldOff, tone: 'bad', title: 'This invitation was cancelled', text: 'The trip admin revoked it. Ask them for a new one if you still want to join.' },
  used_up: { icon: Users, tone: 'warn', title: 'This link is full', text: 'It has reached its maximum number of uses. Ask the trip admin for a new link.' },
  declined: { icon: XCircle, tone: 'bad', title: 'Invitation declined', text: "You declined this invitation. If you've changed your mind, ask the trip admin to invite you again." },
  accepted: { icon: CheckCircle2, tone: 'good', title: 'Invitation already accepted', text: 'This invitation has already been used.' },
};

const ERROR_TO_STATUS = {
  invitation_expired: 'expired',
  invitation_revoked: 'revoked',
  invitation_used_up: 'used_up',
  invitation_declined: 'declined',
  invitation_already_accepted: 'accepted',
};

function readToken(params) {
  const fromUrl = params.get('token');
  if (pendingInvite.isValid(fromUrl)) {
    pendingInvite.set(fromUrl);
    return fromUrl;
  }
  return pendingInvite.get();
}

export default function InvitationPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const authStatus = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);
  const [token] = useState(() => readToken(params));
  const [state, setState] = useState({ status: token ? 'loading' : 'missing' });
  const [busy, setBusy] = useState(null); // 'accept' | 'decline' | 'switch'
  const inFlight = useRef(false);
  const authResolved = authStatus !== 'idle' && authStatus !== 'checking';
  const signedIn = authStatus === 'authenticated';

  useDocumentTitle(state.preview ? `Join ${state.preview.trip.name}` : 'Trip invitation');

  // Keep the secret token out of the address bar and browser history.
  useEffect(() => {
    if (params.get('token')) window.history.replaceState(window.history.state, '', '/invite');
  }, [params]);

  const load = useCallback(async () => {
    if (!token) return;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const preview = await memberService.preview(token);
      setState({ status: 'ready', preview });
    } catch (error) {
      const err = toSerializableError(error);
      setState({ status: err.status === 404 ? 'invalid' : 'error', error: err });
    }
  }, [token]);

  // (Re)load once the session is known, and whenever the signed-in account changes.
  useEffect(() => {
    if (authResolved) load();
  }, [authResolved, signedIn, user?.id, load]);

  const finish = () => pendingInvite.clear();

  const accept = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('accept');
    const result = await dispatch(acceptInvitation({ token }));
    inFlight.current = false;
    setBusy(null);
    if (acceptInvitation.fulfilled.match(result)) {
      finish();
      dispatch(toast.success(result.payload.message, 'You joined the trip'));
      navigate(`/trips/${result.payload.trip_id}`, { replace: true });
      return;
    }
    const err = result.payload ?? { message: 'Something went wrong. Please try again.' };
    if (ERROR_TO_STATUS[err.code] || err.code === 'already_member') {
      load(); // show the up-to-date state
      if (err.code === 'already_member') dispatch(toast.info(err.message));
    } else {
      setState((s) => ({ ...s, actionError: err }));
    }
  };

  const decline = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('decline');
    const result = await dispatch(declineInvitation({ token }));
    inFlight.current = false;
    setBusy(null);
    if (declineInvitation.fulfilled.match(result)) {
      finish();
      setState({ status: 'declined_now', message: result.payload.message });
    } else {
      setState((s) => ({ ...s, actionError: result.payload ?? { message: 'Something went wrong. Please try again.' } }));
    }
  };

  const switchAccount = async () => {
    setBusy('switch');
    await dispatch(logoutUser());
    setBusy(null);
    navigate('/login', { state: { from: '/invite' } });
  };

  // --- Render -----------------------------------------------------------------------------

  if (state.status === 'missing') {
    return (
      <Shell>
        <StateCard icon={LinkIcon} title="Invitation link missing">
          <p>Open the invitation link from your email or message again. Make sure you copied the whole link.</p>
          <ButtonLink to="/" variant="secondary">Go to Tripzy</ButtonLink>
        </StateCard>
      </Shell>
    );
  }
  if (state.status === 'loading' || !authResolved) {
    return (
      <Shell>
        <div className="grid place-items-center py-24 text-brand-600" role="status">
          <Spinner className="size-8" label="Loading invitation" />
          <p className="mt-3 text-sm text-ink-soft">Opening your invitation…</p>
        </div>
      </Shell>
    );
  }
  if (state.status === 'invalid') {
    return (
      <Shell>
        <StateCard icon={LinkIcon} tone="bad" title="This invitation link isn't valid">
          <p>It may have been mistyped, replaced by a newer link, or the trip no longer exists. Ask the trip admin for a new invitation.</p>
          <ButtonLink to="/" variant="secondary" onClick={finish}>Go to Tripzy</ButtonLink>
        </StateCard>
      </Shell>
    );
  }
  if (state.status === 'error') {
    return (
      <Shell>
        <StateCard icon={RefreshCw} tone="warn" title="We couldn't open this invitation">
          <p>{state.error?.message}</p>
          <Button icon={RefreshCw} onClick={load}>Try again</Button>
        </StateCard>
      </Shell>
    );
  }
  if (state.status === 'declined_now') {
    return (
      <Shell>
        <StateCard icon={UserRoundX} title="Invitation declined">
          <p>{state.message}</p>
          <ButtonLink to="/" variant="secondary">Go to Tripzy</ButtonLink>
        </StateCard>
      </Shell>
    );
  }

  const { preview } = state;
  const { trip } = preview;
  const closed = CLOSED_STATES[preview.status];
  const isEmail = preview.invitation_type === 'email';
  const mismatch = signedIn && isEmail && preview.viewer_email_matches === false;
  const role = ROLES[preview.role];

  return (
    <Shell>
      <article className="overflow-hidden rounded-[2rem] bg-white shadow-soft ring-1 ring-brand-100">
        <div className="relative">
          <TripCover coverId={trip.cover_id} className="h-40 w-full sm:h-48" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-white/80">You're invited to</p>
            <h1 className="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{trip.name}</h1>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <UserAvatar avatarId={preview.invited_by.avatar_id} name={preview.invited_by.full_name} size="sm" />
            <p className="min-w-0 text-sm text-ink">
              <strong className="font-bold">{preview.invited_by.full_name}</strong> invited you to join the crew.
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="flex items-center gap-2 text-ink-soft">
              <MapPin className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
              <dt className="sr-only">Destination</dt>
              <dd className="min-w-0 truncate font-semibold text-ink">{trip.destination}</dd>
            </div>
            <div className="flex items-center gap-2 text-ink-soft">
              <CalendarDays className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
              <dt className="sr-only">Dates</dt>
              <dd className="font-semibold text-ink">{formatDateRange(trip.start_date, trip.end_date)}</dd>
            </div>
            <div className="flex items-center gap-2 text-ink-soft">
              <Users className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
              <dt className="sr-only">Members</dt>
              <dd className="font-semibold text-ink">{memberLabel(trip.member_count)}</dd>
            </div>
            <div className="flex items-center gap-2 text-ink-soft">
              <Clock className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
              <dt className="sr-only">Expires</dt>
              <dd className="font-semibold text-ink">
                {preview.status === 'pending' ? 'Expires' : 'Expired'} {formatDate(preview.expires_at, { day: 'numeric', month: 'short', year: 'numeric' })}
              </dd>
            </div>
          </dl>

          <div className="flex items-start gap-3 rounded-2xl bg-brand-50/70 p-4">
            <RoleBadge role={preview.role} className="shrink-0" />
            <p className="text-sm text-brand-900">
              You'll join as <strong>{role?.label}</strong>: {role?.description.toLowerCase()}.
            </p>
          </div>

          {state.actionError && (
            <Alert variant="error">
              <p>{state.actionError.message}</p>
            </Alert>
          )}

          {preview.already_member ? (
            <Alert variant="success" title="You're already a member of this trip">
              <ButtonLink to={`/trips/${preview.trip_id}`} size="sm" className="mt-2" onClick={finish}>
                Open trip
              </ButtonLink>
            </Alert>
          ) : closed ? (
            <div className="rounded-2xl bg-surface p-4 text-center ring-1 ring-brand-100">
              <closed.icon className="mx-auto mb-2 size-7 text-ink-soft" aria-hidden="true" />
              <p className="font-bold text-ink">{closed.title}</p>
              <p className="mt-1 text-sm text-ink-soft">{closed.text}</p>
            </div>
          ) : !signedIn ? (
            <div className="space-y-3">
              {isEmail && preview.email_hint && (
                <p className="text-sm text-ink-soft">
                  This invitation was sent to <strong className="text-ink">{preview.email_hint}</strong>. Sign in or create an account with that address to accept it.
                </p>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <ButtonLink to="/login" state={{ from: '/invite' }} icon={LogIn} fullWidth>
                  Sign in to accept
                </ButtonLink>
                <ButtonLink to="/register" variant="secondary" icon={UserPlus} fullWidth>
                  Create account
                </ButtonLink>
              </div>
              <p className="text-xs text-ink-soft">
                New here? After creating your account and verifying your email, sign in and open this invitation again
                {isEmail ? ' (or find it on your dashboard)' : ''}.
              </p>
              {isEmail && (
                <Button variant="ghost" size="sm" className="-ml-3" loading={busy === 'decline'} onClick={decline}>
                  Not interested? Decline invitation
                </Button>
              )}
            </div>
          ) : mismatch ? (
            <Alert variant="warning" title="This invitation is for a different account">
              <p>
                It was sent to <strong>{preview.email_hint}</strong>, but you're signed in as <strong>{user?.email}</strong>. Switch to the invited
                account to accept it.
              </p>
              <Button variant="secondary" size="sm" className="mt-3" loading={busy === 'switch'} loadingText="Signing out…" onClick={switchAccount}>
                Switch account
              </Button>
            </Alert>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-ink-soft">
                Signed in as <strong className="text-ink">{user?.email}</strong>
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" fullWidth icon={XCircle} loading={busy === 'decline'} loadingText="Declining…" disabled={Boolean(busy)} onClick={decline}>
                  Decline
                </Button>
                <Button fullWidth icon={PartyPopper} loading={busy === 'accept'} loadingText="Joining…" disabled={Boolean(busy)} onClick={accept}>
                  Accept invitation
                </Button>
              </div>
            </div>
          )}
        </div>
      </article>
    </Shell>
  );
}
