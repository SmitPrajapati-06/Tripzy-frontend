import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { dismissToast, selectToasts } from '../../features/notifications/notificationSlice';

const icons = {
  success: { Icon: CheckCircle2, className: 'text-emerald-500' },
  error: { Icon: XCircle, className: 'text-rose-500' },
  info: { Icon: Info, className: 'text-brand-500' },
};

function ToastItem({ toast }) {
  const dispatch = useDispatch();
  const { Icon, className } = icons[toast.type] ?? icons.info;

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), toast.duration);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id, toast.duration]);

  return (
    <li
      className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-brand-100 animate-fade-up"
      role={toast.type === 'error' ? 'alert' : 'status'}
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${className}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        {toast.title && <p className="font-semibold text-ink">{toast.title}</p>}
        <p className="text-ink-soft">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(toast.id))}
        className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-brand-50"
        aria-label="Dismiss notification"
      >
        <X className="size-4" />
      </button>
    </li>
  );
}

export function Toaster() {
  const toasts = useSelector(selectToasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center p-3 sm:inset-x-auto sm:right-0 sm:justify-end sm:p-5"
    >
      <ol className="flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} />
        ))}
      </ol>
    </div>
  );
}
