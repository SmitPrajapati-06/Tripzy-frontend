import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMemberList, selectMemberList } from '../features/members/membersSlice';

/** Active members of a trip (from the shared members cache), as plain users. */
export function useTripMembers(tripId) {
  const dispatch = useDispatch();
  const list = useSelector(selectMemberList(tripId, 'members'));
  useEffect(() => {
    if (tripId) dispatch(fetchMemberList({ tripId, kind: 'members' }));
  }, [dispatch, tripId, list.stale]);
  const users = useMemo(
    () => list.items.map((m) => ({ id: m.user.id, full_name: m.user.full_name, avatar_id: m.user.avatar_id, role: m.role, is_me: m.is_me })),
    [list.items],
  );
  return {
    users,
    status: list.status,
    error: list.error,
    retry: () => dispatch(fetchMemberList({ tripId, kind: 'members', force: true })),
  };
}
