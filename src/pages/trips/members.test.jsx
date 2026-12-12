import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../../test/utils';
import { makeTrip } from '../../test/trips';
import { tripService } from '../../services/tripService';
import { memberService } from '../../services/memberService';

vi.mock('../../services/tripService', () => ({
  tripService: { get: vi.fn(), list: vi.fn(), listArchived: vi.fn(), stats: vi.fn() },
}));
vi.mock('../../services/memberService', () => ({
  memberService: {
    list: vi.fn(),
    get: vi.fn(),
    changeRole: vi.fn(),
    remove: vi.fn(),
    leave: vi.fn(),
    activity: vi.fn(),
    invite: vi.fn(),
    listInvitations: vi.fn(),
    resendInvitation: vi.fn(),
    revokeInvitation: vi.fn(),
    createLink: vi.fn(),
    listLinks: vi.fn(),
    regenerateLink: vi.fn(),
    revokeLink: vi.fn(),
    preview: vi.fn(),
    accept: vi.fn(),
    decline: vi.fn(),
    mine: vi.fn(),
    acceptMine: vi.fn(),
    declineMine: vi.fn(),
  },
}));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn().mockResolvedValue({}) } }));

const signedIn = { preloadedState: signedInState() };
const ADMIN_EXTRA = ['member:invite', 'member:view', 'activity:view'];

const person = (id, full_name, email = null) => ({ id, full_name, avatar_id: null, email });
const member = (overrides = {}) => ({
  id: `m-${overrides.user?.full_name ?? 'x'}`,
  user: person('u1', 'Alex Rivera', 'alex@example.com'),
  role: 'admin',
  status: 'active',
  joined_at: '2026-12-01T10:00:00Z',
  added_by: null,
  removed_at: null,
  is_me: false,
  is_creator: false,
  ...overrides,
});
const listOf = (items, counts) => ({
  items,
  total: items.length,
  page: 1,
  page_size: 50,
  pages: items.length ? 1 : 0,
  counts: counts ?? { admin: 1, member: items.length - 1, viewer: 0, total: items.length },
});
const invitation = (overrides = {}) => ({
  id: 'inv-1',
  invitation_type: 'email',
  email: 'bob@example.com',
  role: 'member',
  status: 'pending',
  invited_by: person('u1', 'Alex Rivera'),
  expires_at: '2030-01-08T10:00:00Z',
  created_at: '2026-12-08T10:00:00Z',
  accepted_at: null,
  declined_at: null,
  revoked_at: null,
  max_uses: null,
  use_count: 0,
  delivery_status: 'sent',
  send_count: 1,
  last_sent_at: '2026-12-08T10:00:00Z',
  can_resend: true,
  ...overrides,
});

const me = member({ id: 'm-me', user: person(testUser.id, 'Alex Rivera', 'alex@example.com'), is_me: true, is_creator: true });
const bob = member({ id: 'm-bob', user: person('u2', 'Bob Stone', 'bob@example.com'), role: 'member', added_by: person('u1', 'Alex Rivera') });
const vee = member({ id: 'm-vee', user: person('u3', 'Vee Viewer', 'vee@example.com'), role: 'viewer' });

function adminTrip(overrides = {}) {
  const trip = makeTrip({ name: 'Goa Getaway', member_count: 3, ...overrides });
  trip.permissions = [...trip.permissions, ...ADMIN_EXTRA];
  return trip;
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  memberService.list.mockResolvedValue(listOf([me, bob, vee], { admin: 1, member: 1, viewer: 1, total: 3 }));
  memberService.activity.mockResolvedValue(listOf([]));
  memberService.listInvitations.mockResolvedValue({ ...listOf([]), counts: {} });
  memberService.listLinks.mockResolvedValue({ ...listOf([]), counts: {} });
  memberService.mine.mockResolvedValue([]);
  tripService.list.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 4, pages: 0 });
  tripService.stats.mockResolvedValue({ upcoming: 0, active: 0, completed: 0, archived: 0, total: 0 });
});

async function openMembers(trip, path = '') {
  tripService.get.mockResolvedValue(trip);
  const utils = renderApp(`/trips/${trip.id}/members${path}`, signedIn);
  await screen.findByRole('heading', { name: 'Trip members' });
  return utils;
}

describe('Members page', () => {
  it('lists members with role badges, emails and counts for admins', async () => {
    const trip = adminTrip();
    await openMembers(trip);
    const list = await screen.findByRole('list', { name: 'Trip members' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('You')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Creator')).toBeInTheDocument();
    expect(within(rows[1]).getByText('bob@example.com')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Member')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Viewer')).toBeInTheDocument();
    expect(rows[0].querySelector('[data-role="admin"]')).toHaveTextContent('Admin'); // crown + readable text
    expect(screen.getByText(/3 members · 1 admin, 1 member, 1 viewer/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Invite members' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Invitations/ })).toBeInTheDocument();
    expect(memberService.list).toHaveBeenCalledWith(trip.id, { page: 1, pageSize: 100 });
  });

  it('shows viewers a read-only page with only "Leave trip" for themselves', async () => {
    const trip = makeTrip({ role: 'viewer', permissions: ['trip:view', 'member:view', 'activity:view'] });
    memberService.list.mockResolvedValue(
      listOf([member({ user: person('u1', 'Alex Rivera') }), { ...vee, is_me: true }]),
    );
    const user = userEvent.setup();
    await openMembers(trip);
    await screen.findByText('Vee Viewer');
    expect(screen.queryByRole('button', { name: 'Invite members' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Invitations/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Links/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Actions for Alex Rivera' }));
    expect(screen.getByRole('menuitem', { name: 'View details' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Change role' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Remove from trip' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Actions for Vee Viewer' }));
    expect(screen.getByRole('menuitem', { name: 'Leave trip' })).toBeInTheDocument();
  });

  it('shows a loading state, then an error with a working retry', async () => {
    let reject;
    memberService.list.mockImplementationOnce(() => new Promise((_, r) => { reject = r; }));
    const trip = adminTrip();
    const user = userEvent.setup();
    await openMembers(trip);
    expect(screen.getByRole('status', { name: 'Loading members' })).toBeInTheDocument();
    reject(apiError(500, 'internal_error', 'Server is down.'));
    expect(await screen.findByText("We couldn't load members")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Bob Stone')).toBeInTheDocument();
  });

  it('changes a member role through the dialog', async () => {
    const trip = adminTrip();
    memberService.changeRole.mockResolvedValue({ ...bob, role: 'admin' });
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(await screen.findByRole('button', { name: 'Actions for Bob Stone' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change role' }));
    const dialog = screen.getByRole('dialog', { name: "Change Bob Stone's role" });
    await user.click(within(dialog).getByRole('radio', { name: /Admin/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save role' }));
    await waitFor(() => expect(memberService.changeRole).toHaveBeenCalledWith(trip.id, 'm-bob', 'admin'));
    expect(await screen.findByText('Bob Stone is now an Admin.')).toBeInTheDocument();
    await waitFor(() => expect(memberService.list).toHaveBeenCalledTimes(2)); // refetched (stale)
  });

  it('shows the backend error when the role change is refused', async () => {
    const trip = adminTrip();
    memberService.changeRole.mockRejectedValue(apiError(409, 'last_admin', "You're the only admin."));
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(await screen.findByRole('button', { name: 'Actions for Alex Rivera' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change role' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText(/lose admin rights/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: /Member/ }));
    expect(within(dialog).getByText(/lose admin rights/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save role' }));
    expect(await within(dialog).findByText("You're the only admin.")).toBeInTheDocument();
  });

  it('removes a member after confirmation', async () => {
    const trip = adminTrip();
    memberService.remove.mockResolvedValue('m-bob');
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(await screen.findByRole('button', { name: 'Actions for Bob Stone' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from trip' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove Bob Stone?' });
    expect(within(dialog).getByText(/lose access to “Goa Getaway” immediately/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(memberService.remove).toHaveBeenCalledWith(trip.id, 'm-bob'));
    expect(await screen.findByText('Bob Stone was removed from the trip.')).toBeInTheDocument();
  });

  it('explains why the last admin cannot leave', async () => {
    const trip = adminTrip();
    memberService.leave.mockRejectedValue(apiError(409, 'last_admin', "You're the only admin. Make someone else an admin before leaving this trip."));
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(await screen.findByRole('button', { name: 'Actions for Alex Rivera' }));
    await user.click(screen.getByRole('menuitem', { name: 'Leave trip' }));
    await user.click(screen.getByRole('button', { name: 'Leave trip' }));
    expect(await screen.findByText(/Make someone else an admin before leaving/)).toBeInTheDocument();
  });

  it('leaving navigates away and drops the trip from the cache', async () => {
    const trip = makeTrip({ role: 'viewer', permissions: ['trip:view', 'member:view'] });
    memberService.list.mockResolvedValue(listOf([{ ...vee, is_me: true }]));
    memberService.leave.mockResolvedValue({ message: 'You left the trip.' });
    const user = userEvent.setup();
    const { router, store } = await openMembers(trip);
    await user.click(await screen.findByRole('button', { name: 'Actions for Vee Viewer' }));
    await user.click(screen.getByRole('menuitem', { name: 'Leave trip' }));
    await user.click(screen.getByRole('button', { name: 'Leave trip' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/trips'));
    expect(store.getState().trips.entities[trip.id]).toBeUndefined();
    expect(store.getState().members.byTrip[trip.id]).toBeUndefined();
  });
});

describe('Invite members dialog', () => {
  it('validates, supports several emails and reports each outcome', async () => {
    const trip = adminTrip();
    memberService.invite.mockResolvedValue({
      invited: 1,
      failed: 1,
      results: [
        { email: 'sam@example.com', outcome: 'invited', message: 'Invitation email sent.', invitation: invitation() },
        { email: 'kim@example.com', outcome: 'email_failed', message: "Invitation created, but the email couldn't be sent right now." },
      ],
    });
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(screen.getByRole('button', { name: 'Invite members' }));
    const dialog = screen.getByRole('dialog', { name: 'Invite members' });

    await user.click(within(dialog).getByRole('button', { name: 'Send invitations' }));
    expect(within(dialog).getByText('Enter an email address')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Email address'), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Send invitations' }));
    expect(within(dialog).getByText('Enter a valid email address')).toBeInTheDocument();
    expect(memberService.invite).not.toHaveBeenCalled();

    await user.clear(within(dialog).getByLabelText('Email address'));
    await user.type(within(dialog).getByLabelText('Email address'), 'sam@example.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add another email' }));
    await user.type(within(dialog).getByLabelText('Email address 2'), 'kim@example.com');
    const role = within(dialog).getByLabelText('Role');
    expect(within(role).getAllByRole('option').map((o) => o.value)).toEqual(['member', 'viewer', 'admin']);
    await user.selectOptions(role, 'viewer');
    await user.click(within(dialog).getByRole('button', { name: 'Send invitations' }));

    await waitFor(() => expect(memberService.invite).toHaveBeenCalledWith(trip.id, ['sam@example.com', 'kim@example.com'], 'viewer'));
    const results = await screen.findByRole('list', { name: 'Invitation results' });
    expect(within(results).getByText('Invited')).toBeInTheDocument();
    expect(within(results).getByText('Created, email failed')).toBeInTheDocument();
    expect(screen.getByText('1 invitation sent.')).toBeInTheDocument();
  });

  it('shows request errors without losing the form', async () => {
    const trip = adminTrip();
    memberService.invite.mockRejectedValue(apiError(429, 'rate_limited', 'Too many attempts.'));
    const user = userEvent.setup();
    await openMembers(trip);
    await user.click(screen.getByRole('button', { name: 'Invite members' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email address'), 'sam@example.com');
    await user.click(within(dialog).getByRole('button', { name: 'Send invitations' }));
    expect(await within(dialog).findByText('Too many attempts.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Email address')).toHaveValue('sam@example.com');
  });
});

describe('Shareable links', () => {
  it('generates a link, copies it, and keeps it visible for this session only', async () => {
    const trip = adminTrip();
    const user = userEvent.setup(); // installs its own clipboard stub, so ours goes after it
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const url = 'http://localhost:5173/invite?token=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
    const link = invitation({ id: 'link-1', invitation_type: 'shareable_link', email: null, max_uses: 25, delivery_status: null });
    memberService.createLink.mockResolvedValue({ invitation: link, url });
    memberService.listLinks.mockResolvedValue({ ...listOf([link]), counts: { pending: 1 } });
    await openMembers(trip);

    await user.click(screen.getByRole('button', { name: 'Create invitation link' }));
    const dialog = screen.getByRole('dialog', { name: 'Create an invitation link' });
    expect(within(within(dialog).getByLabelText('People join as')).queryByRole('option', { name: /Admin/ })).not.toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Link expires after'), '3');
    await user.selectOptions(within(dialog).getByLabelText('Usage limit'), '10');
    await user.click(within(dialog).getByRole('button', { name: 'Generate link' }));
    await waitFor(() =>
      expect(memberService.createLink).toHaveBeenCalledWith(trip.id, { role: 'member', expires_in_days: 3, max_uses: 10 }),
    );

    const ready = await screen.findByRole('dialog', { name: 'Your invitation link is ready' });
    expect(within(ready).getByLabelText('Invitation link')).toHaveValue(url);
    await user.click(within(ready).getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(url);
    expect(await within(ready).findByText('Link copied to your clipboard.')).toBeInTheDocument();
    await user.click(within(ready).getByRole('button', { name: 'Done' }));

    await user.click(screen.getByRole('tab', { name: /Links/ }));
    const links = await screen.findByRole('list', { name: 'Invitation links' });
    expect(within(links).getByText('0 of 25 uses')).toBeInTheDocument();
    expect(within(links).getByLabelText('Link (shown during this session only)')).toHaveValue(url);
  });

  it('falls back when the Clipboard API is unavailable', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = vi.fn().mockReturnValue(true);
    const trip = adminTrip();
    const link = invitation({ id: 'link-2', invitation_type: 'shareable_link', email: null });
    memberService.createLink.mockResolvedValue({ invitation: link, url: 'http://x/invite?token=tok' });
    await openMembers(trip);
    await user.click(screen.getByRole('button', { name: 'Create invitation link' }));
    await user.click(screen.getByRole('button', { name: 'Generate link' }));
    await user.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(await screen.findByText('Copied!')).toBeInTheDocument();
  });

  it('revokes and regenerates links after confirmation', async () => {
    const trip = adminTrip();
    const link = invitation({ id: 'link-3', invitation_type: 'shareable_link', email: null, max_uses: 5, use_count: 2 });
    memberService.listLinks.mockResolvedValue({ ...listOf([link]), counts: { pending: 1 } });
    memberService.regenerateLink.mockResolvedValue({ invitation: link, url: 'http://x/invite?token=new-token-value-123456' });
    memberService.revokeLink.mockResolvedValue({ ...link, status: 'revoked' });
    const user = userEvent.setup();
    await openMembers(trip, '?view=links');
    expect(await screen.findByText('2 of 5 uses')).toBeInTheDocument();
    expect(screen.getByText(/only shown right after it's created/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Regenerate' }));
    await user.click(screen.getByRole('button', { name: 'Regenerate link' }));
    await waitFor(() => expect(memberService.regenerateLink).toHaveBeenCalledWith(trip.id, 'link-3'));
    expect(await screen.findByLabelText('Link (shown during this session only)')).toHaveValue('http://x/invite?token=new-token-value-123456');

    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await user.click(screen.getByRole('button', { name: 'Revoke link' }));
    await waitFor(() => expect(memberService.revokeLink).toHaveBeenCalledWith(trip.id, 'link-3'));
  });
});

describe('Invitation management', () => {
  it('lists invitations by status, resends and revokes', async () => {
    const trip = adminTrip();
    memberService.listInvitations.mockResolvedValue({
      ...listOf([
        invitation({ delivery_status: 'failed' }),
        invitation({ id: 'inv-2', email: 'old@example.com', status: 'expired', can_resend: false }),
      ]),
      counts: { pending: 1, expired: 1 },
    });
    memberService.resendInvitation.mockResolvedValue({ invitation: invitation(), delivery_status: 'sent', message: 'Invitation email sent again.' });
    memberService.revokeInvitation.mockResolvedValue(invitation({ status: 'revoked' }));
    const user = userEvent.setup();
    await openMembers(trip, '?view=invitations');

    const list = await screen.findByRole('list', { name: 'Email invitations' });
    expect(within(list).getByText('Email failed to send. Use Resend to retry.')).toBeInTheDocument();
    expect(within(list).getAllByRole('button', { name: 'Resend' })).toHaveLength(1); // only pending ones

    await user.click(screen.getByRole('button', { name: /^expired/ }));
    expect(screen.queryByText('bob@example.com')).not.toBeInTheDocument();
    expect(screen.getByText('old@example.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^all/ }));

    await user.click(screen.getByRole('button', { name: 'Resend' }));
    await waitFor(() => expect(memberService.resendInvitation).toHaveBeenCalledWith(trip.id, 'inv-1'));
    expect(await screen.findByText('Invitation email sent again.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await user.click(screen.getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(memberService.revokeInvitation).toHaveBeenCalledWith(trip.id, 'inv-1'));
    expect(await screen.findByText('Invitation for bob@example.com revoked.')).toBeInTheDocument();
  });

  it('shows membership history', async () => {
    const trip = adminTrip();
    memberService.activity.mockResolvedValue(
      listOf([
        { id: 'a1', action: 'member_role_changed', actor: person('u1', 'Alex Rivera'), target: person('u2', 'Bob Stone'), details: { from_role: 'member', to_role: 'admin' }, created_at: '2026-12-09T10:00:00Z' },
        { id: 'a2', action: 'member_invited', actor: person('u1', 'Alex Rivera'), target: null, details: { email: 'bob@example.com', role: 'member' }, created_at: '2026-12-08T10:00:00Z' },
      ]),
    );
    await openMembers(trip, '?view=history');
    expect(await screen.findByText("Alex Rivera changed Bob Stone's role from Member to Admin")).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera invited bob@example.com as Member')).toBeInTheDocument();
  });
});

describe('Trip overview members card', () => {
  it('shows member avatars and shortcuts', async () => {
    const trip = adminTrip();
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}`, signedIn);
    const card = (await screen.findByRole('list', { name: 'Some trip members' })).closest('section');
    expect(within(card).getByText('Bob Stone')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /View all members/ })).toHaveAttribute('href', `/trips/${trip.id}/members`);
    expect(within(card).getByRole('link', { name: 'Invite members' })).toBeInTheDocument();
  });
});

// --- Invitation acceptance page ---------------------------------------------------------------

const TOKEN = 'tok_' + 'a'.repeat(40);
const preview = (overrides = {}) => ({
  invitation_type: 'email',
  status: 'pending',
  role: 'member',
  expires_at: '2030-01-08T10:00:00Z',
  trip: { name: 'Goa Getaway', destination: 'Goa, India', cover_id: 'cover-beach', start_date: '2030-03-10', end_date: '2030-03-14', member_count: 3 },
  invited_by: person('u9', 'Priya Sharma'),
  email_hint: 'al***@example.com',
  viewer_email_matches: true,
  already_member: false,
  trip_id: null,
  ...overrides,
});

describe('Invitation page', () => {
  it('shows the invitation to signed-out visitors with sign-in and register actions', async () => {
    memberService.preview.mockResolvedValue(preview({ viewer_email_matches: null, already_member: null }));
    renderApp(`/invite?token=${TOKEN}`);
    expect(await screen.findByRole('heading', { name: 'Goa Getaway' })).toBeInTheDocument();
    expect(screen.getByText('Priya Sharma')).toBeInTheDocument();
    expect(screen.getByText('al***@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in to accept' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
    expect(memberService.preview).toHaveBeenCalledWith(TOKEN);
    expect(sessionStorage.getItem('tripzy.pendingInvite')).toBe(TOKEN); // survives the sign-in round trip
  });

  it('lets a signed-in invitee accept and opens the trip', async () => {
    memberService.preview.mockResolvedValue(preview());
    memberService.accept.mockResolvedValue({ trip_id: 'trip-123', role: 'member', message: 'Welcome aboard! You joined Goa Getaway.' });
    tripService.get.mockResolvedValue(makeTrip({ id: 'trip-123' }));
    const user = userEvent.setup();
    const { router } = renderApp(`/invite?token=${TOKEN}`, signedIn);
    await user.click(await screen.findByRole('button', { name: 'Accept invitation' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/trips/trip-123'));
    expect(memberService.accept).toHaveBeenCalledWith(TOKEN);
    expect(sessionStorage.getItem('tripzy.pendingInvite')).toBeNull();
  });

  it('declines', async () => {
    memberService.preview.mockResolvedValue(preview());
    memberService.decline.mockResolvedValue({ message: 'Invitation declined. The trip admin will see that you said no.' });
    const user = userEvent.setup();
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    await user.click(await screen.findByRole('button', { name: 'Decline' }));
    expect(await screen.findByRole('heading', { name: 'Invitation declined' })).toBeInTheDocument();
    expect(memberService.decline).toHaveBeenCalledWith(TOKEN);
  });

  it.each([
    ['expired', 'This invitation has expired'],
    ['revoked', 'This invitation was cancelled'],
    ['used_up', 'This link is full'],
    ['accepted', 'Invitation already accepted'],
  ])('shows the %s state without accept buttons', async (status, text) => {
    memberService.preview.mockResolvedValue(preview({ status }));
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });

  it('explains an email mismatch and offers to switch account', async () => {
    memberService.preview.mockResolvedValue(preview({ viewer_email_matches: false }));
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    expect(await screen.findByText('This invitation is for a different account')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });

  it('recognises existing members', async () => {
    memberService.preview.mockResolvedValue(preview({ already_member: true, trip_id: 'trip-9' }));
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    expect(await screen.findByText("You're already a member of this trip")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open trip' })).toHaveAttribute('href', '/trips/trip-9');
  });

  it('handles invalid, missing and unreachable invitations', async () => {
    memberService.preview.mockRejectedValueOnce(apiError(404, 'invitation_not_found', 'Invalid.'));
    const first = renderApp(`/invite?token=${TOKEN}`);
    expect(await screen.findByText("This invitation link isn't valid")).toBeInTheDocument();
    first.unmount();
    sessionStorage.clear();

    const second = renderApp('/invite');
    expect(await screen.findByText('Invitation link missing')).toBeInTheDocument();
    second.unmount();

    const network = new Error('Network Error');
    memberService.preview.mockRejectedValueOnce(network).mockResolvedValueOnce(preview());
    const user = userEvent.setup();
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    expect(await screen.findByText("We couldn't open this invitation")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Accept invitation' })).toBeInTheDocument();
  });

  it('refreshes the state when accepting fails because the invitation expired meanwhile', async () => {
    memberService.preview.mockResolvedValueOnce(preview()).mockResolvedValueOnce(preview({ status: 'expired' }));
    memberService.accept.mockRejectedValue(apiError(410, 'invitation_expired', 'Expired.'));
    const user = userEvent.setup();
    renderApp(`/invite?token=${TOKEN}`, signedIn);
    await user.click(await screen.findByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByText('This invitation has expired')).toBeInTheDocument();
  });
});

describe('Dashboard invitations', () => {
  it('accepts a pending email invitation from the dashboard', async () => {
    memberService.mine.mockResolvedValue([
      { id: 'inv-7', role: 'viewer', expires_at: '2030-01-08T10:00:00Z', created_at: '2026-12-08T10:00:00Z', trip: preview().trip, invited_by: person('u9', 'Priya Sharma') },
    ]);
    memberService.acceptMine.mockResolvedValue({ trip_id: 'trip-77', role: 'viewer', message: 'Welcome aboard!' });
    tripService.get.mockResolvedValue(makeTrip({ id: 'trip-77' }));
    const user = userEvent.setup();
    const { router } = renderApp('/dashboard', signedIn);
    expect(await screen.findByRole('heading', { name: 'Trip invitations' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept invitation to Goa Getaway' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/trips/trip-77'));
    expect(memberService.acceptMine).toHaveBeenCalledWith('inv-7');
  });
});
