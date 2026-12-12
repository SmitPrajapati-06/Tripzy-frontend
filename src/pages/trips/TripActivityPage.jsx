import { useOutletContext } from 'react-router';
import { ActivityHistory } from '../../components/activity/ActivityHistory';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTripMembers } from '../../hooks/useTripMembers';

const CATEGORIES = ['trip', 'member', 'expense', 'settlement'];

/** Everything that happened in the trip. Every member may read it; nobody can change it. */
export default function TripActivityPage() {
  const { trip } = useOutletContext();
  useDocumentTitle(`Activity · ${trip.name}`);
  const { users } = useTripMembers(trip.id);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight">Activity</h2>
        <p className="mt-1 text-sm text-ink-soft">Everything that happened in this trip. Entries can’t be edited or deleted.</p>
      </div>
      <ActivityHistory key={trip.id} scope={trip.id} categories={CATEGORIES} members={users} />
    </div>
  );
}
