import { PersonRowsSkeleton } from '../skeletons';
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router';
import {
  Ban,
  Copy,
  Eye,
  History,
  Link2,
  LogOut,
  MailPlus,
  RefreshCw,
  RotateCw,
  Send,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { EmptyState } from '../ui/EmptyState';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionMenu } from '../ui/ActionMenu';
import { Pagination } from '../trips/Pagination';
import { UserAvatar } from '../avatar/UserAvatar';
import { RoleBadge } from './RoleBadge';
import { InvitationStatusBadge } from './InvitationStatusBadge';
import { InviteMembersDialog } from './InviteMembersDialog';
import { InvitationLinkDialog } from './InvitationLinkDialog';
import { CopyLinkField } from './CopyLinkField';
import { RolePermissions } from './RolePermissions';
import { ChangeRoleDialog, MemberDetailsDialog } from './MemberDialogs';
import {
  fetchMemberList,
  leaveTrip,
  regenerateInvitationLink,
  removeMember,
  resendInvitation,
  revokeInvitation,
  revokeInvitationLink,
  selectMemberList,
  selectRevealedLinks,
} from '../../features/members/membersSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { MEMBER_PERMISSIONS, describeActivity, linkStatus } from '../../utils/members';
import { can } from '../../utils/trips';
import { formatDate } from '../../utils/format';

const PAGE_SIZES = { members: 50, former: 50, invitations: 50, links: 50, activity: 30 };

/** Load one list for this trip; refetches whenever a mutation marks it stale. */
function useMemberList(tripId, kind, enabled = true) {
  const dispatch = useDispatch();
  const list = useSelector(selectMemberList(tripId, kind));
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (enabled) dispatch(fetchMemberList({ tripId, kind, page }));
  }, [dispatch, tripId, kind, page, enabled, list.stale]);
  const retry = () => dispatch(fetchMemberList({ tripId, kind, page, force: true }));
  return { list, page, setPage, retry, pageSize: PAGE_SIZES[kind] };
}

function ListState({ list, retry, label, children, empty }) {
  if (list.status === 'failed' && !list.items.length) {
    return (
      <Alert variant="error" title={`We couldn't load ${label}`}>
        <p>{list.error?.message}</p>
        <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={retry}>
          Try again
        </Button>
      </Alert>
    );
  }
  if (!list.items.length && list.status !== 'succeeded') {
    return (
      <div className="tz-delayed" role="status" aria-label={`Loading ${label}`}>
        <PersonRowsSkeleton />
      </div>
    );
  }
  if (!list.items.length) return empty;
  return children;
}

// --- Members ------------------------------------------------------------------------------

function MemberRow({ member, trip, isAdmin, onAction }) {
  const items = [
    { label: 'View details', icon: Eye, onSelect: () => onAction('details', member) },
    isAdmin && member.status === 'active' && { label: 'Change role', icon: ShieldCheck, onSelect: () => onAction('role', member) },
    isAdmin && member.status === 'active' && !member.is_me && {
      label: 'Remove from trip', icon: UserMinus, danger: true, onSelect: () => onAction('remove', member),
    },
    member.is_me && member.status === 'active' && { label: 'Leave trip', icon: LogOut, danger: true, onSelect: () => onAction('leave', member) },
  ];
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-brand-100 transition hover:ring-brand-200 sm:p-4">
      <UserAvatar avatarId={member.user.avatar_id} name={member.user.full_name} size="sm" ring={false} crown={member.role === 'admin'} />
      <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.9fr)] md:items-center md:gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-ink">
            <span className="truncate">{member.user.full_name}</span>
            {member.is_me && <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-brand-700">You</span>}
            {member.is_creator && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Creator</span>}
          </p>
          {member.user.email && <p className="truncate text-sm text-ink-soft">{member.user.email}</p>}
        </div>
        <div className="mt-1.5 md:mt-0">
          <RoleBadge role={member.role} />
        </div>
        <p className="mt-1 text-xs text-ink-soft md:mt-0 md:text-sm">
          {member.status === 'active' ? 'Joined ' : member.status === 'left' ? 'Left ' : 'Removed '}
          {formatDate(member.status === 'active' ? member.joined_at : member.removed_at, { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
      </div>
      <ActionMenu label={`Actions for ${member.user.full_name}`} items={items} />
    </li>
  );
}

function MembersPanel({ trip, isAdmin }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { list, page, setPage, retry, pageSize } = useMemberList(trip.id, 'members');
  const [showFormer, setShowFormer] = useState(false);
  const former = useMemberList(trip.id, 'former', isAdmin && showFormer);
  const [dialog, setDialog] = useState({ type: null, member: null });
  const [busy, setBusy] = useState(false);
  const close = () => setDialog({ type: null, member: null });
  const canPromote = can(trip, MEMBER_PERMISSIONS.promote);

  const confirmRemove = async () => {
    setBusy(true);
    const result = await dispatch(removeMember({ tripId: trip.id, memberId: dialog.member.id }));
    setBusy(false);
    if (removeMember.fulfilled.match(result)) {
      dispatch(toast.success(`${dialog.member.user.full_name} was removed from the trip.`));
      close();
    } else {
      dispatch(toast.error(result.payload?.message ?? 'The member could not be removed.'));
    }
  };

  const confirmLeave = async () => {
    setBusy(true);
    const result = await dispatch(leaveTrip({ tripId: trip.id }));
    setBusy(false);
    if (leaveTrip.fulfilled.match(result)) {
      dispatch(toast.success(`You left “${trip.name}”.`));
      navigate('/trips', { replace: true });
    } else {
      close();
      dispatch(toast.error(result.payload?.message ?? 'You could not leave the trip.', "Can't leave yet"));
    }
  };

  return (
    <div className="space-y-6">
      <ListState
        list={list}
        retry={retry}
        label="members"
        empty={<EmptyState icon={Users} title="No members" description="Invite your crew to get started." />}
      >
        <ul className="space-y-2.5" aria-label="Trip members">
          {list.items.map((m) => (
            <MemberRow key={m.id} member={m} trip={trip} isAdmin={isAdmin} onAction={(type, member) => setDialog({ type, member })} />
          ))}
        </ul>
        <div className="mt-4">
          <Pagination page={page} pages={list.pages} total={list.total} pageSize={pageSize} onChange={setPage} />
        </div>
      </ListState>

      {isAdmin && (
        <div>
          <Button variant="ghost" size="sm" icon={History} onClick={() => setShowFormer((v) => !v)} aria-expanded={showFormer}>
            {showFormer ? 'Hide former members' : 'Show former members'}
          </Button>
          {showFormer && (
            <div className="mt-3">
              <ListState
                list={former.list}
                retry={former.retry}
                label="former members"
                empty={<p className="rounded-2xl bg-surface p-4 text-sm text-ink-soft">Nobody has left or been removed from this trip.</p>}
              >
                <ul className="space-y-2.5 opacity-80" aria-label="Former members">
                  {former.list.items.map((m) => (
                    <MemberRow key={m.id} member={m} trip={trip} isAdmin={false} onAction={(type, member) => setDialog({ type, member })} />
                  ))}
                </ul>
              </ListState>
            </div>
          )}
        </div>
      )}

      <MemberDetailsDialog open={dialog.type === 'details'} member={dialog.member} onClose={close} />
      <ChangeRoleDialog open={dialog.type === 'role'} member={dialog.member} trip={trip} canPromote={canPromote} onClose={close} />
      <ConfirmDialog
        open={dialog.type === 'remove'}
        title={`Remove ${dialog.member?.user.full_name ?? 'member'}?`}
        description={`They will lose access to “${trip.name}” immediately. Their membership history is kept, and you can invite them again later.`}
        confirmLabel="Remove member"
        busyLabel="Removing…"
        icon={Trash2}
        busy={busy}
        onConfirm={confirmRemove}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog.type === 'leave'}
        title="Leave this trip?"
        description={`You will lose access to “${trip.name}”. An admin can invite you back later.`}
        confirmLabel="Leave trip"
        busyLabel="Leaving…"
        icon={LogOut}
        busy={busy}
        onConfirm={confirmLeave}
        onClose={close}
      />
    </div>
  );
}

// --- Email invitations -------------------------------------------------------------------------

const STATUS_FILTERS = ['all', 'pending', 'accepted', 'declined', 'expired', 'revoked'];

function deliveryNote(inv) {
  if (inv.status !== 'pending') return null;
  if (inv.delivery_status === 'failed') return { tone: 'text-rose-700', text: 'Email failed to send. Use Resend to retry.' };
  if (inv.delivery_status === 'not_delivered') return { tone: 'text-amber-700', text: 'Email delivery is off on this server (saved locally, not delivered).' };
  return null;
}

function InvitationsPanel({ trip, onInvite }) {
  const dispatch = useDispatch();
  const { list, page, setPage, retry, pageSize } = useMemberList(trip.id, 'invitations');
  const [filter, setFilter] = useState('all');
  const [pending, setPending] = useState(null); // `${action}:${id}` while running
  const [confirmRevoke, setConfirmRevoke] = useState(null);

  const run = async (action, inv) => {
    setPending(`${action}:${inv.id}`);
    const thunk = action === 'resend' ? resendInvitation : revokeInvitation;
    const result = await dispatch(thunk({ tripId: trip.id, id: inv.id }));
    setPending(null);
    setConfirmRevoke(null);
    if (thunk.fulfilled.match(result)) {
      if (action === 'resend') {
        const ok = result.payload.delivery_status === 'sent';
        dispatch(ok ? toast.success(result.payload.message) : toast.error(result.payload.message, 'Email not delivered'));
      } else {
        dispatch(toast.success(`Invitation for ${inv.email} revoked.`));
      }
    } else {
      dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
    }
  };

  const counts = list.counts ?? {};
  const items = filter === 'all' ? list.items : list.items.filter((i) => i.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter invitations by status">
        {STATUS_FILTERS.map((s) => {
          const count = s === 'all' ? list.total : counts[s] ?? 0;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={filter === s}
              onClick={() => setFilter(s)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ring-1 transition ${
                filter === s ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-brand-100 hover:text-brand-700'
              }`}
            >
              {s} <span className="tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>
      <ListState
        list={list}
        retry={retry}
        label="invitations"
        empty={
          <EmptyState icon={MailPlus} title="No email invitations yet" description="Invite friends by email; they join after accepting.">
            <Button icon={UserPlus} onClick={onInvite}>
              Invite members
            </Button>
          </EmptyState>
        }
      >
        {items.length === 0 ? (
          <p className="rounded-2xl bg-surface p-4 text-sm text-ink-soft">No {filter} invitations on this page.</p>
        ) : (
          <ul className="space-y-2.5" aria-label="Email invitations">
            {items.map((inv) => {
              const note = deliveryNote(inv);
              return (
                <li key={inv.id} className="rounded-2xl bg-white p-4 ring-1 ring-brand-100">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-ink">{inv.email}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <RoleBadge role={inv.role} />
                        <InvitationStatusBadge status={inv.status} />
                      </div>
                      <p className="mt-1.5 text-xs text-ink-soft">
                        Invited by {inv.invited_by.full_name} · {formatDate(inv.created_at, { day: 'numeric', month: 'short' })}
                        {inv.status === 'pending' && ` · expires ${formatDate(inv.expires_at, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                        {inv.send_count > 1 && ` · sent ${inv.send_count}×`}
                      </p>
                      {note && <p className={`mt-1 text-xs font-semibold ${note.tone}`}>{note.text}</p>}
                    </div>
                    {inv.status === 'pending' && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Send}
                          disabled={!inv.can_resend || Boolean(pending)}
                          loading={pending === `resend:${inv.id}`}
                          onClick={() => run('resend', inv)}
                          title={inv.can_resend ? undefined : 'This invitation was sent the maximum number of times'}
                        >
                          Resend
                        </Button>
                        <Button variant="danger" size="sm" icon={Ban} disabled={Boolean(pending)} onClick={() => setConfirmRevoke(inv)}>
                          Revoke
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-4">
          <Pagination page={page} pages={list.pages} total={list.total} pageSize={pageSize} onChange={setPage} />
        </div>
      </ListState>
      <ConfirmDialog
        open={Boolean(confirmRevoke)}
        title="Revoke this invitation?"
        description={`The link sent to ${confirmRevoke?.email ?? ''} stops working immediately.`}
        confirmLabel="Revoke invitation"
        busyLabel="Revoking…"
        icon={Ban}
        busy={pending === `revoke:${confirmRevoke?.id}`}
        onConfirm={() => run('revoke', confirmRevoke)}
        onClose={() => setConfirmRevoke(null)}
      />
    </div>
  );
}

// --- Shareable links ------------------------------------------------------------------------------

function LinksPanel({ trip, onCreate }) {
  const dispatch = useDispatch();
  const { list, page, setPage, retry, pageSize } = useMemberList(trip.id, 'links');
  const revealed = useSelector(selectRevealedLinks);
  const [pending, setPending] = useState(null);
  const [confirm, setConfirm] = useState(null); // { action, link }

  const run = async () => {
    const { action, link } = confirm;
    setPending(`${action}:${link.id}`);
    const thunk = action === 'regenerate' ? regenerateInvitationLink : revokeInvitationLink;
    const result = await dispatch(thunk({ tripId: trip.id, id: link.id }));
    setPending(null);
    setConfirm(null);
    if (thunk.fulfilled.match(result)) {
      dispatch(toast.success(action === 'regenerate' ? 'New link ready. Copy it below.' : 'Invitation link revoked.'));
    } else {
      dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
    }
  };

  return (
    <div className="space-y-4">
      <ListState
        list={list}
        retry={retry}
        label="invitation links"
        empty={
          <EmptyState icon={Link2} title="No invitation links yet" description="Create a link to share in WhatsApp, Telegram, Discord or SMS.">
            <Button icon={Link2} onClick={onCreate}>
              Create invitation link
            </Button>
          </EmptyState>
        }
      >
        <ul className="space-y-2.5" aria-label="Invitation links">
          {list.items.map((link) => {
            const status = linkStatus(link);
            const url = revealed[link.id];
            const active = link.status === 'pending';
            return (
              <li key={link.id} className="rounded-2xl bg-white p-4 ring-1 ring-brand-100">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <RoleBadge role={link.role} />
                      <InvitationStatusBadge status={status} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-ink">
                      {link.use_count} {link.max_uses ? `of ${link.max_uses} uses` : `${link.use_count === 1 ? 'use' : 'uses'} · no limit`}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      Created by {link.invited_by.full_name} · {formatDate(link.created_at, { day: 'numeric', month: 'short' })}
                      {' · '}
                      {status === 'expired' || new Date(link.expires_at) < new Date() ? 'expired' : 'expires'}{' '}
                      {formatDate(link.expires_at, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                  </div>
                  {active && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={RotateCw}
                        disabled={Boolean(pending)}
                        onClick={() => setConfirm({ action: 'regenerate', link })}
                      >
                        Regenerate
                      </Button>
                      <Button variant="danger" size="sm" icon={Ban} disabled={Boolean(pending)} onClick={() => setConfirm({ action: 'revoke', link })}>
                        Revoke
                      </Button>
                    </div>
                  )}
                </div>
                {active && (
                  <div className="mt-3 border-t border-brand-50 pt-3">
                    {url ? (
                      <CopyLinkField url={url} label="Link (shown during this session only)" />
                    ) : (
                      <p className="flex items-start gap-2 text-xs text-ink-soft">
                        <Copy className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        For security the full link is only shown right after it's created. Regenerate it to copy a fresh link (the old one stops working).
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-4">
          <Pagination page={page} pages={list.pages} total={list.total} pageSize={pageSize} onChange={setPage} />
        </div>
      </ListState>
      <ConfirmDialog
        open={Boolean(confirm)}
        tone={confirm?.action === 'regenerate' ? 'primary' : 'danger'}
        title={confirm?.action === 'regenerate' ? 'Regenerate this link?' : 'Revoke this link?'}
        description={
          confirm?.action === 'regenerate'
            ? 'You get a fresh link with the same settings. Anyone holding the old link can no longer use it.'
            : 'The link stops working immediately. People who already joined stay in the trip.'
        }
        confirmLabel={confirm?.action === 'regenerate' ? 'Regenerate link' : 'Revoke link'}
        busyLabel={confirm?.action === 'regenerate' ? 'Regenerating…' : 'Revoking…'}
        icon={confirm?.action === 'regenerate' ? RotateCw : Ban}
        busy={Boolean(pending)}
        onConfirm={run}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

// --- History ---------------------------------------------------------------------------------------

function HistoryPanel({ trip, isAdmin }) {
  const { list, page, setPage, retry, pageSize } = useMemberList(trip.id, 'activity');
  return (
    <ListState list={list} retry={retry} label="history" empty={<EmptyState icon={History} title="No membership activity yet" />}>
      <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5" aria-label="Membership history">
        {list.items.map((entry) => (
          <li key={entry.id} className="relative">
            <span className="absolute -left-[1.72rem] top-1 size-3 rounded-full bg-brand-500 ring-4 ring-white" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{describeActivity(entry, { isAdmin })}</p>
            <time className="text-xs text-ink-soft" dateTime={entry.created_at}>
              {formatDate(entry.created_at, { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>
        ))}
      </ol>
      <div className="mt-4">
        <Pagination page={page} pages={list.pages} total={list.total} pageSize={pageSize} onChange={setPage} />
      </div>
    </ListState>
  );
}

// --- Manager ---------------------------------------------------------------------------------------------

/**
 * Members, invitations, links, history and roles of one trip. The caller keeps
 * the selected `view` (the Members tab: in the URL; Trip settings: in state)
 * and may offer only some of them with `only`.
 */
export function MemberManager({ trip, view: requested, onSelect, only }) {
  const isAdmin = can(trip, MEMBER_PERMISSIONS.manage);
  const canInvite = can(trip, MEMBER_PERMISSIONS.invite) && trip.status !== 'archived';
  const counts = useSelector(selectMemberList(trip.id, 'members')).counts;
  const location = useLocation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(() => (location.state?.invite && canInvite ? 'invite' : null)); // 'invite' | 'link'
  useEffect(() => {
    // Consume the one-time "open the invite dialog" hint so a refresh doesn't reopen it.
    if (location.state?.invite) navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  const views = [
    { id: 'members', label: 'Members', icon: Users },
    isAdmin && { id: 'invitations', label: 'Invitations', icon: MailPlus },
    isAdmin && { id: 'links', label: 'Links', icon: Link2 },
    { id: 'history', label: 'History', icon: History },
    { id: 'roles', label: 'Roles', icon: ShieldCheck },
  ].filter((v) => v && (!only || only.includes(v.id)));
  const view = views.some((v) => v.id === requested) ? requested : 'members';

  const onTabKey = (event) => {
    const index = views.findIndex((v) => v.id === view);
    const delta = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (delta) {
      event.preventDefault();
      const next = views[(index + delta + views.length) % views.length];
      onSelect(next.id);
      document.getElementById(`members-tab-${next.id}`)?.focus();
    }
  };

  return (
    <div className="space-y-5">
      <Card className="!p-5 sm:!p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold text-ink">Trip members</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              {counts
                ? `${counts.total} ${counts.total === 1 ? 'member' : 'members'} · ${counts.admin} admin${counts.admin === 1 ? '' : 's'}, ${counts.member} member${counts.member === 1 ? '' : 's'}, ${counts.viewer} viewer${counts.viewer === 1 ? '' : 's'}`
                : `${trip.member_count} ${trip.member_count === 1 ? 'member' : 'members'}`}
            </p>
          </div>
          {canInvite && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="secondary" icon={Link2} onClick={() => setDialog('link')}>
                Create invitation link
              </Button>
              <Button icon={UserPlus} onClick={() => setDialog('invite')}>
                Invite members
              </Button>
            </div>
          )}
        </div>
        {trip.status === 'archived' && isAdmin && (
          <p className="mt-3 text-sm text-ink-soft">This trip is archived, so invitations and role changes are paused.</p>
        )}
      </Card>

      <div role="tablist" aria-label="Member sections" className="flex gap-1 overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-brand-100" onKeyDown={onTabKey}>
        {views.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`members-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={view === id}
            aria-controls="members-panel"
            tabIndex={view === id ? 0 : -1}
            onClick={() => onSelect(id)}
            className={`flex flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold transition ${
              view === id ? 'bg-brand-600 text-white shadow-glow' : 'text-ink-soft hover:bg-brand-50 hover:text-brand-700'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <div id="members-panel" role="tabpanel" aria-labelledby={`members-tab-${view}`}>
        {view === 'members' && <MembersPanel trip={trip} isAdmin={isAdmin} />}
        {view === 'invitations' && <InvitationsPanel trip={trip} onInvite={() => setDialog('invite')} />}
        {view === 'links' && <LinksPanel trip={trip} onCreate={() => setDialog('link')} />}
        {view === 'history' && <HistoryPanel trip={trip} isAdmin={isAdmin} />}
        {view === 'roles' && (
          <Card>
            <RolePermissions myRole={trip.my_role} />
          </Card>
        )}
      </div>

      {canInvite && (
        <>
          <InviteMembersDialog
            open={dialog === 'invite'}
            onClose={() => setDialog(null)}
            trip={trip}
            canInviteAdmins={can(trip, MEMBER_PERMISSIONS.promote)}
          />
          <InvitationLinkDialog open={dialog === 'link'} onClose={() => setDialog(null)} trip={trip} />
        </>
      )}
    </div>
  );
}
