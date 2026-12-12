import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Pages are lazy-loaded: allow for the first import under a busy parallel run.
configure({ asyncUtilTimeout: 5000 });

// Every signed-in page shows the bell and opens the live connection. Tests that are
// about those override these; the others must never reach the network.
vi.mock('../services/notificationService', () => ({
  notificationService: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20, pages: 0, unread_count: 0 }),
    updates: vi.fn().mockResolvedValue({ trips: {}, inbox: '' }),
    unreadCount: vi.fn().mockResolvedValue({ unread_count: 0 }),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    dismiss: vi.fn(),
    preferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
}));
vi.mock('../services/dashboardService', () => ({
  dashboardService: {
    summary: vi.fn().mockResolvedValue({
      trips: { total: 0, upcoming: 0, active: 0, completed: 0, archived: 0 },
      finances: [],
      pending_settlements: { to_confirm: 0, awaiting_others: 0, total: 0 },
      pending_invitations: 0,
      unread_notifications: 0,
      balances_consistent: true,
    }),
    trips: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 6, pages: 0 }),
    activity: vi.fn().mockResolvedValue({ items: [] }),
    pendingActions: vi.fn().mockResolvedValue({ total: 0, invitations: [], confirm_payments: [], awaiting_response: [] }),
  },
}));

class SilentWebSocket {
  readyState = 0;
  send() {}
  close() {}
}
globalThis.WebSocket = SilentWebSocket;

afterEach(() => {
  cleanup();
  localStorage.clear();
});
