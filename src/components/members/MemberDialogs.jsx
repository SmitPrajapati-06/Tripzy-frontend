import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { CalendarDays, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { UserAvatar } from '../avatar/UserAvatar';
import { RoleBadge } from './RoleBadge';
import { changeMemberRole } from '../../features/members/membersSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { ROLES } from '../../utils/members';
import { formatDate } from '../../utils/format';

/** Pick a new role. The backend enforces every rule (incl. last-admin); this only guides. */
export function ChangeRoleDialog({ open, member, trip, canPromote, onClose }) {
  const dispatch = useDispatch();
  const [role, setRole] = useState(member?.role ?? 'member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open && member) {
      setRole(member.role);
      setError(null);
    }
  }, [open, member]);

  if (!member) return null;
  const choices = ['admin', 'member', 'viewer'].filter((r) => canPromote || (r !== 'admin' && member.role !== 'admin'));
  const selfDowngrade = member.is_me && member.role === 'admin' && role !== 'admin';

  const save = async () => {
    if (role === member.role) return onClose();
    setBusy(true);
    setError(null);
    const result = await dispatch(changeMemberRole({ tripId: trip.id, memberId: member.id, role }));
    setBusy(false);
    if (changeMemberRole.fulfilled.match(result)) {
      dispatch(toast.success(`${member.user.full_name} is now ${ROLES[role].label === 'Admin' ? 'an' : 'a'} ${ROLES[role].label}.`));
      onClose();
    } else {
      setError(result.payload ?? { message: 'The role could not be changed.' });
    }
    return undefined;
  };

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      title={`Change ${member.user.full_name}'s role`}
      description="Roles only apply to this trip."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} loadingText="Saving…" disabled={role === member.role}>
            Save role
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">Role</legend>
        {choices.map((value) => (
          <label
            key={value}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3 ring-1 transition ${
              role === value ? 'bg-brand-50 ring-brand-400' : 'ring-brand-100 hover:bg-brand-50/50'
            }`}
          >
            <input
              type="radio"
              name="member-role"
              value={value}
              checked={role === value}
              onChange={() => setRole(value)}
              className="mt-1 size-4 accent-brand-600"
              data-autofocus={role === value ? true : undefined}
            />
            <span className="min-w-0">
              <RoleBadge role={value} />
              <span className="mt-1 block text-sm text-ink-soft">{ROLES[value].description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {selfDowngrade && (
        <Alert variant="warning" className="mt-4">
          <p>You'll lose admin rights for this trip. Another admin will have to promote you again.</p>
        </Alert>
      )}
      {error && (
        <Alert variant="error" className="mt-4">
          <p>{error.message}</p>
        </Alert>
      )}
    </Dialog>
  );
}

function Detail({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</dt>
        <dd className="font-semibold text-ink [overflow-wrap:anywhere]">{children}</dd>
      </div>
    </div>
  );
}

export function MemberDetailsDialog({ open, member, onClose }) {
  if (!member) return null;
  return (
    <Dialog open={open} onClose={onClose} title="Member details" footer={<Button onClick={onClose}>Close</Button>}>
      <div className="mb-5 flex items-center gap-3">
        <UserAvatar avatarId={member.user.avatar_id} name={member.user.full_name} size="md" />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{member.user.full_name}</p>
          <RoleBadge role={member.role} />
        </div>
      </div>
      <dl className="space-y-4">
        {member.user.email && (
          <Detail icon={Mail} label="Email">
            {member.user.email}
          </Detail>
        )}
        <Detail icon={CalendarDays} label={member.status === 'active' ? 'Joined' : 'Joined (last time)'}>
          {formatDate(member.joined_at, { dateStyle: 'medium' })}
        </Detail>
        <Detail icon={UserPlus} label="Added by">
          {member.is_creator ? 'Created this trip' : (member.added_by?.full_name ?? '—')}
        </Detail>
        <Detail icon={ShieldCheck} label="Status">
          {member.status === 'active' ? 'Active member' : member.status === 'left' ? 'Left the trip' : 'Removed'}
          {member.removed_at && ` · ${formatDate(member.removed_at, { dateStyle: 'medium' })}`}
        </Detail>
      </dl>
    </Dialog>
  );
}
