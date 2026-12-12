import { ActivityHistory } from '../../components/activity/ActivityHistory';
import { BackLink } from '../../components/trips/TripsHeader';
import { MINE } from '../../features/activity/activitySlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const CATEGORIES = ['trip', 'member', 'expense', 'settlement', 'account'];

export default function MyActivityPage() {
  useDocumentTitle('My activity');
  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-fade-up">
      <div>
        <BackLink to="/profile">Back to profile</BackLink>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">My activity</h1>
        <p className="mt-1 text-ink-soft">What you did on your trips, and what happened to your account. Account entries are only visible to you.</p>
      </div>
      <ActivityHistory scope={MINE} categories={CATEGORIES} />
    </div>
  );
}
