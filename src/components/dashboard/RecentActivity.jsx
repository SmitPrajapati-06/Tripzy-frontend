import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Activity } from 'lucide-react';
import { Card, CardHeader } from '../ui/Card';
import { UserAvatar } from '../avatar/UserAvatar';
import { Shimmer, SkeletonGroup } from '../ui/Skeleton';
import { SectionError } from './Section';
import { fetchActivity, selectDashboard } from '../../features/dashboard/dashboardSlice';
import { useFresh } from '../../hooks/useFresh';
import { timeAgo } from '../../utils/format';
import { describeActivity } from '../../utils/members';
import { isInAppPath } from '../../utils/notifications';

export function RecentActivity() {
  const dispatch = useDispatch();
  const { data, status, error, stale } = useSelector(selectDashboard('activity'));
  const load = () => dispatch(fetchActivity());
  useFresh(load, stale);
  return (
    <Card aria-label="Recent activity">
      <CardHeader icon={Activity} title="Recent activity" description="The latest from your trips." />
      {status === 'failed' && <SectionError what="recent activity" error={error} onRetry={load} refresh={Boolean(data)} />}
      {!data ? (
        status !== 'failed' && (
          <SkeletonGroup label="Loading activity…" className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3" aria-hidden="true">
                <Shimmer className="size-10 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Shimmer className="h-4 w-4/5 rounded-full" />
                  <Shimmer className="h-3 w-2/5 rounded-full" />
                </div>
              </div>
            ))}
          </SkeletonGroup>
        )
      ) : data.items.length ? (
        <ul className="-mx-2 space-y-1">
          {data.items.map((entry) => (
            <li key={entry.id}>
              <Link
                to={isInAppPath(entry.url) ? entry.url : `/trips/${entry.trip.id}`}
                className="flex items-start gap-3 rounded-2xl p-2 transition hover:bg-brand-50/70"
              >
                <UserAvatar avatarId={entry.actor?.avatar_id} name={entry.actor?.full_name ?? '?'} size="sm" ring={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink [overflow-wrap:anywhere]">{describeActivity(entry)}</span>
                  <span className="block truncate text-xs text-ink-soft">
                    {entry.trip.name} · <time dateTime={entry.created_at}>{timeAgo(entry.created_at)}</time>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Nothing yet. Expenses, payments and new members will show up here.</p>
      )}
    </Card>
  );
}
