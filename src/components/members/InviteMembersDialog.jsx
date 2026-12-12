import { useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { AlertTriangle, CheckCircle2, Info, Mail, Plus, Send, X, XCircle } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { TextField } from '../ui/TextField';
import { Alert } from '../ui/Alert';
import { inviteMembers } from '../../features/members/membersSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { LINK_ROLE_OPTIONS, ROLE_OPTIONS, looksLikeEmail, splitEmails } from '../../utils/members';

const MAX_EMAILS = 10;
let rowSeq = 0;
const newRow = (value = '') => ({ key: ++rowSeq, value, error: null });

const OUTCOME_STYLE = {
  invited: { icon: CheckCircle2, className: 'text-emerald-700', label: 'Invited' },
  email_not_delivered: { icon: AlertTriangle, className: 'text-amber-700', label: 'Created, email not delivered' },
  email_failed: { icon: AlertTriangle, className: 'text-amber-700', label: 'Created, email failed' },
  already_invited: { icon: Info, className: 'text-brand-700', label: 'Already invited' },
  already_member: { icon: Info, className: 'text-brand-700', label: 'Already a member' },
  duplicate: { icon: Info, className: 'text-ink-soft', label: 'Duplicate' },
  invalid_email: { icon: XCircle, className: 'text-rose-700', label: 'Invalid email' },
};

function Results({ results }) {
  return (
    <ul className="space-y-2" aria-label="Invitation results">
      {results.map((r, i) => {
        const style = OUTCOME_STYLE[r.outcome] ?? OUTCOME_STYLE.invalid_email;
        const Icon = style.icon;
        return (
          <li key={`${r.email}-${i}`} className="flex gap-3 rounded-2xl bg-surface p-3 ring-1 ring-brand-100">
            <Icon className={`mt-0.5 size-5 shrink-0 ${style.className}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{r.email}</p>
              <p className={`text-xs font-bold ${style.className}`}>{style.label}</p>
              <p className="text-xs text-ink-soft">{r.message}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Invite several people by email at once; each address gets its own outcome. */
export function InviteMembersDialog({ open, onClose, trip, canInviteAdmins }) {
  const dispatch = useDispatch();
  const [rows, setRows] = useState(() => [newRow()]);
  const [role, setRole] = useState('member');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [results, setResults] = useState(null);
  const inFlight = useRef(false);

  const reset = () => {
    setRows([newRow()]);
    setRole('member');
    setError(null);
    setResults(null);
  };
  const close = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const update = (key, value) => {
    // Pasting "a@x.com, b@y.com" expands into separate rows.
    const parts = splitEmails(value);
    if (parts.length > 1) {
      setRows((prev) => {
        const index = prev.findIndex((r) => r.key === key);
        const next = [...prev];
        next.splice(index, 1, ...parts.map((p) => newRow(p)));
        return next.slice(0, MAX_EMAILS);
      });
      return;
    }
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, value, error: null } : r)));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (inFlight.current) return; // no double submissions
    setError(null);
    const checked = rows.map((r) => {
      const value = r.value.trim();
      if (!value) return { ...r, error: rows.length > 1 ? null : 'Enter an email address' };
      return { ...r, error: looksLikeEmail(value) ? null : 'Enter a valid email address' };
    });
    setRows(checked);
    const emails = checked.map((r) => r.value.trim()).filter(Boolean);
    if (checked.some((r) => r.error) || !emails.length) return;

    inFlight.current = true;
    setSubmitting(true);
    const result = await dispatch(inviteMembers({ tripId: trip.id, emails, role }));
    inFlight.current = false;
    setSubmitting(false);
    if (inviteMembers.fulfilled.match(result)) {
      const { results: items, invited } = result.payload;
      setResults(items);
      if (invited) dispatch(toast.success(`${invited} ${invited === 1 ? 'invitation' : 'invitations'} sent.`));
    } else {
      setError(result.payload ?? { message: 'Invitations could not be sent. Please try again.' });
    }
  };

  const roleOptions = canInviteAdmins ? ROLE_OPTIONS : LINK_ROLE_OPTIONS;

  if (results) {
    const problems = results.filter((r) => ['email_failed', 'email_not_delivered', 'invalid_email'].includes(r.outcome)).length;
    return (
      <Dialog
        open={open}
        onClose={close}
        title="Invitation results"
        description={problems ? 'Some addresses need your attention.' : 'Everyone on the list has been handled.'}
        footer={
          <>
            <Button variant="secondary" onClick={reset}>
              Invite more people
            </Button>
            <Button onClick={close}>Done</Button>
          </>
        }
      >
        <Results results={results} />
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Invite members"
      description={`Invite people to “${trip.name}” by email. They join after signing in and accepting.`}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="invite-members-form" icon={Send} loading={submitting} loadingText="Sending…">
            Send invitations
          </Button>
        </>
      }
    >
      <form id="invite-members-form" onSubmit={submit} noValidate className="space-y-4">
        {error && (
          <Alert variant="error">
            <p>{error.message}</p>
          </Alert>
        )}
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div key={row.key} className="flex items-start gap-2">
              <TextField
                className="min-w-0 flex-1"
                label={rows.length > 1 ? `Email address ${index + 1}` : 'Email address'}
                type="email"
                icon={Mail}
                inputMode="email"
                autoComplete="off"
                placeholder="friend@example.com"
                value={row.value}
                error={row.error}
                onChange={(e) => update(row.key, e.target.value)}
                data-autofocus={index === 0 ? true : undefined}
                maxLength={320}
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                  className="mt-[1.85rem] grid size-12 shrink-0 place-items-center rounded-2xl text-ink-soft hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Remove email address ${index + 1}`}
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
        {rows.length < MAX_EMAILS && (
          <Button variant="ghost" size="sm" icon={Plus} className="-ml-3" onClick={() => setRows((prev) => [...prev, newRow()])}>
            Add another email
          </Button>
        )}
        <Select
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          options={roleOptions}
          hint={role === 'admin' ? 'Admins can manage members, invitations and trip settings.' : 'You can change roles later.'}
        />
      </form>
    </Dialog>
  );
}
