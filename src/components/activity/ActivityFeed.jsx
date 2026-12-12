import { useId } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowRight, History, RefreshCw, SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { UserAvatar } from '../avatar/UserAvatar';
import { Bone, SectionError } from '../dashboard/Section';
import { MINE, fetchActivity, selectActivity } from '../../features/activity/activitySlice';
import { selectCurrentUser } from '../../features/user/userSlice';
import { useFresh } from '../../hooks/useFresh';
import { ACTIVITY_CATEGORIES, actorName, groupByDay, inlineChanges } from '../../utils/activity';
import { isInAppPath } from '../../utils/notifications';
import { formatDateTime, formatTime } from '../../utils/settlements';

const MAX_INLINE = 3;

export function ChangeLine({ change }) {
  const { label, from, to } = change;
  return (
    <>
      <span className="font-semibold text-ink">{label}:</span>{' '}
      {from !== null && (
        <>
          <span className="sr-only">was </span>
          <span className={to === null ? '' : 'text-ink-soft line-through decoration-ink-soft/40'}>{from}</span>{' '}
        </>
      )}
      {from !== null && to !== null && (
        <>
          <ArrowRight className="inline size-3 text-ink-soft" aria-hidden="true" />
          <span className="sr-only">now </span>{' '}
        </>
      )}
      {to !== null && <span className="font-medium text-ink">{to}</span>}
    </>
  );
}

function Entry({ entry, myId, showTrip, onOpen }) {
  const { label, icon: Icon, badge } = ACTIVITY_CATEGORIES[entry.category];
  const changes = inlineChanges(entry);
  const url = entry.category !== 'trip' || showTrip ? entry.entity.url : null;
  return (
    <li className="relative flex gap-3 rounded-2xl p-2 transition hover:bg-brand-50/60 sm:gap-4 sm:p-3">
      <span className="relative h-fit shrink-0">
        <UserAvatar avatarId={entry.actor?.avatar_id} name={entry.actor?.full_name ?? actorName(entry, myId)} size="sm" ring={false} />
        <span className={`absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full ring-2 ring-white ${badge}`} title={label}>
          <Icon className="size-3" aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(entry.id)}
          className="block w-full rounded-lg pointer-coarse:py-2 text-left text-sm text-ink [overflow-wrap:anywhere] hover:text-brand-700"
        >
          <span className="font-bold">{actorName(entry, myId)}</span> {entry.description}
          <span className="sr-only">. Show details</span>
        </button>
        {changes.length > 0 && (
          <ul className="mt-1.5 space-y-0.5 border-l-2 border-brand-100 pl-3 text-xs [overflow-wrap:anywhere]">
            {changes.slice(0, MAX_INLINE).map((change) => (
              <li key={change.field}>
                <ChangeLine change={change} />
              </li>
            ))}
            {changes.length > MAX_INLINE && <li className="text-ink-soft">and {changes.length - MAX_INLINE} more</li>}
          </ul>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft">
          <time dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>
            {formatTime(entry.created_at)}
          </time>
          {showTrip && entry.trip && <span className="[overflow-wrap:anywhere]">· {entry.trip.name}</span>}
          {entry.entity.deleted && <span>· Deleted since</span>}
          {isInAppPath(url) && (
            <Link to={url} className="font-semibold text-brand-700 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center" aria-label={`Open ${entry.entity.name ?? label.toLowerCase()}`}>
              Open
            </Link>
          )}
        </p>
      </div>
    </li>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4" role="status">
      <span className="sr-only">Loading activity…</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex gap-4 p-2">
          <Bone className="size-10 shrink-0 !rounded-full" />
          <Bone className="h-12 flex-1" />
        </div>
      ))}
    </div>
  );
}

/** A day-by-day timeline. `query` decides what's in it; the server filters, sorts and pages. */
export function ActivityFeed({ scope, query, filtered, onClear, onOpen }) {
  const dispatch = useDispatch();
  const headingId = useId();
  const me = useSelector(selectCurrentUser);
  const list = useSelector(selectActivity(scope, query));
  const load = () => dispatch(fetchActivity({ scope, query }));
  useFresh(load, list.stale, JSON.stringify([scope, query]));

  if (!list.items.length) {
    if (list.status === 'failed') return <SectionError what="the activity" error={list.error} onRetry={load} />;
    if (list.status !== 'succeeded') return <Skeleton />;
    return filtered ? (
      <EmptyState icon={SearchX} title="Nothing matches" description="No activity matches these filters.">
        <Button variant="secondary" size="sm" onClick={onClear}>
          Clear filters
        </Button>
      </EmptyState>
    ) : (
      <EmptyState icon={History} title="No activity yet" description="What people do will be listed here as it happens." />
    );
  }
  return (
    <div>
      {list.status === 'failed' && <SectionError what="the activity" error={list.error} onRetry={load} refresh />}
      <div className="space-y-6">
        {groupByDay(list.items).map((group) => (
          <section key={group.key} aria-labelledby={`${headingId}-${group.key}`}>
            <h3 id={`${headingId}-${group.key}`} className="mb-2 px-2 text-xs font-bold uppercase tracking-wide text-ink-soft sm:px-3">
              {group.label}
            </h3>
            <ol className="space-y-1">
              {group.items.map((entry) => (
                <Entry key={entry.id} entry={entry} myId={me?.id} showTrip={scope === MINE} onOpen={onOpen} />
              ))}
            </ol>
          </section>
        ))}
      </div>
      <p className="sr-only" role="status">
        {list.items.length} entries shown{list.cursor ? '' : ', that is all of them'}
      </p>
      {list.moreError && (
        <p className="mt-4 text-center text-sm text-rose-700" role="alert">
          {list.moreError.message}
        </p>
      )}
      {list.cursor ? (
        <div className="mt-6 text-center">
          <Button
            variant="secondary"
            icon={list.moreError ? RefreshCw : undefined}
            loading={list.loadingMore}
            loadingText="Loading…"
            onClick={() => dispatch(fetchActivity({ scope, query, more: true }))}
          >
            {list.moreError ? 'Try again' : 'Show more'}
          </Button>
        </div>
      ) : (
        <p className="mt-6 text-center text-xs text-ink-soft" aria-hidden="true">
          That’s everything.
        </p>
      )}
    </div>
  );
}
