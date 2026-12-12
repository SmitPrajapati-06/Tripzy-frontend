import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { RefreshCw } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { TripForm } from './TripForm';
import { useForm } from '../../hooks/useForm';
import { fetchTrip, updateTrip } from '../../features/trips/tripsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { TRIP_FIELD_MAP, diffTrip, toTripPayload, tripToFormValues, tripValidators } from '../../utils/tripForm';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Edit a trip's details. `onSaved` and `onCancel` (optional) say where to go next. */
export function TripEditForm({ trip, onSaved, onCancel }) {
  const dispatch = useDispatch();
  // What this form was loaded from; its version is sent with the PATCH for lost-update protection.
  const [base, setBase] = useState(trip);
  const form = useForm(tripToFormValues(trip), tripValidators);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);

  // The trip changed while the form was open (another admin, or the status).
  useEffect(() => {
    if (submitting || trip.version === base.version) return;
    const loaded = tripToFormValues(base);
    const latest = tripToFormValues(trip);
    if (same(loaded, latest)) setBase(trip); // none of these fields: nothing to lose
    else if (same(form.values, loaded)) {
      form.reset(latest); // nothing typed yet
      setBase(trip);
    } else if (trip.version > base.version) setConflict(true);
  }, [trip, base, form, submitting]);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) {
      setError('Please fix the highlighted fields.');
      return;
    }
    const changes = diffTrip(base, toTripPayload(form.values));
    if (!Object.keys(changes).length) {
      dispatch(toast.info('No changes to save.'));
      onSaved?.(trip);
      return;
    }
    setSubmitting(true);
    const result = await dispatch(updateTrip({ id: trip.id, changes, version: base.version }));
    setSubmitting(false);
    if (updateTrip.fulfilled.match(result)) {
      dispatch(toast.success('Trip updated.'));
      form.reset(tripToFormValues(result.payload));
      setBase(result.payload);
      onSaved?.(result.payload);
      return;
    }
    const { code, message, fieldErrors } = result.payload ?? {};
    if (code === 'trip_modified') {
      setConflict(true);
    } else {
      form.setServerErrors(fieldErrors, TRIP_FIELD_MAP);
      setError(message ?? 'Could not save the trip.');
    }
    dispatch(toast.error(message ?? 'Could not save the trip.'));
  };

  const reloadLatest = async () => {
    setReloading(true);
    const result = await dispatch(fetchTrip(trip.id));
    setReloading(false);
    if (fetchTrip.fulfilled.match(result)) {
      form.reset(tripToFormValues(result.payload));
      setBase(result.payload);
      setConflict(false);
      setError(null);
      dispatch(toast.info('Loaded the latest version. Re-apply your changes and save.'));
    }
  };

  return (
    <>
      {conflict && (
        <Alert variant="warning" title="Someone else changed this trip" className="mb-6">
          <p>Your edits weren't saved so nothing gets overwritten. Load the latest version, then make your changes again.</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" loading={reloading} onClick={reloadLatest}>
            Load latest version
          </Button>
        </Alert>
      )}
      {error && (
        <Alert variant="error" className="mb-6">
          {error}
        </Alert>
      )}
      <TripForm form={form} onSubmit={onSubmit} submitLabel="Save changes" submitting={submitting} onCancel={onCancel} disabled={conflict} />
    </>
  );
}
