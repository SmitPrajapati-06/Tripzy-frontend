import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowRight, UserPlus, Users } from 'lucide-react';
import { Card, CardHeader } from '../ui/Card';
import { ButtonLink } from '../ui/Button';
import { UserAvatar } from '../avatar/UserAvatar';
import { PersonRowsSkeleton } from '../skeletons';
import { RoleBadge } from './RoleBadge';
import { fetchMemberList, selectMemberList } from '../../features/members/membersSlice';
import { MEMBER_PERMISSIONS } from '../../utils/members';
import { can, memberLabel } from '../../utils/trips';

const SHOWN = 5;

/** Overview card: member count, a few avatars, and shortcuts to the Members tab. */
export function MembersPreview({ trip }) {
  const dispatch = useDispatch();
  const list = useSelector(selectMemberList(trip.id, 'members'));
  useEffect(() => {
    dispatch(fetchMemberList({ tripId: trip.id, kind: 'members' }));
  }, [dispatch, trip.id, list.stale]);

  const shown = list.items.slice(0, SHOWN);
  const extra = Math.max((list.total || trip.member_count) - shown.length, 0);
  const canInvite = can(trip, MEMBER_PERMISSIONS.invite) && trip.status !== 'archived';

  return (
    <Card>
      <CardHeader icon={Users} title="Members" description={memberLabel(list.counts?.total ?? trip.member_count)} />
      {shown.length > 0 ? (
        <ul className="mb-5 space-y-2.5" aria-label="Some trip members">
          {shown.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <UserAvatar avatarId={m.user.avatar_id} name={m.user.full_name} size="xs" ring={false} crown={m.role === 'admin'} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {m.user.full_name}
                {m.is_me && <span className="ml-1 font-normal text-ink-soft">(you)</span>}
              </span>
              <RoleBadge role={m.role} />
            </li>
          ))}
          {extra > 0 && <li className="text-sm text-ink-soft">+{extra} more</li>}
        </ul>
      ) : (
        list.status === 'loading' && (
          <div className="tz-delayed mb-5" role="status" aria-label="Loading members">
            <PersonRowsSkeleton rows={2} />
          </div>
        )
      )}
      <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
        <ButtonLink to="members" variant="secondary" size="sm" className="sm:flex-1 lg:flex-none xl:flex-1">
          View all members <ArrowRight className="inline size-4" aria-hidden="true" />
        </ButtonLink>
        {canInvite && (
          <ButtonLink to="members" state={{ invite: true }} size="sm" icon={UserPlus} className="sm:flex-1 lg:flex-none xl:flex-1">
            Invite members
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
