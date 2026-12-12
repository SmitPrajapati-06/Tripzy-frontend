import { testUser } from './utils';

const ADMIN_PERMISSIONS = [
  'balance:view',
  'expense:add',
  'expense:manage_all',
  'expense:manage_own',
  'expense:view',
  'report:view',
  'settlement:manage',
  'settlement:participate',
  'trip:manage_members',
  'trip:manage_settings',
  'trip:promote_admins',
  'trip:view',
  'trip:delete',
];
const VIEWER_PERMISSIONS = ['balance:view', 'expense:view', 'report:view', 'trip:view'];

let seq = 0;

/** A TripRead-shaped object as returned by the API. */
export function makeTrip(overrides = {}) {
  seq += 1;
  const { role = 'admin', ...rest } = overrides;
  return {
    id: `0b7c1a5e-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    name: `Trip ${seq}`,
    destination: 'Goa, India',
    description: null,
    cover_id: 'cover-beach',
    start_date: '2030-03-10',
    end_date: '2030-03-14',
    estimated_budget: '45000.00',
    currency: 'INR',
    status: 'upcoming',
    created_by: { id: testUser.id, full_name: testUser.full_name, avatar_id: null },
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    completed_at: null,
    archived_at: null,
    version: 1,
    member_count: 1,
    my_role: role,
    permissions: role === 'admin' ? ADMIN_PERMISSIONS : VIEWER_PERMISSIONS,
    ...rest,
  };
}

export const page = (items, { total = items.length, page: p = 1, pageSize = 12 } = {}) => ({
  items,
  total,
  page: p,
  page_size: pageSize,
  pages: Math.ceil(total / pageSize),
});

export const stats = (overrides = {}) => ({ upcoming: 0, active: 0, completed: 0, archived: 0, total: 0, ...overrides });
