import { TRIP_STATUS } from '../../utils/trips';

export function StatusBadge({ status, className = '' }) {
  const config = TRIP_STATUS[status];
  if (!config) return null;
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${config.badge} ${className}`}
      data-status={status}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {config.label}
    </span>
  );
}
