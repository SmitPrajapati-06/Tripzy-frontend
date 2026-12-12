import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState } from '../../test/utils';
import { makeTrip, page, stats } from '../../test/trips';
import { tripService } from '../../services/tripService';

vi.mock('../../services/tripService', () => ({
  tripService: {
    list: vi.fn(),
    listArchived: vi.fn(),
    stats: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    changeStatus: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
    remove: vi.fn(),
  },
}));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn().mockResolvedValue({}) } }));
vi.mock('../../services/memberService', () => ({
  memberService: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 50, pages: 0, counts: null }),
    mine: vi.fn().mockResolvedValue([]),
    roles: vi.fn().mockResolvedValue([]),
  },
}));

const signedIn = { preloadedState: signedInState() };

beforeEach(() => {
  vi.clearAllMocks();
  tripService.stats.mockResolvedValue(stats());
  tripService.list.mockResolvedValue(page([]));
  tripService.listArchived.mockResolvedValue(page([]));
});

describe('My trips', () => {
  it('lists trips with real card details and status counts', async () => {
    const goa = makeTrip({ name: 'Goa Getaway', member_count: 3, estimated_budget: '45000.00' });
    const ladakh = makeTrip({ name: 'Ladakh Ride', destination: 'Leh', status: 'active', estimated_budget: null });
    tripService.list.mockResolvedValue(page([goa, ladakh]));
    tripService.stats.mockResolvedValue(stats({ upcoming: 1, active: 1, archived: 2, total: 2 }));

    renderApp('/trips', signedIn);

    const card = (await screen.findByRole('link', { name: 'Goa Getaway' })).closest('article');
    expect(within(card).getByText('Goa, India')).toBeInTheDocument();
    expect(within(card).getByText('Upcoming')).toBeInTheDocument();
    expect(within(card).getByText('₹45,000')).toBeInTheDocument();
    expect(within(card).getByText('3')).toBeInTheDocument(); // member count from the API
    expect(within(card).getByLabelText("Alex Rivera's initials")).toBeInTheDocument();

    const second = screen.getByRole('link', { name: 'Ladakh Ride' }).closest('article');
    expect(within(second).getByText('No budget set')).toBeInTheDocument();
    expect(within(second).getByText('Active')).toBeInTheDocument();

    expect(await screen.findByRole('link', { name: /Archived \(2\)/ })).toHaveAttribute('href', '/trips/archived');
    expect(screen.getByRole('tab', { name: /All trips\s*2/ })).toHaveAttribute('aria-selected', 'true');
    expect(tripService.list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'created_at', order: 'desc', page: 1, pageSize: 12, statuses: undefined }),
    );
  });

  it('shows the empty state with a create button', async () => {
    renderApp('/trips', signedIn);
    expect(await screen.findByText('No trips yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your first trip' })).toHaveAttribute('href', '/trips/new');
  });

  it('shows an error with a working retry', async () => {
    tripService.list.mockRejectedValueOnce(apiError(500, 'internal_error', 'Server exploded.'));
    tripService.list.mockResolvedValueOnce(page([makeTrip({ name: 'Recovered Trip' })]));
    const user = userEvent.setup();
    renderApp('/trips', signedIn);

    expect(await screen.findByText("We couldn't load your trips")).toBeInTheDocument();
    expect(screen.getByText('Server exploded.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Recovered Trip' })).toBeInTheDocument();
  });

  it('searches (debounced), shows a no-match state and clears filters', async () => {
    tripService.list.mockImplementation(async (query) => (query.q ? page([]) : page([makeTrip({ name: 'Goa Getaway' })])));
    const user = userEvent.setup();
    const { router } = renderApp('/trips', signedIn);
    await screen.findByRole('link', { name: 'Goa Getaway' });

    await user.type(screen.getByLabelText('Search trips'), 'zzz');
    expect(await screen.findByText('No trips match your search')).toBeInTheDocument();
    expect(tripService.list).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'zzz', page: 1 }));
    // Typing three letters produced one request, not three.
    expect(tripService.list.mock.calls.filter(([q]) => q.q).length).toBe(1);
    expect(router.state.location.search).toBe('?q=zzz');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('link', { name: 'Goa Getaway' })).toBeInTheDocument();
    expect(screen.getByLabelText('Search trips')).toHaveValue('');
  });

  it('filters by status tab, destination and sort through the API', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/trips', signedIn);
    await screen.findByText('No trips yet');

    await user.click(screen.getByRole('tab', { name: /Active/ }));
    await waitFor(() => expect(tripService.list).toHaveBeenLastCalledWith(expect.objectContaining({ statuses: ['active'] })));
    expect(await screen.findByText('No active trips')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Sort trips'), 'name:asc');
    await waitFor(() => expect(tripService.list).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'name', order: 'asc' })));

    await user.type(screen.getByLabelText('Destination'), 'Goa');
    await waitFor(() =>
      expect(tripService.list).toHaveBeenLastCalledWith(expect.objectContaining({ destination: 'Goa', statuses: ['active'] })),
    );
    expect(router.state.location.search).toContain('status=active');
  });

  it('paginates with the backend page metadata', async () => {
    const items = Array.from({ length: 12 }, (_, i) => makeTrip({ name: `Trip page1 ${i}` }));
    tripService.list.mockImplementation(async (q) =>
      q.page === 2 ? page([makeTrip({ name: 'Last One' })], { total: 13, page: 2 }) : page(items, { total: 13 }),
    );
    const user = userEvent.setup();
    window.scrollTo = vi.fn();
    renderApp('/trips', signedIn);
    expect(await screen.findByText('1 / 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('link', { name: 'Last One' })).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('lists archived trips separately', async () => {
    tripService.listArchived.mockResolvedValue(page([makeTrip({ name: 'Old Trip', status: 'archived' })]));
    renderApp('/trips/archived', signedIn);
    const card = (await screen.findByRole('link', { name: 'Old Trip' })).closest('article');
    expect(within(card).getByText('Archived')).toBeInTheDocument();
    expect(tripService.list).not.toHaveBeenCalled();
  });
});

describe('Create trip', () => {
  const fill = async (user) => {
    await user.type(screen.getByLabelText('Trip name'), '  Goa   Getaway ');
    await user.type(screen.getByLabelText('Destination'), 'Goa, India');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2030-03-10' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-03-14' } });
  };

  it('validates required fields, cover and dates before calling the API', async () => {
    const user = userEvent.setup();
    renderApp('/trips/new', signedIn);
    await user.click(await screen.findByRole('button', { name: 'Create trip' }));
    expect(await screen.findByText('Trip name is required')).toBeInTheDocument();
    expect(screen.getByText('Destination is required')).toBeInTheDocument();
    expect(screen.getByText('Choose a cover image')).toBeInTheDocument();
    expect(screen.getByText('Start date is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2030-03-10' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-03-01' } });
    await user.type(screen.getByLabelText('Estimated budget (optional)'), '12.345');
    await user.click(screen.getByRole('button', { name: 'Create trip' }));
    expect(await screen.findByText('End date cannot be earlier than the start date')).toBeInTheDocument();
    expect(screen.getByText('Enter an amount with up to 2 decimal places')).toBeInTheDocument();
    expect(tripService.create).not.toHaveBeenCalled();
  });

  it('creates a trip with a selected cover and opens it', async () => {
    const created = makeTrip({ name: 'Goa Getaway', cover_id: 'cover-mountains' });
    tripService.create.mockResolvedValue(created);
    tripService.get.mockResolvedValue(created);
    const user = userEvent.setup();
    const { router, store } = renderApp('/trips/new', signedIn);
    await screen.findByLabelText('Trip name');
    await fill(user);
    await user.click(screen.getByRole('radio', { name: 'Misty Peaks' }));
    expect(screen.getByRole('radio', { name: 'Misty Peaks' })).toBeChecked();
    expect(screen.getByAltText('Misty Peaks cover preview')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Estimated budget (optional)'), '45,000.50');
    await user.type(screen.getByLabelText('Description (optional)'), 'Beach   time\n\n\n\nand food');
    await user.click(screen.getByRole('button', { name: 'Create trip' }));

    await waitFor(() => expect(tripService.create).toHaveBeenCalledTimes(1));
    const [payload, key] = tripService.create.mock.calls[0];
    expect(payload).toEqual({
      name: 'Goa Getaway',
      destination: 'Goa, India',
      description: 'Beach time\n\nand food',
      cover_id: 'cover-mountains',
      start_date: '2030-03-10',
      end_date: '2030-03-14',
      estimated_budget: '45000.50',
      currency: 'INR',
    });
    expect(payload).not.toHaveProperty('created_by'); // ownership comes from the session
    expect(key).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${created.id}`));
    expect(await screen.findByText('"Goa Getaway" is ready. Bon voyage!')).toBeInTheDocument();
    expect(store.getState().trips.lists.main.stale).toBe(true);
  });

  it('reuses the same idempotency key when retrying after a failure', async () => {
    tripService.create
      .mockRejectedValueOnce(apiError(422, 'validation_error', 'Destination is too long', [{ field: 'destination', message: 'Too long here' }]))
      .mockResolvedValueOnce(makeTrip());
    tripService.get.mockResolvedValue(makeTrip());
    const user = userEvent.setup();
    renderApp('/trips/new', signedIn);
    await screen.findByLabelText('Trip name');
    await fill(user);
    await user.click(screen.getByRole('radio', { name: 'Sunny Beach' }));
    await user.click(screen.getByRole('button', { name: 'Create trip' }));
    expect(await screen.findByText('Too long here')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create trip' }));
    await waitFor(() => expect(tripService.create).toHaveBeenCalledTimes(2));
    expect(tripService.create.mock.calls[0][1]).toBe(tripService.create.mock.calls[1][1]);
  });
});

describe('Trip details', () => {
  it('shows the overview with real data, the members tab and disabled future modules', async () => {
    const trip = makeTrip({ name: 'Goa Getaway', description: 'Sun and sand', member_count: 2 });
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}`, signedIn);

    expect(await screen.findByRole('heading', { level: 1, name: 'Goa Getaway' })).toBeInTheDocument();
    expect(await screen.findByText('Sun and sand')).toBeInTheDocument();
    expect(screen.getAllByText('2 members').length).toBeGreaterThan(0);
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('₹45,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Members/ })).toHaveAttribute('href', `/trips/${trip.id}/members`);
    expect(screen.queryByTitle('Members is coming soon')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Expenses' })).toHaveAttribute('href', `/trips/${trip.id}/expenses`);
    expect(screen.queryByTitle('Expenses is coming soon')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settlements' })).toHaveAttribute('href', `/trips/${trip.id}/settlements`);
    expect(screen.queryByTitle('Settlements is coming soon')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', `/trips/${trip.id}/reports`);
    expect(screen.getByRole('link', { name: /Settings/ })).toHaveAttribute('href', `/trips/${trip.id}/settings`);
    expect(screen.getByRole('link', { name: 'Edit trip' })).toBeInTheDocument();
  });

  it('hides management for viewers', async () => {
    const trip = makeTrip({ role: 'viewer', name: 'Shared Trip' });
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}/settings`, signedIn);
    expect(await screen.findByText('Settings are for trip admins')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit trip' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Settings/ })).not.toBeInTheDocument();
  });

  it('shows not found for trips the user cannot access, without leaking data', async () => {
    tripService.get.mockRejectedValue(apiError(404, 'trip_not_found', 'Trip not found.'));
    renderApp('/trips/0b7c1a5e-0000-4000-8000-999999999999', signedIn);
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to my trips' })).toBeInTheDocument();
  });

  it('treats a malformed trip id as not found without calling the API', async () => {
    renderApp('/trips/not-a-real-id', signedIn);
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
    expect(tripService.get).not.toHaveBeenCalled();
  });
});

describe('Edit trip', () => {
  it('prepopulates the form and sends only changed fields with the version', async () => {
    const trip = makeTrip({ name: 'Goa Getaway', version: 3, estimated_budget: '45000.00' });
    tripService.get.mockResolvedValue(trip);
    tripService.update.mockResolvedValue({ ...trip, name: 'Goa 2030', cover_id: 'cover-party', version: 4 });
    const user = userEvent.setup();
    const { router, store } = renderApp(`/trips/${trip.id}/edit`, signedIn);

    const name = await screen.findByLabelText('Trip name');
    expect(name).toHaveValue('Goa Getaway');
    expect(screen.getByLabelText('Destination')).toHaveValue('Goa, India');
    expect(screen.getByLabelText('Estimated budget (optional)')).toHaveValue('45000');
    expect(screen.getByRole('radio', { name: 'Sunny Beach' })).toBeChecked();

    await user.clear(name);
    await user.type(name, 'Goa 2030');
    await user.click(screen.getByRole('radio', { name: 'Party Night' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(tripService.update).toHaveBeenCalledWith(trip.id, { name: 'Goa 2030', cover_id: 'cover-party', version: 3 }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${trip.id}`));
    expect(await screen.findByText('Trip updated.')).toBeInTheDocument();
    expect(store.getState().trips.entities[trip.id].name).toBe('Goa 2030');
    expect(screen.getByRole('heading', { level: 1, name: 'Goa 2030' })).toBeInTheDocument();
  });

  it('handles a concurrent edit (409) by offering to reload', async () => {
    const trip = makeTrip({ name: 'Goa Getaway', version: 1 });
    tripService.get.mockResolvedValueOnce(trip).mockResolvedValueOnce({ ...trip, name: 'Changed Elsewhere', version: 2 });
    tripService.update.mockRejectedValueOnce(apiError(409, 'trip_modified', 'This trip was changed by someone else.'));
    const user = userEvent.setup();
    renderApp(`/trips/${trip.id}/edit`, signedIn);

    const name = await screen.findByLabelText('Trip name');
    await user.type(name, '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Someone else changed this trip')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    await waitFor(() => expect(screen.getByLabelText('Trip name')).toHaveValue('Changed Elsewhere'));
    expect(screen.queryByText('Someone else changed this trip')).not.toBeInTheDocument();
  });

  it('blocks editing archived trips', async () => {
    const trip = makeTrip({ status: 'archived' });
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}/edit`, signedIn);
    expect(await screen.findByText('This trip is archived')).toBeInTheDocument();
    expect(screen.queryByLabelText('Trip name')).not.toBeInTheDocument();
  });
});

describe('Trip settings', () => {
  it('marks an active trip completed and reopens it', async () => {
    const trip = makeTrip({ status: 'active' });
    tripService.get.mockResolvedValue(trip);
    tripService.changeStatus
      .mockResolvedValueOnce({ ...trip, status: 'completed', version: 2 })
      .mockResolvedValueOnce({ ...trip, status: 'active', version: 3 });
    const user = userEvent.setup();
    renderApp(`/trips/${trip.id}/settings`, signedIn);

    await user.click(await screen.findByRole('button', { name: 'Mark as completed' }));
    expect(tripService.changeStatus).toHaveBeenCalledWith(trip.id, 'completed');
    expect(await screen.findByText('Trip marked as completed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reopen trip' }));
    expect(tripService.changeStatus).toHaveBeenLastCalledWith(trip.id, 'active');
    expect(await screen.findByRole('button', { name: 'Mark as completed' })).toBeInTheDocument();
  });

  it('archives after confirmation and restores', async () => {
    const trip = makeTrip({ status: 'upcoming' });
    tripService.get.mockResolvedValue(trip);
    tripService.archive.mockResolvedValue({ ...trip, status: 'archived', version: 2 });
    tripService.restore.mockResolvedValue({ ...trip, status: 'upcoming', version: 3 });
    const user = userEvent.setup();
    renderApp(`/trips/${trip.id}/settings`, signedIn);

    await user.click(await screen.findByRole('button', { name: 'Archive trip' }));
    const dialog = screen.getByRole('dialog', { name: 'Archive this trip?' });
    expect(tripService.archive).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Archive trip' }));
    expect(await screen.findByText('Trip archived.')).toBeInTheDocument();
    expect(tripService.archive).toHaveBeenCalledWith(trip.id);
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit trip' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore trip' }));
    expect(await screen.findByText('Trip restored.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit trip' })).toBeInTheDocument();
  });

  it('shows a server error as a toast when a transition is rejected', async () => {
    const trip = makeTrip({ status: 'active' });
    tripService.get.mockResolvedValue(trip);
    tripService.changeStatus.mockRejectedValue(apiError(409, 'invalid_status_transition', 'Only an active trip can be marked as completed.'));
    const user = userEvent.setup();
    renderApp(`/trips/${trip.id}/settings`, signedIn);
    await user.click(await screen.findByRole('button', { name: 'Mark as completed' }));
    expect(await screen.findByText('Only an active trip can be marked as completed.')).toBeInTheDocument();
  });

  it('deletes only after typing the trip name (creator only)', async () => {
    const trip = makeTrip({ name: 'Goa Getaway' });
    tripService.get.mockResolvedValue(trip);
    tripService.remove.mockResolvedValue(trip.id);
    const user = userEvent.setup();
    const { router } = renderApp(`/trips/${trip.id}/settings`, signedIn);

    await user.click(await screen.findByRole('button', { name: 'Delete trip' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this trip?' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete trip' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'Goa');
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), ' Getaway');
    await user.click(confirm);
    await waitFor(() => expect(router.state.location.pathname).toBe('/trips'));
    expect(tripService.remove).toHaveBeenCalledWith(trip.id);
    expect(await screen.findByText('"Goa Getaway" was deleted.')).toBeInTheDocument();
  });

  it('hides delete from admins who did not create the trip', async () => {
    const trip = makeTrip();
    trip.permissions = trip.permissions.filter((p) => p !== 'trip:delete');
    tripService.get.mockResolvedValue(trip);
    renderApp(`/trips/${trip.id}/settings`, signedIn);
    expect(await screen.findByRole('button', { name: 'Archive trip' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete trip' })).not.toBeInTheDocument();
  });
});

describe('Dashboard', () => {
  it('invites a brand-new user to create a first trip', async () => {
    renderApp('/dashboard', signedIn);
    expect(await screen.findByText('No trips yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your first trip' })).toHaveAttribute('href', '/trips/new');
  });
});
