import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState } from '../test/utils';
import { notificationService } from '../services/notificationService';
import { inboxChanged } from '../features/notifications/inboxSlice';
import { badgeText, isInAppPath } from '../utils/notifications';
import { timeAgo } from '../utils/format';

configure({ asyncUtilTimeout: 5000 });

vi.mock('../services/memberService', () => ({ memberService: { mine: vi.fn().mockResolvedValue([]) } }));
vi.mock('../services/tripService', () => ({
  tripService: { list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 12, pages: 0 }), stats: vi.fn().mockResolvedValue({ upcoming: 0, active: 0, completed: 0, archived: 0, total: 0 }) },
}));
vi.mock('../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

const signedIn = { preloadedState: signedInState() };
let seq = 0;
const note = (o = {}) => {
  seq += 1;
  return {
    id: `n${seq}`, type: 'expense_added', category: 'expense', title: `Title ${seq}`, message: 'Bob added Dinner', actor: { id: 'bob', full_name: 'Bob Stone', avatar_id: null },
    trip: { id: 't1', name: 'Goa Getaway', accessible: true }, entity_type: 'expense', entity_id: 'e1', action: { kind: 'open', label: 'View expense', url: '/trips' },
    is_read: false, read_at: null, created_at: new Date(Date.now() - 300_000).toISOString(), ...o,
  };
};
const listOf = (items, o = {}) => ({ items, total: items.length, page: 1, page_size: 20, pages: items.length ? 1 : 0, unread_count: items.filter((n) => !n.is_read).length, ...o });

beforeEach(() => {
  Object.values(notificationService).forEach((fn) => fn.mockReset());
  notificationService.list.mockResolvedValue(listOf([]));
  notificationService.unreadCount.mockResolvedValue({ unread_count: 0 });
});

const openBell = async (user) => {
  await user.click(await screen.findByRole('button', { name: /^Notifications/ }));
  return screen.findByRole('dialog', { name: 'Notifications' });
};

describe('Notification bell', () => {
  it('shows the unread count from the server', async () => {
    notificationService.unreadCount.mockResolvedValue({ unread_count: 3 });
    renderApp('/trips', signedIn);
    expect(await screen.findByRole('button', { name: 'Notifications, 3 unread' })).toHaveTextContent('3');
    expect(badgeText(100)).toBe('99+');
  });

  it('opens a panel, focuses it, and Escape returns focus to the bell', async () => {
    const user = userEvent.setup();
    renderApp('/trips', signedIn);
    const panel = await openBell(user);
    expect(await within(panel).findByText("You're all caught up")).toBeInTheDocument();
    expect(panel).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveFocus();
  });

  it('marks read on click, then opens the URL the server returns', async () => {
    const n = note({ action: { kind: 'open', label: 'View', url: '/stale-url' } });
    notificationService.list.mockResolvedValue(listOf([n]));
    notificationService.markRead.mockResolvedValue({ ...n, is_read: true, action: { kind: 'open', label: 'View', url: '/profile' } });
    const user = userEvent.setup();
    const { router } = renderApp('/trips', signedIn);
    const panel = await openBell(user);
    await user.click(await within(panel).findByText(n.title));
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'));
    expect(notificationService.markRead).toHaveBeenCalledWith(n.id);
  });

  it('never follows an address outside Tripzy', async () => {
    const n = note();
    notificationService.list.mockResolvedValue(listOf([n]));
    notificationService.markRead.mockResolvedValue({ ...n, is_read: true, action: { kind: 'open', label: 'x', url: '//evil.example' } });
    const user = userEvent.setup();
    const { router } = renderApp('/trips', signedIn);
    await user.click(await within(await openBell(user)).findByText(n.title));
    await waitFor(() => expect(notificationService.markRead).toHaveBeenCalled());
    expect(router.state.location.pathname).toBe('/trips');
    ['//x', '/\\x', 'https://x', 'javascript:1', null].forEach((u) => expect(isInAppPath(u)).toBe(false));
  });

  it('updates the count at once when marking read, and rolls back when the server refuses', async () => {
    const n = note();
    notificationService.list.mockResolvedValue(listOf([n]));
    notificationService.unreadCount.mockResolvedValue({ unread_count: 1 });
    let fail;
    notificationService.markRead.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const user = userEvent.setup();
    renderApp('/trips', signedIn);
    const panel = await openBell(user);
    await user.click(await within(panel).findByRole('button', { name: `Mark as read: ${n.title}` }));
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument(); // optimistic: 0
    fail(apiError(500, 'internal_error', 'Nope.'));
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument();
    expect(await screen.findByText('Nope.')).toBeInTheDocument();
  });

  it('dismisses and marks all as read', async () => {
    const [a, b] = [note(), note()];
    notificationService.list.mockResolvedValueOnce(listOf([a, b])).mockResolvedValue(listOf([b]));
    notificationService.unreadCount.mockResolvedValue({ unread_count: 1 });
    notificationService.dismiss.mockResolvedValue(undefined);
    notificationService.markAllRead.mockResolvedValue({ updated: 1, unread_count: 0 });
    const user = userEvent.setup();
    renderApp('/trips', signedIn);
    const panel = await openBell(user);
    await user.click(await within(panel).findByRole('button', { name: `Dismiss: ${a.title}` }));
    await waitFor(() => expect(within(panel).queryByText(a.title)).not.toBeInTheDocument());
    await user.click(within(panel).getByRole('button', { name: /Mark all read/ }));
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('refetches while open when something new arrives', async () => {
    const user = userEvent.setup();
    const { store } = renderApp('/trips', signedIn);
    const panel = await openBell(user);
    await within(panel).findByText("You're all caught up");
    const n = note();
    notificationService.list.mockResolvedValue(listOf([n]));
    notificationService.unreadCount.mockResolvedValue({ unread_count: 1 });
    store.dispatch(inboxChanged());
    expect(await within(panel).findByText(n.title)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    notificationService.list.mockRejectedValueOnce(apiError(500, 'x', 'Broken.'));
    const user = userEvent.setup();
    renderApp('/trips', signedIn);
    const panel = await openBell(user);
    await user.click(await within(panel).findByRole('button', { name: 'Try again' }));
    expect(await within(panel).findByText("You're all caught up")).toBeInTheDocument();
  });
});

describe('Notifications page', () => {
  it('lists, with actor, category, trip and time, and filters through the API', async () => {
    const n = note();
    notificationService.list.mockResolvedValue(listOf([n]));
    const user = userEvent.setup();
    const { router } = renderApp('/notifications', signedIn);
    const item = (await screen.findByText(n.title)).closest('li');
    expect(item).toHaveTextContent('Unread:');
    expect(item).toHaveTextContent('Expenses');
    expect(item).toHaveTextContent('Goa Getaway');
    expect(item).toHaveTextContent('5 minutes ago');
    await user.click(screen.getByRole('button', { name: 'Unread' }));
    await user.click(screen.getByRole('button', { name: 'Settlements' }));
    await waitFor(() => expect(notificationService.list).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'settlement', unread: true, page: 1, pageSize: 20 })));
    expect(router.state.location.search).toContain('category=settlement');
    expect(screen.getByRole('button', { name: 'Unread' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pages', async () => {
    notificationService.list.mockResolvedValue(listOf([note()], { total: 45, pages: 3 }));
    const user = userEvent.setup();
    renderApp('/notifications', signedIn);
    await user.click(await screen.findByRole('button', { name: /Next/ }));
    await waitFor(() => expect(notificationService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it('shows empty and error states', async () => {
    notificationService.list.mockRejectedValueOnce(apiError(500, 'x', 'Broken.'));
    const user = userEvent.setup();
    renderApp('/notifications', signedIn);
    expect(await screen.findByText("Notifications couldn't be loaded.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
  });

  it('says so when a notification is gone', async () => {
    const n = note();
    notificationService.list.mockResolvedValue(listOf([n]));
    notificationService.markRead.mockRejectedValue(apiError(404, 'not_found', 'Not found.'));
    const user = userEvent.setup();
    const { router } = renderApp('/notifications', signedIn);
    await user.click(await screen.findByText(n.title));
    expect(await screen.findByText('You no longer have access to this.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/notifications');
  });
});

describe('Notification settings', () => {
  const prefs = { in_app_trip: true, in_app_expense: true, in_app_settlement: true, email_trip: false, email_expense: false, email_settlement: true };

  it('saves a switch right away', async () => {
    notificationService.preferences.mockResolvedValue(prefs);
    notificationService.updatePreferences.mockResolvedValue({ ...prefs, email_trip: true });
    const user = userEvent.setup();
    renderApp('/profile/notifications', signedIn);
    const box = await screen.findByRole('checkbox', { name: 'Trips: email' });
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(notificationService.updatePreferences).toHaveBeenCalledWith({ email_trip: true });
    await waitFor(() => expect(box).toBeChecked());
    expect(screen.getByText('Always on')).toBeInTheDocument();
  });

  it('puts the switch back when saving fails', async () => {
    notificationService.preferences.mockResolvedValue(prefs);
    notificationService.updatePreferences.mockRejectedValue(apiError(500, 'x', 'Not saved.'));
    const user = userEvent.setup();
    renderApp('/profile/notifications', signedIn);
    const box = await screen.findByRole('checkbox', { name: 'Expenses: in app' });
    await user.click(box);
    expect(await screen.findByText('Not saved.')).toBeInTheDocument();
    expect(box).toBeChecked();
  });
});

it('timeAgo is readable', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  expect(timeAgo('2026-12-10T11:59:50Z', now)).toBe('just now');
  expect(timeAgo('2026-12-10T10:00:00Z', now)).toBe('2 hours ago');
  expect(timeAgo('2026-12-09T12:00:00Z', now)).toBe('yesterday');
  expect(timeAgo('bad', now)).toBe('');
});
