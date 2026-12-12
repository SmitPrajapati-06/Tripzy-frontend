import { forwardRef, useId } from 'react';

export const TextField = forwardRef(function TextField(
  { label, error, hint, icon: Icon, endAdornment, id, className = '', inputClassName = '', 'aria-describedby': extraDescribedBy, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null, extraDescribedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-soft/70"
            aria-hidden="true"
          />
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={[
            'h-12 w-full rounded-2xl border bg-white px-4 text-ink placeholder:text-ink-soft/50',
            'transition-colors duration-150 outline-none',
            'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15',
            error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-brand-100 hover:border-brand-200',
            Icon ? 'pl-11' : '',
            endAdornment ? 'pr-12' : '',
            inputClassName,
          ].join(' ')}
          {...props}
        />
        {endAdornment && <div className="absolute inset-y-0 right-1.5 flex items-center">{endAdornment}</div>}
      </div>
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
