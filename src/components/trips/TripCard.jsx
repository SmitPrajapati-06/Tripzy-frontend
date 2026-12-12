import { Link } from 'react-router';
import { CalendarDays, MapPin, Users, Wallet } from 'lucide-react';
import { TripCover } from './TripCover';
import { StatusBadge } from './StatusBadge';
import { UserAvatar } from '../avatar/UserAvatar';
import { formatDateRange, formatMoney, memberLabel, tripLengthDays } from '../../utils/trips';

export function TripCard({ trip }) {
  const days = tripLengthDays(trip.start_date, trip.end_date);
  const budget = formatMoney(trip.estimated_budget, trip.currency);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-brand-100/70 transition hover:-translate-y-0.5 hover:shadow-lg focus-within:ring-2 focus-within:ring-brand-500">
      <div className="relative aspect-[16/9] overflow-hidden">
        <TripCover coverId={trip.cover_id} className="size-full transition duration-500 group-hover:scale-105" />
        <StatusBadge status={trip.status} className="absolute left-3 top-3 shadow-soft" />
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="truncate text-lg font-bold text-ink">
          {/* The stretched link makes the whole card clickable while keeping one tab stop. */}
          <Link to={`/trips/${trip.id}`} className="outline-none after:absolute after:inset-0">
            {trip.name}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-ink-soft">
          <MapPin className="size-4 shrink-0 text-pop-pink" aria-hidden="true" />
          <span className="truncate">{trip.destination}</span>
        </p>
        <p className="mb-4 mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
          <CalendarDays className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
          <span>
            {formatDateRange(trip.start_date, trip.end_date)}
            <span className="text-ink-soft/70"> · {days} {days === 1 ? 'day' : 'days'}</span>
          </span>
        </p>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-brand-50 pt-3">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
            <Wallet className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="truncate">{budget ?? <span className="font-normal text-ink-soft">No budget set</span>}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-xs text-ink-soft">
            <span className="flex items-center gap-1" title={memberLabel(trip.member_count)}>
              <Users className="size-3.5" aria-hidden="true" />
              <span className="sr-only">Members: </span>
              {trip.member_count}
            </span>
            <span title={`Created by ${trip.created_by.full_name}`}>
              <UserAvatar avatarId={trip.created_by.avatar_id} name={trip.created_by.full_name} size="xs" ring={false} />
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}

export function TripGrid({ children }) {
  return <div className="tz-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">{children}</div>;
}
