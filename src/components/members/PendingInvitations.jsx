import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { Check, MailOpen, X } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { TripCover } from '../trips/TripCover';
import { RoleBadge } from './RoleBadge';
import {
  acceptMyInvitation,
  declineMyInvitation,
  fetchMyInvitations,
  selectMyInvitations,
} from '../../features/members/membersSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { formatDate } from '../../utils/format';
import { formatDateRange } from '../../utils/trips';

/** Email invitations addressed to the signed-in user. Hidden when there are none. */
export function PendingInvitations() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const mine = useSelector(selectMyInvitations);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    dispatch(fetchMyInvitations());
  }, [dispatch, mine.stale]);

  if (!mine.items.length) return null;

  const act = async (action, inv) => {
    setBusy(`${action}:${inv.id}`);
    const thunk = action === 'accept' ? acceptMyInvitation : declineMyInvitation;
    const result = await dispatch(thunk({ id: inv.id }));
    setBusy(null);
    if (!thunk.fulfilled.match(result)) {
      dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
      dispatch(fetchMyInvitations({ force: true }));
      return;
    }
    if (action === 'accept') {
      dispatch(toast.success(result.payload.message, 'You joined the trip'));
      navigate(`/trips/${result.payload.trip_id}`);
    } else {
      dispatch(toast.info(`Invitation to “${inv.trip.name}” declined.`));
    }
  };

  return (
    <Card aria-labelledby="pending-invitations-title" className="ring-2 ring-brand-300">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-brand-100 text-brand-600">
          <MailOpen className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="pending-invitations-title" className="text-lg font-bold">
            Trip invitations
          </h2>
          <p className="text-sm text-ink-soft">
            {mine.items.length === 1 ? 'Someone wants you on their trip.' : `${mine.items.length} trips want you on board.`}
          </p>
        </div>
      </div>
      <ul className="space-y-3">
        {mine.items.map((inv) => (
          <li key={inv.id} className="flex flex-col gap-3 rounded-2xl bg-surface p-3 ring-1 ring-brand-100 sm:flex-row sm:items-center">
            <TripCover coverId={inv.trip.cover_id} className="h-16 w-full shrink-0 rounded-xl sm:w-24" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-ink">{inv.trip.name}</p>
              <p className="truncate text-xs text-ink-soft">
                {inv.trip.destination} · {formatDateRange(inv.trip.start_date, inv.trip.end_date)}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                <RoleBadge role={inv.role} /> from {inv.invited_by.full_name} · expires {formatDate(inv.expires_at, { day: 'numeric', month: 'short' })}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={X}
                disabled={Boolean(busy)}
                loading={busy === `decline:${inv.id}`}
                onClick={() => act('decline', inv)}
                aria-label={`Decline invitation to ${inv.trip.name}`}
              >
                Decline
              </Button>
              <Button
                size="sm"
                icon={Check}
                disabled={Boolean(busy)}
                loading={busy === `accept:${inv.id}`}
                onClick={() => act('accept', inv)}
                aria-label={`Accept invitation to ${inv.trip.name}`}
              >
                Accept
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
