import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

const styles = {
  info: { box: 'bg-brand-50 text-brand-900 ring-brand-200', icon: Info, iconClass: 'text-brand-600' },
  success: { box: 'bg-emerald-50 text-emerald-900 ring-emerald-200', icon: CheckCircle2, iconClass: 'text-emerald-600' },
  warning: { box: 'bg-amber-50 text-amber-900 ring-amber-200', icon: AlertTriangle, iconClass: 'text-amber-600' },
  error: { box: 'bg-rose-50 text-rose-900 ring-rose-200', icon: XCircle, iconClass: 'text-rose-600' },
};

export function Alert({ variant = 'info', title, children, className = '' }) {
  const { box, icon: Icon, iconClass } = styles[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-2xl p-4 text-sm ring-1 animate-fade-up ${box} ${className}`}
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${iconClass}`} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed [&_button]:font-semibold [&_a]:font-semibold">{children}</div>}
      </div>
    </div>
  );
}
