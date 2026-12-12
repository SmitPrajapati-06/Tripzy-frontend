import { useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link2, ShieldCheck } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Alert } from '../ui/Alert';
import { CopyLinkField } from './CopyLinkField';
import { RoleBadge } from './RoleBadge';
import { createInvitationLink } from '../../features/members/membersSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { EXPIRY_OPTIONS, LINK_ROLE_OPTIONS, USAGE_OPTIONS } from '../../utils/members';
import { formatDate } from '../../utils/format';

const DEFAULTS = { role: 'member', expires: '7', maxUses: '25' };

/** Create a shareable invitation link (WhatsApp, Telegram, Discord, SMS…). */
export function InvitationLinkDialog({ open, onClose, trip }) {
  const dispatch = useDispatch();
  const [form, setForm] = useState(DEFAULTS);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const close = () => {
    if (busy) return;
    setForm(DEFAULTS);
    setCreated(null);
    setError(null);
    onClose();
  };

  const generate = async (event) => {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const body = {
      role: form.role,
      expires_in_days: Number(form.expires),
      max_uses: form.maxUses === '' ? null : Number(form.maxUses),
    };
    const result = await dispatch(createInvitationLink({ tripId: trip.id, body }));
    inFlight.current = false;
    setBusy(false);
    if (createInvitationLink.fulfilled.match(result)) {
      setCreated(result.payload);
      dispatch(toast.success('Invitation link created.'));
    } else {
      setError(result.payload ?? { message: 'The link could not be created. Please try again.' });
    }
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (created) {
    const inv = created.invitation;
    return (
      <Dialog
        open={open}
        onClose={close}
        title="Your invitation link is ready"
        description="Share it in WhatsApp, Telegram, Discord, SMS or anywhere else."
        footer={<Button onClick={close}>Done</Button>}
      >
        <div className="space-y-4">
          <CopyLinkField url={created.url} />
          <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-brand-50/60 p-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Joins as</dt>
              <dd className="mt-1"><RoleBadge role={inv.role} /></dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Uses</dt>
              <dd className="mt-1 font-semibold">{inv.max_uses ? `0 of ${inv.max_uses}` : 'Unlimited'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Expires</dt>
              <dd className="mt-1 font-semibold">{formatDate(inv.expires_at, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
            </div>
          </dl>
          <Alert variant="warning">
            <p>For your security we only show this link now. Copy it before closing; later you can regenerate a new one.</p>
          </Alert>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Create an invitation link"
      description="Anyone with the link can ask to join after signing in to Tripzy. Links never grant admin rights."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="invite-link-form" icon={Link2} loading={busy} loadingText="Generating…">
            Generate link
          </Button>
        </>
      }
    >
      <form id="invite-link-form" onSubmit={generate} className="space-y-4">
        {error && (
          <Alert variant="error">
            <p>{error.message}</p>
          </Alert>
        )}
        <Select label="People join as" value={form.role} onChange={set('role')} options={LINK_ROLE_OPTIONS} data-autofocus />
        <Select label="Link expires after" value={form.expires} onChange={set('expires')} options={EXPIRY_OPTIONS} />
        <Select
          label="Usage limit"
          value={form.maxUses}
          onChange={set('maxUses')}
          options={USAGE_OPTIONS}
          hint="The link stops working once this many people have joined."
        />
        <p className="flex items-start gap-2 text-xs text-ink-soft">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          You can revoke the link at any time. Tripzy stores only a fingerprint of it, never the link itself.
        </p>
      </form>
    </Dialog>
  );
}
