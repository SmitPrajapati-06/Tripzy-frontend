import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore } from '../../app/store';
import { tripService } from '../../services/tripService';
import { makeTrip, page, stats } from '../../test/trips';
import { signedInState } from '../../test/utils';
import { archiveTrip, deleteTrip, fetchTrip, fetchTrips, fetchTripStats, selectListTrips, updateTrip } from './tripsSlice';

vi.mock('../../services/tripService', () => ({
  tripService: { list: vi.fn(), stats: vi.fn(), get: vi.fn(), update: vi.fn(), archive: vi.fn(), remove: vi.fn() },
}));

const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

describe('trips slice', () => {
  let store;
  beforeEach(() => {
    vi.clearAllMocks();
    store = makeStore(signedInState());
  });

  it('caches a list per query and skips refetching while fresh', async () => {
    tripService.list.mockResolvedValue(page([makeTrip()]));
    await store.dispatch(fetchTrips({ query: { page: 1 } }));
    await store.dispatch(fetchTrips({ query: { page: 1 } }));
    expect(tripService.list).toHaveBeenCalledTimes(1);
    await store.dispatch(fetchTrips({ query: { page: 1 }, force: true }));
    expect(tripService.list).toHaveBeenCalledTimes(2);
  });

  it('dedupes concurrent requests for the same query', async () => {
    const d = deferred();
    tripService.list.mockReturnValue(d.promise);
    const a = store.dispatch(fetchTrips({ query: { q: 'goa' } }));
    const b = store.dispatch(fetchTrips({ query: { q: 'goa' } }));
    d.resolve(page([]));
    await Promise.all([a, b]);
    expect(tripService.list).toHaveBeenCalledTimes(1);
  });

  it('ignores a slow response for a superseded query', async () => {
    const slow = deferred();
    const fast = deferred();
    tripService.list.mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    const first = store.dispatch(fetchTrips({ query: { q: 'g' } }));
    const second = store.dispatch(fetchTrips({ query: { q: 'goa' } }));
    fast.resolve(page([makeTrip({ name: 'Goa' })]));
    await second;
    slow.resolve(page([makeTrip({ name: 'Gangtok' }), makeTrip({ name: 'Gokarna' })]));
    await first;
    expect(selectListTrips('main')(store.getState()).map((t) => t.name)).toEqual(['Goa']);
  });

  it('updates every view from one normalised cache and marks lists stale after a mutation', async () => {
    const trip = makeTrip({ name: 'Before' });
    tripService.list.mockResolvedValue(page([trip]));
    tripService.stats.mockResolvedValue(stats({ upcoming: 1, total: 1 }));
    tripService.update.mockResolvedValue({ ...trip, name: 'After', version: 2 });
    await store.dispatch(fetchTrips({ query: {} }));
    await store.dispatch(fetchTripStats());

    await store.dispatch(updateTrip({ id: trip.id, changes: { name: 'After' }, version: 1 }));
    expect(tripService.update).toHaveBeenCalledWith(trip.id, { name: 'After', version: 1 });
    expect(selectListTrips('main')(store.getState())[0].name).toBe('After');
    expect(store.getState().trips.lists.main.stale).toBe(true);
    expect(store.getState().trips.stats.stale).toBe(true);
  });

  it('drops deleted trips from lists and forgets inaccessible ones', async () => {
    const trip = makeTrip();
    tripService.list.mockResolvedValue(page([trip]));
    tripService.remove.mockResolvedValue(trip.id);
    await store.dispatch(fetchTrips({ query: {} }));
    await store.dispatch(deleteTrip(trip.id));
    expect(store.getState().trips.lists.main.ids).toEqual([]);

    const err = new Error('nf');
    err.response = { status: 404, data: { error: { code: 'trip_not_found', message: 'Trip not found.' } } };
    tripService.get.mockRejectedValue(err);
    await store.dispatch(fetchTrip(trip.id));
    expect(store.getState().trips.entities[trip.id]).toBeUndefined();
    expect(store.getState().trips.details[trip.id].error.code).toBe('trip_not_found');
  });

  it('keeps a serialisable error when a mutation fails', async () => {
    const err = new Error('conflict');
    err.response = { status: 409, data: { error: { code: 'trip_archived', message: 'Archived trips are read-only.' } } };
    tripService.archive.mockRejectedValue(err);
    const result = await store.dispatch(archiveTrip('x'));
    expect(result.payload).toEqual(expect.objectContaining({ code: 'trip_archived', status: 409 }));
  });
});
