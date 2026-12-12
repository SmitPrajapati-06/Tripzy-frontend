import { useEffect, useId, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router';
import { Bell, BellOff, CheckCheck, RefreshCw, Settings2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { NotificationItem, NotificationSkeleton } from './NotificationItem';
import {
  dismissNotification,
  fetchPanel,
  fetchUnreadCount,
  markAllRead,
  markRead,
  selectCountStale,
  selectPanel,
  selectUnread,
} from '../../features/notifications/inboxSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { useFresh } from '../../hooks/useFresh';
import { useOpenNotification } from '../../hooks/useOpenNotification';
import { badgeText } from '../../utils/notifications';

export function NotificationBell() {
  const dispatch = useDispatch();
  const openNotification = useOpenNotification();
  const unread = useSelector(selectUnread);
  const countStale = useSelector(selectCountStale);
  const panel = useSelector(selectPanel);
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const titleId = useId();
  const { pathname } = useLocation();

  useEffect(() => {
    if (unread === null || countStale) dispatch(fetchUnreadCount());
  }, [dispatch, unread, countStale]);

  // Always fresh when opened, and while open whenever something changes.
  useFresh(() => open && dispatch(fetchPanel()), open && panel.stale, open);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.focus();
    const onPointer = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = async (thunk) => {
    const result = await dispatch(thunk);
    if (result.error) dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
  };
  const count = unread ?? 0;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        className="relative grid size-10 place-items-center rounded-full text-ink-soft transition hover:bg-brand-50 hover:text-brand-700"
      >
        <Bell className="size-5" aria-hidden="true" />
        {count > 0 && (
          <span
            key={count}
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[11px] font-bold leading-5 text-white ring-2 ring-white animate-pop"
          >
            {badgeText(count)}
          </span>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {count ? `${count} unread notifications` : ''}
      </span>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="fixed inset-x-2 top-[4.25rem] z-50 flex max-h-[calc(100dvh-10rem)] flex-col overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-brand-100 outline-none animate-fade-up sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[min(36rem,calc(100dvh-10rem))] md:max-h-[min(36rem,calc(100dvh-6rem))] sm:w-[25rem]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-brand-50 px-4 py-3">
            <h2 id={titleId} className="font-bold text-ink">
              Notifications
            </h2>
            <div className="flex items-center gap-1">
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => run(markAllRead())}
                  className="flex items-center gap-1 rounded-full px-2.5 py-1.5 pointer-coarse:min-h-11 text-xs font-bold text-brand-700 hover:bg-brand-50"
                >
                  <CheckCheck className="size-4" aria-hidden="true" /> Mark all read
                </button>
              )}
              <Link
                to="/profile/notifications"
                aria-label="Notification settings"
                title="Notification settings"
                className="grid size-9 pointer-coarse:size-11 place-items-center rounded-full text-ink-soft hover:bg-brand-50"
              >
                <Settings2 className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {panel.items.length ? (
              <ul className="space-y-1">
                {panel.items.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    onOpen={(item) => {
                      setOpen(false);
                      openNotification(item);
                    }}
                    onRead={(item) => run(markRead(item.id))}
                    onDismiss={(item) => run(dismissNotification(item.id))}
                  />
                ))}
              </ul>
            ) : panel.status === 'failed' ? (
              <div className="p-6 text-center" role="alert">
                <p className="text-sm font-semibold text-ink">Notifications couldn't be loaded.</p>
                <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => dispatch(fetchPanel())}>
                  Try again
                </Button>
              </div>
            ) : panel.status === 'succeeded' ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center">
                <BellOff className="size-8 text-brand-300" aria-hidden="true" />
                <p className="font-bold text-ink">You're all caught up</p>
                <p className="text-sm text-ink-soft">News about your trips will show up here.</p>
              </div>
            ) : (
              <NotificationSkeleton />
            )}
          </div>
          <Link to="/notifications" className="border-t border-brand-50 px-4 py-3 text-center text-sm font-bold text-brand-700 hover:bg-brand-50">
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
