import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState } from '../../test/utils';
import { makeTrip } from '../../test/trips';
import { tripService } from '../../services/tripService';
import { memberService } from '../../services/memberService';
import { settlementService } from '../../services/settlementService';
import { remoteDataChanged } from '../../features/realtime/realtimeActions';

vi.mock('../../services/tripService', () => ({ tripService: { get: vi.fn(), update: vi.fn(), archive: vi.fn() } }));
vi.mock('../../services/memberService', () => ({ memberService: { list: vi.fn(), listInvitations: vi.fn(), listLinks: vi.fn(), roles: vi.fn() } }));
vi.mock('../../services/settlementService', () => ({ settlementService: { list: vi.fn() } }));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

const signedIn = { preloadedState: signedInState() };
const ROLES = [
  { role: 'admin', permissions: ['trip:view', 'expense:add', 'trip:manage_settings'] },
  { role: 'member', permissions: ['trip:view', 'expense:add'] },
  { role: 'viewer', permissions: ['trip:view'] },
];
const empty = { items: [], total: 0, page: 1, page_size: 50, pages: 0, counts: null };

const open = (overrides = {}) => {
  const trip = makeTrip({ name: 'Goa Getaway', ...overrides });
  tripService.get.mockResolvedValue(trip);
  const app = renderApp(`/trips/${trip.id}/settings`, signedIn);
  return { trip, user: userEvent.setup(), ...app };
};
const name = () => screen.findByLabelText('Trip name');
const save = () => screen.getByRole('button', { name: 'Save changes' });

beforeEach(() => {
  vi.clearAllMocks();
  memberService.list.mockResolvedValue(empty);
  memberService.listInvitations.mockResolvedValue(empty);
  memberService.listLinks.mockResolvedValue(empty);
  memberService.roles.mockResolvedValue(ROLES);
  settlementService.list.mockResolvedValue({ items: [], total: 0 });
});

describe('General settings', () => {
  it('saves only what changed, with the version, and stays on the page', async () => {
    const { trip, user, router } = open();
    tripService.update.mockImplementation((id, changes) => Promise.resolve({ ...trip, ...changes, version: 2 }));
    fireEvent.change(await name(), { target: { value: 'Kerala' } });
    await user.click(save());
    expect(await screen.findByText('Trip updated.')).toBeInTheDocument();
    expect(tripService.update).toHaveBeenCalledWith(trip.id, { name: 'Kerala', version: 1 });
    expect(router.state.location.pathname).toBe(`/trips/${trip.id}/settings`);
    expect(screen.getByRole('heading', { level: 1, name: 'Kerala' })).toBeInTheDocument();
    // A second save builds on the first one.
    fireEvent.change(await name(), { target: { value: 'Kerala 2' } });
    await user.click(save());
    await waitFor(() => expect(tripService.update).toHaveBeenLastCalledWith(trip.id, { name: 'Kerala 2', version: 2 }));
    expect(screen.queryByText('Someone else changed this trip')).not.toBeInTheDocument();
  });

  it('does not send invalid details', async () => {
    const { user } = open();
    fireEvent.change(await name(), { target: { value: '  ' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-03-01' } });
    fireEvent.change(screen.getByLabelText('Estimated budget (optional)'), { target: { value: '-5' } });
    await user.click(save());
    expect(screen.getByText('Trip name is required')).toBeInTheDocument();
    expect(screen.getByText('End date cannot be earlier than the start date')).toBeInTheDocument();
    expect(screen.getByText('Budget cannot be negative')).toBeInTheDocument();
    expect(tripService.update).not.toHaveBeenCalled();
  });

  it('says when saving failed and keeps what was typed', async () => {
    const { user } = open();
    tripService.update.mockRejectedValue(apiError(503, 'database_unavailable', 'Nothing was saved; please try again.'));
    fireEvent.change(await name(), { target: { value: 'Kerala' } });
    await user.click(save());
    expect((await screen.findAllByText('Nothing was saved; please try again.')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Trip updated.')).not.toBeInTheDocument();
    expect(await name()).toHaveValue('Kerala');
  });

  const changeElsewhere = async (store, trip, changes) => {
    tripService.get.mockResolvedValue({ ...trip, ...changes, version: 2 });
    act(() => {
      store.dispatch(remoteDataChanged({ tripIds: [trip.id] }));
    });
    await waitFor(() => expect(store.getState().trips.entities[trip.id].version).toBe(2));
  };

  it("shows another admin's change when nothing was typed yet", async () => {
    const { trip, store } = open();
    await name();
    await changeElsewhere(store, trip, { name: 'Renamed elsewhere' });
    await waitFor(async () => expect(await name()).toHaveValue('Renamed elsewhere'));
  });

  it("never overwrites another admin's change with a half-typed one", async () => {
    const { trip, store, user } = open();
    fireEvent.change(await name(), { target: { value: 'Mine' } });
    await changeElsewhere(store, trip, { name: 'Theirs' });
    expect(await screen.findByText('Someone else changed this trip')).toBeInTheDocument();
    expect(await name()).toHaveValue('Mine');
    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    await waitFor(async () => expect(await name()).toHaveValue('Theirs'));
  });

  it('cannot be edited while the trip is archived', async () => {
    open({ status: 'archived' });
    expect(await screen.findByText('Restore it below to change its details.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Trip name')).not.toBeInTheDocument();
  });
});

describe('Member settings', () => {
  it('manages members, invitations and links in place', async () => {
    const { user, router, trip } = open({ permissions: [...makeTrip().permissions, 'member:invite', 'member:view'] });
    expect(await screen.findByRole('button', { name: 'Invite members' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Invitations' }));
    expect(await screen.findByText('No email invitations yet')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Links' }));
    expect(await screen.findByText('No invitation links yet')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/trips/${trip.id}/settings`);
  });
});

describe('Permissions', () => {
  it('shows the policy the server reports', async () => {
    open();
    const table = await screen.findByRole('table', { name: 'Permissions of each role' });
    const row = (text) => within(table).getByRole('row', { name: new RegExp(text) });
    const cells = (text) => within(row(text)).getAllByRole('cell').map((c) => c.textContent);
    expect(cells('See the trip')).toEqual(['Yes', 'Yes', 'Yes']);
    expect(cells('Add expenses')).toEqual(['Yes', 'Yes', 'No']);
    expect(cells('Change trip settings')).toEqual(['Yes', 'No', 'No']);
  });

  it('is open to viewers on the members page', async () => {
    const trip = makeTrip({ role: 'viewer' });
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}/members?view=roles`, signedIn);
    expect(await screen.findByRole('table', { name: 'Permissions of each role' })).toBeInTheDocument();
    expect(screen.getByText("You're a viewer of this trip.")).toBeInTheDocument();
  });

  it('can be retried when loading fails', async () => {
    memberService.roles.mockRejectedValueOnce(apiError(503, 'database_unavailable', 'Unavailable.'));
    const { user } = open();
    const alert = (await screen.findByText("We couldn't load the permissions")).closest('[role=alert]');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Permissions of each role' })).toBeInTheDocument();
  });
});

describe('Archiving', () => {
  it('warns about payments nobody can confirm afterwards', async () => {
    settlementService.list.mockResolvedValue({ items: [{}], total: 2 });
    const { user, trip } = open();
    await user.click(await screen.findByRole('button', { name: 'Archive trip' }));
    expect(await screen.findByText('2 payments are waiting for confirmation')).toBeInTheDocument();
    expect(settlementService.list).toHaveBeenCalledWith(trip.id, { statuses: ['pending'], pageSize: 1 });
    expect(tripService.archive).not.toHaveBeenCalled();
  });
});
