import { useOutletContext } from 'react-router';
import { CalendarDays, Clock, FileText, IndianRupee, ShieldCheck, Users } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { UserAvatar } from '../../components/avatar/UserAvatar';
import { MembersPreview } from '../../components/members/MembersPreview';
import { formatDate } from '../../utils/format';
import { formatMoney, formatTripDate, memberLabel, timelineText, tripLengthDays } from '../../utils/trips';

const ROLE_LABEL = { admin: 'Admin', member: 'Member', viewer: 'Viewer' };

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</dt>
        <dd className="mt-0.5 font-semibold text-ink [overflow-wrap:anywhere]">{children}</dd>
      </div>
    </div>
  );
}

export default function TripOverviewPage() {
  const { trip } = useOutletContext();
  const days = tripLengthDays(trip.start_date, trip.end_date);
  const budget = formatMoney(trip.estimated_budget, trip.currency);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Card>
          <CardHeader icon={CalendarDays} title="Trip summary" />
          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Fact icon={CalendarDays} label="Starts">
              {formatTripDate(trip.start_date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
            </Fact>
            <Fact icon={CalendarDays} label="Ends">
              {formatTripDate(trip.end_date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
            </Fact>
            <Fact icon={Clock} label="Duration">
              {days} {days === 1 ? 'day' : 'days'}
            </Fact>
            <Fact icon={Clock} label="Timeline">
              {timelineText(trip)}
            </Fact>
          </dl>
        </Card>
        <Card>
          <CardHeader icon={FileText} title="About this trip" />
          {trip.description ? (
            <p className="whitespace-pre-line leading-relaxed text-ink [overflow-wrap:anywhere]">{trip.description}</p>
          ) : (
            <p className="text-sm text-ink-soft">No description yet.</p>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <dl className="space-y-5">
            <Fact icon={IndianRupee} label="Estimated budget">
              {budget ?? <span className="font-normal text-ink-soft">No budget set</span>}
            </Fact>
            <Fact icon={Users} label="Members">
              {memberLabel(trip.member_count)}
            </Fact>
            <Fact icon={ShieldCheck} label="Your role">
              {ROLE_LABEL[trip.my_role] ?? trip.my_role}
            </Fact>
          </dl>
        </Card>
        <MembersPreview trip={trip} />
        <Card>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-soft">Created by</h2>
          <div className="flex items-center gap-3">
            <UserAvatar avatarId={trip.created_by.avatar_id} name={trip.created_by.full_name} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-bold">{trip.created_by.full_name}</p>
              <p className="text-sm text-ink-soft">on {formatDate(trip.created_at, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
          </div>
          {trip.completed_at && (
            <p className="mt-4 text-sm text-ink-soft">Completed on {formatDate(trip.completed_at, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          )}
          {trip.archived_at && (
            <p className="mt-4 text-sm text-ink-soft">Archived on {formatDate(trip.archived_at, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
