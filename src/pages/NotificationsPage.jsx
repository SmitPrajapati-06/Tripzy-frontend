import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router';
import { BellOff, CheckCheck, RefreshCw, Settings2 } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button, ButtonLink } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/trips/Pagination';
import { NotificationItem, NotificationSkeleton } from '../components/notifications/NotificationItem';
import {
  PAGE_SIZE,
  dismissNotification,
  fetchInboxPage,
  markAllRead,
  markRead,
  selectInboxPage,
  selectUnread,
} from '../features/notifications/inboxSlice';
import { toast } from '../features/notifications/notificationSlice';
import { useFresh } from '../hooks/useFresh';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useOpenNotification } from '../hooks/useOpenNotification';
import { NOTIFICATION_CATEGORIES } from '../utils/notifications';

const chip = (active) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
    active ? 'bg-brand-600 text-white shadow-glow' : 'bg-white text-ink-soft ring-1 ring-brand-100 hover:bg-brand-50'
  }`;

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const dispatch = useDispatch();
  const openNotification = useOpenNotification();
  const [params, setParams] = useSearchParams();
  const list = useSelector(selectInboxPage);
  const unread = useSelector(selectUnread) ?? 0;

  const category = params.get('category') in NOTIFICATION_CATEGORIES ? params.get('category') : '';
  const onlyUnread = params.get('show') === 'unread';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const query = useMemo(() => ({ category, unread: onlyUnread, page }), [category, onlyUnread, page]);

  useFresh(() => dispatch(fetchInboxPage(query)), list.stale, JSON.stringify(query));

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries({ page: '', ...changes }).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next);
  };
  // The last one on the last page was dismissed.
  useEffect(() => {
    if (list.status === 'succeeded' && page > 1 && page > list.pages) update({ page: list.pages > 1 ? String(list.pages) : '' });
  });

  const run = async (thunk) => {
    const result = await dispatch(thunk);
    if (result.error) dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Notifications</h1>
          <p className="mt-1 text-ink-soft">{unread ? `${unread} unread` : "You're all caught up."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unread > 0 && (
            <Button variant="secondary" size="sm" icon={CheckCheck} onClick={() => run(markAllRead())}>
              Mark all as read
            </Button>
          )}
          <ButtonLink to="/profile/notifications" variant="ghost" size="sm" icon={Settings2}>
            Settings
          </ButtonLink>
        </div>
      </header>

      <div className="space-y-2">
        <div className="flex gap-2" role="group" aria-label="Read or unread">
          <button type="button" className={chip(!onlyUnread)} aria-pressed={!onlyUnread} onClick={() => update({ show: '' })}>
            All
          </button>
          <button type="button" className={chip(onlyUnread)} aria-pressed={onlyUnread} onClick={() => update({ show: 'unread' })}>
            Unread
          </button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => update({ category: '' })}>
            Everything
          </button>
          {Object.entries(NOTIFICATION_CATEGORIES).map(([value, { label, icon: Icon }]) => (
            <button key={value} type="button" className={chip(category === value)} aria-pressed={category === value} onClick={() => update({ category: value })}>
              <Icon className="size-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>

      <Card className="!p-2 sm:!p-3" aria-label="Notifications">
        {list.items.length ? (
          <ul className="space-y-1">
            {list.items.map((n) => (
              <NotificationItem
                key={n.id}
                notification={n}
                onOpen={openNotification}
                onRead={(item) => run(markRead(item.id))}
                onDismiss={(item) => run(dismissNotification(item.id))}
              />
            ))}
          </ul>
        ) : list.status === 'failed' ? (
          <div className="p-8 text-center" role="alert">
            <p className="font-semibold text-ink">Notifications couldn't be loaded.</p>
            <p className="mt-1 text-sm text-ink-soft">{list.error?.message}</p>
            <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-4" onClick={() => dispatch(fetchInboxPage(query))}>
              Try again
            </Button>
          </div>
        ) : list.status === 'succeeded' ? (
          <EmptyState
            icon={BellOff}
            title={onlyUnread ? 'Nothing unread' : 'No notifications yet'}
            description={
              onlyUnread || category ? 'Nothing here matches these filters.' : 'When something happens on your trips, you’ll find it here.'
            }
          />
        ) : (
          <NotificationSkeleton rows={6} />
        )}
      </Card>
      <Pagination page={page} pages={list.pages} total={list.total} pageSize={PAGE_SIZE} onChange={(p) => update({ page: p > 1 ? String(p) : '' })} />
    </div>
  );
}
