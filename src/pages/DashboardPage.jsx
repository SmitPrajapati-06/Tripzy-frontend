import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router';
import { CalendarDays, CheckCircle2, Palette } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { UserAvatar } from '../components/avatar/UserAvatar';
import { PendingInvitations } from '../components/members/PendingInvitations';
import { DashboardTrips } from '../components/dashboard/DashboardTrips';
import { FinancialOverview } from '../components/dashboard/FinancialOverview';
import { PendingPayments } from '../components/dashboard/PendingPayments';
import { RecentActivity } from '../components/dashboard/RecentActivity';
import { CardSkeleton } from '../components/skeletons';
import { Bone, SectionError } from '../components/dashboard/Section';
import { SummaryCards } from '../components/dashboard/SummaryCards';
import { fetchPendingActions, fetchSummary, selectDashboard } from '../features/dashboard/dashboardSlice';
import { selectMyInvitations } from '../features/members/membersSlice';
import { selectCurrentUser } from '../features/user/userSlice';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useFresh } from '../hooks/useFresh';
import { firstName, formatDate } from '../utils/format';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One sentence from the server's numbers. */
function overviewText({ trips, pending_invitations: invitations, pending_settlements: pending }) {
  const parts = [plural(trips.active, 'active trip'), plural(trips.upcoming, 'upcoming trip')];
  if (invitations) parts.push(plural(invitations, 'invitation'));
  if (pending.to_confirm) parts.push(`${plural(pending.to_confirm, 'payment')} to confirm`);
  return parts.join(' · ');
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard');
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const summary = useSelector(selectDashboard('summary'));
  const actions = useSelector(selectDashboard('actions'));
  const invitations = useSelector(selectMyInvitations).items.length;
  const { hash, key } = useLocation();

  const loadSummary = () => dispatch(fetchSummary());
  const loadActions = () => dispatch(fetchPendingActions());
  useFresh(loadSummary, summary.stale);
  useFresh(loadActions, actions.stale);

  // Links from notifications: /dashboard#invitations
  const actionsReady = Boolean(actions.data);
  useEffect(() => {
    if (['#invitations', '#pending', '#finances'].includes(hash)) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' });
  }, [hash, key, actionsReady, invitations]);

  if (!user) return null;
  const data = summary.data;
  const nothingPending = actions.data && !invitations && !actions.data.confirm_payments.length && !actions.data.awaiting_response.length;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fade-up">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-700 via-brand-600 to-pop-pink p-6 text-white shadow-glow sm:p-10">
        <div className="pointer-events-none absolute -right-10 -top-16 size-64 rounded-full bg-pop-coral/50 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 right-24 size-48 rounded-full bg-pop-sun/30 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <UserAvatar avatarId={user.avatar_id} name={user.full_name} size="lg" className="ring-white/40" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-medium text-white/90">
              <CalendarDays className="size-4" aria-hidden="true" />
              {formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">Welcome back, {firstName(user.full_name)}!</h1>
            <p className="mt-1 text-white/90">Here's what's happening with your trips.</p>
            {data && <p className="mt-2 text-sm font-semibold text-white">{overviewText(data)}</p>}
          </div>
        </div>
      </section>

      <div>
        {summary.status === 'failed' && <SectionError what="your overview" error={summary.error} onRetry={loadSummary} refresh={Boolean(data)} />}
        {(data || summary.status !== 'failed') && <SummaryCards summary={data} />}
      </div>

      <section id="pending" aria-label="Pending actions" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-extrabold">Pending actions</h2>
        {actions.status === 'failed' && <SectionError what="pending payments" error={actions.error} onRetry={loadActions} refresh={Boolean(actions.data)} />}
        <div id="invitations" className="scroll-mt-24">
          <PendingInvitations />
        </div>
        <PendingPayments actions={actions.data} />
        {!actions.data && actions.status !== 'failed' && <Bone className="h-16 rounded-3xl" />}
        {nothingPending && (
          <p className="flex items-center gap-2 rounded-3xl bg-white p-4 text-sm text-ink-soft shadow-soft ring-1 ring-brand-100/70">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-hidden="true" /> Nothing is waiting for you.
          </p>
        )}
      </section>

      {!user.avatar_id && (
        <Card className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-600">
            <Palette className="size-6" aria-hidden="true" />
          </span>
          <div className="flex-1">
            <h2 className="font-bold">Give your profile some personality</h2>
            <p className="text-sm text-ink-soft">Pick an avatar so your crew recognises you instantly.</p>
          </div>
          <Link to="/profile/avatar" className="rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-glow hover:bg-brand-700">
            Choose avatar
          </Link>
        </Card>
      )}

      <DashboardTrips archivedCount={data?.trips.archived ?? 0} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {data ? <FinancialOverview finances={data.finances} consistent={data.balances_consistent} /> : summary.status !== 'failed' && <CardSkeleton rows={4} />}
        <RecentActivity />
      </div>
    </div>
  );
}
