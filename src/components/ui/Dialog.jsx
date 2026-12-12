import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const CLOSING_MS = 160;
const motionAllowed = () => globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false;

/**
 * The dialog is gone the moment it closes; what fades out is a lifeless copy of it.
 * So nothing can be clicked, focused or read out any more, and callers may unmount it at once.
 */
function fadeOut(node) {
  if (!motionAllowed() || node.isConnected) return;
  const ghost = node.cloneNode(true);
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.querySelectorAll('[id], [role]').forEach((el) => {
    el.removeAttribute('id');
    el.removeAttribute('role');
  });
  ghost.classList.add('tz-closing', 'pointer-events-none');
  document.body.append(ghost);
  setTimeout(() => ghost.remove(), CLOSING_MS);
}

/** Accessible modal: focus moves in, Escape/backdrop closes, focus returns, body scroll locked. */
export function Dialog({ open, onClose, title, description, children, footer }) {
  const titleId = useId();
  const descriptionId = useId();
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  // Keep the latest onClose without re-running the focus effect on every render
  // (an inline onClose would otherwise steal focus from inputs while typing).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const focusable =
      panelRef.current?.querySelector('[data-autofocus]') ?? panelRef.current?.querySelector('button, [href], input');
    focusable?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (event.key === 'Tab' && panelRef.current) {
        const items = panelRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!open || !node) return undefined;
    return () => queueMicrotask(() => fadeOut(node)); // by then it has left the page
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div ref={rootRef} className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm tz-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl tz-dialog sm:rounded-3xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-xl text-ink-soft hover:bg-brand-50"
          aria-label="Close dialog"
        >
          <X className="size-5" />
        </button>
        <h2 id={titleId} className="pr-10 text-lg font-bold text-ink">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="mt-1.5 text-sm text-ink-soft">
            {description}
          </p>
        )}
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
