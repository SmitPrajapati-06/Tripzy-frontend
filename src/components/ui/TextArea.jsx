import { forwardRef, useId } from 'react';

export const TextArea = forwardRef(function TextArea(
  { label, error, hint, id, className = '', maxLength, value = '', rows = 4, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
        {maxLength && (
          <span className={`text-xs tabular-nums ${value.length > maxLength ? 'text-rose-600' : 'text-ink-soft'}`} aria-hidden="true">
            {value.length}/{maxLength}
          </span>
        )}
      </div>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        value={value}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={[
          'block w-full resize-y rounded-2xl border bg-white px-4 py-3 text-ink placeholder:text-ink-soft/50',
          'transition-colors duration-150 outline-none',
          'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15',
          error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-brand-100 hover:border-brand-200',
        ].join(' ')}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});
