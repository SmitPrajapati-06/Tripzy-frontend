import { useNavigate, useOutletContext } from 'react-router';
import { Lock } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { TripEditForm } from '../../components/trips/TripEditForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PERMISSIONS, can } from '../../utils/trips';

export default function EditTripPage() {
  const { trip } = useOutletContext();
  const navigate = useNavigate();
  useDocumentTitle(`Edit ${trip.name}`);
  const back = () => navigate(`/trips/${trip.id}`);

  if (!can(trip, PERMISSIONS.manage)) {
    return <EmptyState icon={Lock} title="You can't edit this trip" description="Only trip admins can change trip details." />;
  }
  if (trip.status === 'archived') {
    return (
      <EmptyState icon={Lock} title="This trip is archived" description="Archived trips are read-only. Restore it from Settings to make changes." />
    );
  }
  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="mb-4 text-xl font-bold">Edit trip</h2>
      <TripEditForm trip={trip} onSaved={back} onCancel={back} />
    </div>
  );
}
