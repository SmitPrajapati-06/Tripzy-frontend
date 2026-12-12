import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { TripForm } from '../../components/trips/TripForm';
import { BackLink, TripsHeader } from '../../components/trips/TripsHeader';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { createTrip } from '../../features/trips/tripsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { newRequestId } from '../../utils/trips';
import { TRIP_FIELD_MAP, emptyTripValues, toTripPayload, tripValidators } from '../../utils/tripForm';

export default function CreateTripPage() {
  useDocumentTitle('Create trip');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const form = useForm(emptyTripValues, tripValidators);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  // One key per form: a double-click or a retry after a network blip can never create two trips.
  const [idempotencyKey] = useState(newRequestId);
  const here = useRef(true); // still on this page when the reply comes?
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) {
      setError('Please fix the highlighted fields.');
      return;
    }
    setSubmitting(true);
    const result = await dispatch(createTrip({ values: toTripPayload(form.values), idempotencyKey }));
    setSubmitting(false);
    if (createTrip.fulfilled.match(result)) {
      dispatch(toast.success(`"${result.payload.name}" is ready. Bon voyage!`));
      if (here.current) navigate(`/trips/${result.payload.id}`, { replace: true });
    } else {
      form.setServerErrors(result.payload?.fieldErrors, TRIP_FIELD_MAP);
      setError(result.payload?.message ?? 'Could not create the trip.');
      dispatch(toast.error(result.payload?.message ?? 'Could not create the trip.'));
    }
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <BackLink to="/trips">Back to my trips</BackLink>
      <TripsHeader title="Create a trip" description="Give it a name, dates and a cover. You'll be the trip's admin." />
      {error && (
        <Alert variant="error" className="mb-6">
          {error}
        </Alert>
      )}
      <TripForm form={form} onSubmit={onSubmit} submitLabel="Create trip" submitting={submitting} onCancel={() => navigate('/trips')} />
    </div>
  );
}
