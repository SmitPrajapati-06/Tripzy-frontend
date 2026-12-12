import { INVITATION_STATUS } from '../../utils/members';

export function InvitationStatusBadge({ status }) {
  const config = INVITATION_STATUS[status] ?? { label: status, badge: 'bg-slate-100 text-slate-600 ring-slate-200' };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${config.badge}`}>{config.label}</span>;
}
