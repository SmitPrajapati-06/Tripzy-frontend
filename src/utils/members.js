import { Crown, Eye, UserRound } from 'lucide-react';
import { describeExpenseEvent } from './expenses';
import { describeSettlementEvent } from './settlements';

export const ROLES = {
  admin: {
    label: 'Admin',
    icon: Crown,
    badge: 'bg-gradient-to-r from-brand-600 to-pop-pink text-white ring-brand-600/20',
    description: 'Manages the trip, members and invitations',
  },
  member: {
    label: 'Member',
    icon: UserRound,
    badge: 'bg-brand-50 text-brand-700 ring-brand-200',
    description: 'Views the trip and adds expenses',
  },
  viewer: {
    label: 'Viewer',
    icon: Eye,
    badge: 'bg-slate-100 text-slate-700 ring-slate-200',
    description: 'Read-only access to the trip',
  },
};

export const ROLE_OPTIONS = ['member', 'viewer', 'admin'].map((value) => ({
  value,
  label: `${ROLES[value].label} — ${ROLES[value].description.toLowerCase()}`,
}));
export const LINK_ROLE_OPTIONS = ROLE_OPTIONS.filter((o) => o.value !== 'admin');

export const MEMBER_PERMISSIONS = {
  view: 'member:view',
  invite: 'member:invite',
  manage: 'trip:manage_members',
  promote: 'trip:promote_admins',
  activity: 'activity:view',
};

export const INVITATION_STATUS = {
  pending: { label: 'Pending', badge: 'bg-amber-50 text-amber-800 ring-amber-200' },
  accepted: { label: 'Accepted', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  declined: { label: 'Declined', badge: 'bg-rose-50 text-rose-700 ring-rose-200' },
  revoked: { label: 'Revoked', badge: 'bg-slate-100 text-slate-600 ring-slate-200' },
  expired: { label: 'Expired', badge: 'bg-slate-100 text-slate-600 ring-slate-200' },
  used_up: { label: 'Used up', badge: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

/** Links that reached their use limit are stored as "accepted"; show that plainly. */
export const linkStatus = (link) => (link.status === 'accepted' ? 'used_up' : link.status);

export const EXPIRY_OPTIONS = [
  { value: '1', label: '1 day' },
  { value: '3', label: '3 days' },
  { value: '7', label: '7 days (recommended)' },
  { value: '14', label: '14 days' },
  { value: '30', label: '30 days' },
];

export const USAGE_OPTIONS = [
  { value: '5', label: 'Up to 5 people' },
  { value: '10', label: 'Up to 10 people' },
  { value: '25', label: 'Up to 25 people (recommended)' },
  { value: '50', label: 'Up to 50 people' },
  { value: '100', label: 'Up to 100 people' },
  { value: '', label: 'No limit (until it expires)' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const looksLikeEmail = (value) => EMAIL_RE.test(value.trim());

/** Split pasted text ("a@x.com, b@y.com; c@z.com") into addresses. */
export const splitEmails = (text) =>
  text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function describeActivity(entry, { isAdmin = false } = {}) {
  const actor = entry.actor?.full_name ?? 'Someone';
  const target = entry.target?.full_name ?? 'a member';
  const d = entry.details ?? {};
  const role = (r) => ROLES[r]?.label ?? r;
  const who = isAdmin && d.email ? d.email : 'someone';
  switch (entry.action) {
    case 'trip_created':
      return `${actor} created the trip`;
    case 'trip_updated':
      return `${actor} edited the trip`;
    case 'trip_completed':
      return `${actor} marked the trip as completed`;
    case 'trip_reopened':
      return `${actor} reopened the trip`;
    case 'trip_archived':
      return `${actor} archived the trip`;
    case 'trip_restored':
      return `${actor} restored the trip`;
    case 'invitation_expired':
      return isAdmin && d.email ? `The invitation to ${d.email} expired` : 'An invitation expired';
    case 'member_invited':
      return `${actor} invited ${who} as ${role(d.role)}`;
    case 'invitation_resent':
      return `${actor} resent the invitation to ${who}`;
    case 'invitation_revoked':
      return `${actor} revoked the invitation for ${who}`;
    case 'invitation_accepted':
      return `${target} accepted the invitation and joined as ${role(d.role)}`;
    case 'invitation_declined':
      return `${entry.target?.full_name ?? (isAdmin && d.email) ?? 'An invitee'} declined the invitation`;
    case 'invitation_link_created':
      return `${actor} created an invitation link (${role(d.role)})`;
    case 'invitation_link_regenerated':
      return `${actor} regenerated an invitation link`;
    case 'invitation_link_revoked':
      return `${actor} revoked an invitation link`;
    case 'member_joined_via_link':
      return `${target} joined via an invitation link as ${role(d.role)}`;
    case 'member_role_changed':
      return `${actor} changed ${target}'s role from ${role(d.from_role)} to ${role(d.to_role)}`;
    case 'member_removed':
      return `${actor} removed ${target} from the trip`;
    case 'member_left':
      return `${target} left the trip`;
    default:
      return describeExpenseEvent(entry) ?? describeSettlementEvent(entry) ?? `${actor}: ${entry.action.replaceAll('_', ' ')}`;
  }
}
