import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useOutletContext } from 'react-router';
import { Archive, ArchiveRestore, CheckCircle2, Info, Lock, RotateCcw, Settings2, ShieldCheck, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/trips/StatusBadge';
import { TripEditForm } from '../../components/trips/TripEditForm';
import { MemberManager } from '../../components/members/MemberManager';
import { RolePermissions } from '../../components/members/RolePermissions';
import { DeleteTripDialog } from '../../components/trips/DeleteTripDialog';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { archiveTrip, changeTripStatus, deleteTrip, restoreTrip } from '../../features/trips/tripsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { settlementService } from '../../services/settlementService';
import { PERMISSIONS, can, formatTripDate } from '../../utils/trips';

function useAction() {
  const dispatch = useDispatch();
  const [busy, setBusy] = useState(null);
  const run = async (name, thunk, arg, success) => {
    setBusy(name);
    const result = await dispatch(thunk(arg));
    setBusy(null);
    if (thunk.fulfilled.match(result)) {
      dispatch(toast.success(success));
      return true;
    }
    dispatch(toast.error(result.payload?.message ?? 'Something went wrong. Please try again.'));
    return false;
  };
  return { busy, run };
}

/** Payments waiting for the receiver: archiving or deleting the trip leaves them stuck. */
function PendingPaymentsWarning({ tripId, children }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let current = true;
    settlementService
      .list(tripId, { statuses: ['pending'], pageSize: 1 })
      .then((data) => current && setCount(data.total))
      .catch(() => {}); // only a hint
    return () => {
      current = false;
    };
  }, [tripId]);
  if (!count) return null;
  return (
    <Alert variant="warning" title={count === 1 ? '1 payment is waiting for confirmation' : `${count} payments are waiting for confirmation`}>
      <p>{children}</p>
    </Alert>
  );
}

function StatusSection({ trip, busy, run }) {
  const { status } = trip;
  let body;
  if (status === 'upcoming') {
    body = (
      <p className="flex items-start gap-2 text-sm text-ink-soft">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden="true" />
        This trip becomes active automatically on {formatTripDate(trip.start_date)}.
      </p>
    );
  } else if (status === 'active') {
    body = (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-soft">Back home? Mark the trip as completed. You can reopen it later.</p>
        <Button
          icon={CheckCircle2}
          loading={busy === 'complete'}
          loadingText="Completing…"
          disabled={Boolean(busy)}
          onClick={() => run('complete', changeTripStatus, { id: trip.id, status: 'completed' }, 'Trip marked as completed.')}
        >
          Mark as completed
        </Button>
      </div>
    );
  } else if (status === 'completed') {
    body = (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-soft">Reopening sets the trip back to active or upcoming, depending on its dates.</p>
        <Button
          variant="secondary"
          icon={RotateCcw}
          loading={busy === 'reopen'}
          loadingText="Reopening…"
          disabled={Boolean(busy)}
          onClick={() => run('reopen', changeTripStatus, { id: trip.id, status: 'active' }, 'Trip reopened.')}
        >
          Reopen trip
        </Button>
      </div>
    );
  } else {
    body = <p className="text-sm text-ink-soft">Restore the trip to change its status.</p>;
  }

  return (
    <Card>
      <CardHeader icon={Settings2} title="Trip status" description={<>Current status: <StatusBadge status={status} className="ml-1 align-middle" /></>} />
      {body}
    </Card>
  );
}

function ArchiveSection({ trip, busy, run }) {
  const [confirming, setConfirming] = useState(false);
  const archived = trip.status === 'archived';

  if (archived) {
    return (
      <Card>
        <CardHeader icon={ArchiveRestore} title="Restore trip" description="Bring this trip back to your main list and make it editable again." />
        <Button
          icon={ArchiveRestore}
          loading={busy === 'restore'}
          loadingText="Restoring…"
          disabled={Boolean(busy)}
          onClick={() => run('restore', restoreTrip, trip.id, 'Trip restored.')}
        >
          Restore trip
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader icon={Archive} title="Archive trip" description="Hide the trip from your main list. Nothing is deleted, and you can restore it any time." />
      <Button variant="secondary" icon={Archive} disabled={Boolean(busy)} onClick={() => setConfirming(true)}>
        Archive trip
      </Button>
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Archive this trip?"
        description="It moves to Archived trips and becomes read-only until you restore it. All its data is kept."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              icon={Archive}
              loading={busy === 'archive'}
              loadingText="Archiving…"
              onClick={async () => {
                const ok = await run('archive', archiveTrip, trip.id, 'Trip archived.');
                if (ok) setConfirming(false);
              }}
            >
              Archive trip
            </Button>
          </>
        }
      >
        <PendingPaymentsWarning tripId={trip.id}>It can't be confirmed or rejected until the trip is restored.</PendingPaymentsWarning>
      </Dialog>
    </Card>
  );
}

function DangerZone({ trip, busy, run }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <Card className="ring-rose-200">
      <CardHeader
        icon={Trash2}
        title="Delete trip"
        description="Only the trip's creator can delete it. The trip is removed for everyone; its records are retained safely on the server."
      />
      <Button variant="danger" icon={Trash2} disabled={Boolean(busy)} onClick={() => setOpen(true)}>
        Delete trip
      </Button>
      <DeleteTripDialog
        open={open}
        trip={trip}
        deleting={busy === 'delete'}
        onClose={() => setOpen(false)}
        onConfirm={async () => {
          const ok = await run('delete', deleteTrip, trip.id, `"${trip.name}" was deleted.`);
          if (ok) navigate('/trips', { replace: true });
        }}
      />
    </Card>
  );
}

const SECTIONS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'permissions', label: 'Permissions', icon: ShieldCheck },
  { id: 'archive', label: 'Archive and delete', icon: Archive },
];

function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-6">
      <h2 id={`${id}-title`} className="text-xl font-extrabold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function TripSettingsPage() {
  const { trip } = useOutletContext();
  useDocumentTitle(`${trip.name} settings`);
  const { busy, run } = useAction();
  const [memberView, setMemberView] = useState('members');

  if (!can(trip, PERMISSIONS.manage)) {
    return <EmptyState icon={Lock} title="Settings are for trip admins" description="Ask a trip admin if something needs changing." />;
  }

  const archived = trip.status === 'archived';
  return (
    <div className="lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Settings sections" className="mb-6 lg:mb-0">
        <ul className="flex flex-wrap gap-1 lg:sticky lg:top-24 lg:flex-col">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition hover:bg-brand-50 hover:text-brand-700"
              >
                <Icon className="size-4" aria-hidden="true" /> {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 space-y-10">
        <Section id="general" title="General">
          {archived ? (
            <EmptyState icon={Lock} title="This trip is archived" description="Restore it below to change its details." />
          ) : (
            <TripEditForm trip={trip} />
          )}
          <StatusSection trip={trip} busy={busy} run={run} />
        </Section>
        <Section id="members" title="Members and invitations">
          <MemberManager trip={trip} view={memberView} onSelect={setMemberView} only={['members', 'invitations', 'links']} />
        </Section>
        <Section id="permissions" title="Permissions">
          <Card>
            <RolePermissions myRole={trip.my_role} />
          </Card>
        </Section>
        <Section id="archive" title="Archive and delete">
          <ArchiveSection trip={trip} busy={busy} run={run} />
          {can(trip, PERMISSIONS.delete) && <DangerZone trip={trip} busy={busy} run={run} />}
        </Section>
      </div>
    </div>
  );
}
