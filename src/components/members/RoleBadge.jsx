import { ROLES } from '../../utils/members';

/** Role badge: colour AND icon AND text, so it never relies on colour alone. */
export function RoleBadge({ role, className = '' }) {
  const config = ROLES[role];
  if (!config) return null;
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${config.badge} ${className}`}
      data-role={role}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {config.label}
    </span>
  );
}
