import { Link } from 'react-router';
import { Spinner } from './Spinner';

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ' +
  'disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.97] select-none';

const variants = {
  primary:
    'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-glow hover:from-brand-700 hover:to-brand-600 hover:shadow-lg',
  secondary: 'bg-white text-ink ring-1 ring-brand-200 hover:bg-brand-50 hover:ring-brand-300 shadow-soft',
  ghost: 'text-brand-700 hover:bg-brand-50',
  danger: 'bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50',
  dangerSolid: 'bg-rose-600 text-white hover:bg-rose-700 shadow-soft',
};

const sizes = {
  sm: 'h-9 px-4 text-sm pointer-coarse:h-11', // taller where fingers press it
  md: 'h-11 px-5 text-sm sm:text-base',
  lg: 'h-12 px-6 text-base',
};

export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false, className = '' } = {}) {
  return [base, variants[variant], sizes[size], fullWidth ? 'w-full' : '', className].join(' ');
}

export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  loadingText,
  icon: Icon,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner className="size-4" /> : Icon && <Icon className="size-4" aria-hidden="true" />}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}

export function ButtonLink({ variant, size, fullWidth, icon: Icon, className, children, ...props }) {
  return (
    <Link className={buttonClasses({ variant, size, fullWidth, className })} {...props}>
      {Icon && <Icon className="size-4" aria-hidden="true" />}
      <span>{children}</span>
    </Link>
  );
}
