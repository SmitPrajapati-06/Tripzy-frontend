import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Button, ButtonLink } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { UserAvatar } from '../avatar/UserAvatar';
import { Bone } from '../dashboard/Section';
import { ChangeLine } from './ActivityFeed';
import { activityService } from '../../services/activityService';
import { selectCurrentUser } from '../../features/user/userSlice';
import { ACTIVITY_CATEGORIES, ENTITY_LINKS, activityChanges, actorName } from '../../utils/activity';
import { toSerializableError } from '../../utils/apiErrors';
import { isInAppPath } from '../../utils/notifications';
import { formatDateTime } from '../../utils/settlements';

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-3">
      <dt className="w-24 shrink-0 text-xs font-semibold uppercase tracking-wide text-ink-soft sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function changesTitle(changes) {
  if (changes.every((c) => c.from === null)) return 'Recorded values';
  if (changes.every((c) => c.to === null)) return 'Values at the time';
  return 'What changed';
}

function Details({ entry, myId, onClose }) {
  const { label, icon: Icon, badge } = ACTIVITY_CATEGORIES[entry.category];
  const changes = activityChanges(entry);
  return (
    <>
      <div className="flex items-start gap-3">
        <UserAvatar avatarId={entry.actor?.avatar_id} name={entry.actor?.full_name ?? actorName(entry, myId)} size="sm" ring={false} />
        <p className="min-w-0 text-ink [overflow-wrap:anywhere]">
          <span className="font-bold">{actorName(entry, myId)}</span> {entry.description}
        </p>
      </div>
      <dl className="mt-4 divide-y divide-brand-50">
        <Row label="When">
          <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
        </Row>
        <Row label="Category">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge}`}>
            <Icon className="size-3.5" aria-hidden="true" /> {label}
          </span>
        </Row>
        {entry.trip && <Row label="Trip">{entry.trip.name}</Row>}
        {entry.target && entry.target.id !== entry.actor?.id && <Row label="Person">{entry.target.id === myId ? 'You' : entry.target.full_name}</Row>}
        {entry.invited_email && <Row label="Invited">{entry.invited_email}</Row>}
        {entry.entity.name && entry.category === 'expense' && <Row label="Expense">{entry.entity.name}</Row>}
        {entry.reason && <Row label="Reason">{entry.reason}</Row>}
      </dl>
      {changes.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-bold text-ink">{changesTitle(changes)}</h3>
          <ul className="mt-2 space-y-1.5 rounded-2xl bg-brand-50/60 p-3 text-sm [overflow-wrap:anywhere]">
            {changes.map((change) => (
              <li key={change.field}>
                <ChangeLine change={change} />
              </li>
            ))}
          </ul>
        </>
      )}
      {entry.entity.deleted && <p className="mt-4 text-sm text-ink-soft">This has been deleted since, so it can’t be opened any more.</p>}
      {isInAppPath(entry.entity.url) && (
        <ButtonLink to={entry.entity.url} onClick={onClose} variant="secondary" size="sm" className="mt-5">
          {ENTITY_LINKS[entry.category]}
        </ButtonLink>
      )}
    </>
  );
}

/** One entry, read afresh: the server decides whether it may be seen, and where it leads now. */
export function ActivityDetailsDialog({ id, onClose }) {
  const me = useSelector(selectCurrentUser);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ id: null, entry: null, error: null });

  useEffect(() => {
    if (!id) return undefined;
    let current = true;
    const done = (changes) => current && setResult({ id, entry: null, error: null, ...changes });
    activityService.get(id).then(
      (entry) => done({ entry }),
      (error) => done({ error: toSerializableError(error) }),
    );
    return () => {
      current = false;
    };
  }, [id, attempt]);

  const { entry, error } = result.id === id ? result : {};
  return (
    <Dialog open={Boolean(id)} onClose={onClose} title="Activity details">
      {entry ? (
        <Details entry={entry} myId={me?.id} onClose={onClose} />
      ) : error ? (
        <div role="alert">
          <p className="font-semibold text-ink">
            {[404, 422].includes(error.status) ? 'This entry isn’t available.' : 'The details couldn’t be loaded.'}
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {[404, 422].includes(error.status) ? 'It doesn’t exist, or you no longer have access to its trip.' : error.message}
          </p>
          {![404, 422].includes(error.status) && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => {
                setResult({ id: null, entry: null, error: null });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3" role="status">
          <span className="sr-only">Loading details…</span>
          <Bone className="h-10" />
          <Bone className="h-24" />
        </div>
      )}
    </Dialog>
  );
}
