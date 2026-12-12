import { createAction } from '@reduxjs/toolkit';

/**
 * Data on the server changed (someone else did something, or we may have missed
 * events). Slices mark what they have cached as stale; the pages that are open
 * refetch it. Payload: { tripIds, others, except }
 *   tripIds  trips known to have changed
 *   others   true: any other trip may have changed too ...
 *   except   ... apart from these (they report their own changes)
 */
export const remoteDataChanged = createAction('realtime/dataChanged', (payload = {}) => ({
  payload: { tripIds: [], others: false, except: [], ...payload },
}));

export const isAffected = ({ tripIds, others, except }, tripId) =>
  tripIds.includes(tripId) || (others && !except.includes(tripId));
