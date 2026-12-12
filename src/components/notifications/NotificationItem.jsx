import { Check, ChevronRight, X } from 'lucide-react';
import { Shimmer } from '../ui/Skeleton';
import { UserAvatar } from '../avatar/UserAvatar';
import { NOTIFICATION_CATEGORIES } from '../../utils/notifications';
import { formatDateTime } from '../../utils/settlements';
import { timeAgo } from '../../utils/format';

export function NotificationItem({ notification: n, onOpen, onRead, onDismiss }) {
  const { icon: Icon, badge, label } = NOTIFICATION_CATEGORIES[n.category] ?? NOTIFICATION_CATEGORIES.system;
  return (
    <li className={`relative flex items-start gap-1 rounded-2xl p-1 transition ${n.is_read ? 'hover:bg-brand-50/50' : 'bg-brand-50/80 hover:bg-brand-50'}`}>
      <button type="button" onClick={() => onOpen(n)} className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-2 text-left">
        <span className="relative shrink-0">
          {n.actor ? (
            <UserAvatar avatarId={n.actor.avatar_id} name={n.actor.full_name} size="sm" ring={false} />
          ) : (
            <span className={`grid size-10 place-items-center rounded-full ${badge}`}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
          )}
          {n.actor && (
            <span className={`absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full ring-2 ring-white ${badge}`}>
              <Icon className="size-3" aria-hidden="true" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm text-ink [overflow-wrap:anywhere] ${n.is_read ? 'font-medium' : 'font-bold'}`}>
            {!n.is_read && <span className="sr-only">Unread: </span>}
            {n.title}
          </span>
          <span className="mt-0.5 block text-sm text-ink-soft [overflow-wrap:anywhere]">{n.message}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
            <span className="font-semibold">{label}</span>
            {n.trip && <span className="max-w-full truncate">· {n.trip.name}</span>}
            <time dateTime={n.created_at} title={formatDateTime(n.created_at)}>
              · {timeAgo(n.created_at)}
            </time>
          </span>
          {n.action && (
            <span
              className={`mt-2 inline-flex items-center gap-1 text-xs font-bold ${
                n.action.kind === 'open' ? 'text-brand-700' : 'rounded-full bg-brand-600 px-3 py-1.5 text-white'
              }`}
            >
              {n.action.label} <ChevronRight className="size-3.5" aria-hidden="true" />
            </span>
          )}
        </span>
      </button>
      <span className="flex shrink-0 flex-col items-center pt-1">
        {!n.is_read && (
          <button
            type="button"
            onClick={() => onRead(n)}
            aria-label={`Mark as read: ${n.title}`}
            title="Mark as read"
            className="grid size-8 place-items-center rounded-full text-brand-600 hover:bg-white"
          >
            <Check className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onDismiss(n)}
          aria-label={`Dismiss: ${n.title}`}
          title="Dismiss"
          className="grid size-8 place-items-center rounded-full text-ink-soft hover:bg-white hover:text-rose-600"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

export function NotificationSkeleton({ rows = 4 }) {
  return (
    <div className="tz-delayed space-y-3 p-2" role="status">
      <span className="sr-only">Loading notifications…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3" aria-hidden="true">
          <Shimmer className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2 py-1">
            <Shimmer className="h-4 w-3/4 rounded-full" />
            <Shimmer className="h-3 w-1/2 rounded-full" />
          </div>
          <Shimmer className="mt-2 size-3 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
