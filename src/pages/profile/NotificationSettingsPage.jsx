import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { HandCoins, Luggage, ReceiptText, RefreshCw } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/Checkbox';
import { CardSkeleton } from '../../components/skeletons';
import { SkeletonGroup } from '../../components/ui/Skeleton';
import { PageHeader } from './ProfileHeader';
import { fetchPreferences, selectPreferences, updatePreference } from '../../features/notifications/preferencesSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const GROUPS = [
  { key: 'trip', icon: Luggage, title: 'Trips', description: 'New members, role changes, and trips being edited, archived or deleted.' },
  { key: 'expense', icon: ReceiptText, title: 'Expenses', description: 'Expenses you’re part of being added, changed or deleted.' },
  { key: 'settlement', icon: HandCoins, title: 'Settlements', description: 'Payments reported, confirmed, rejected or reversed.' },
];

export default function NotificationSettingsPage() {
  useDocumentTitle('Notification settings');
  const dispatch = useDispatch();
  const { data, status, error, saving } = useSelector(selectPreferences);

  useEffect(() => {
    dispatch(fetchPreferences());
  }, [dispatch]);

  const change = async (name, value) => {
    const result = await dispatch(updatePreference({ name, value }));
    if (updatePreference.rejected.match(result) && !result.meta.condition) {
      dispatch(toast.error(result.payload?.message ?? 'Your change could not be saved.'));
    }
  };

  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <PageHeader title="Notification settings" description="Choose what Tripzy tells you about. Changes are saved right away." backTo="/profile" />
      {!data && status === 'failed' ? (
        <Alert variant="error" title="Your settings couldn't be loaded">
          <p>{error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => dispatch(fetchPreferences())}>
            Try again
          </Button>
        </Alert>
      ) : !data ? (
        <SkeletonGroup label="Loading settings" className="space-y-4">
          {GROUPS.map(({ key }) => (
            <CardSkeleton key={key} rows={0} />
          ))}
        </SkeletonGroup>
      ) : (
        <div className="space-y-4">
          {GROUPS.map(({ key, icon: Icon, title, description }) => (
            <Card key={key} as="fieldset" className="min-w-0">
              <legend className="sr-only">{title}</legend>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-bold text-ink">{title}</h2>
                    <p className="text-sm text-ink-soft">{description}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-6 pl-13 sm:pl-0">
                  {[
                    ['in_app', 'In app'],
                    ['email', 'Email'],
                  ].map(([channel, label]) => {
                    const name = `${channel}_${key}`;
                    return (
                      <Checkbox
                        key={name}
                        label={label}
                        aria-label={`${title}: ${label.toLowerCase()}`}
                        checked={data[name]}
                        disabled={name in saving}
                        onChange={(value) => change(name, value)}
                      />
                    );
                  })}
                </div>
              </div>
            </Card>
          ))}
          <Alert variant="info" title="Always on">
            <p>
              Trip invitations and account or security notices always reach you, and so do emails you need: verification, password resets
              and invitations.
            </p>
          </Alert>
        </div>
      )}
    </div>
  );
}
