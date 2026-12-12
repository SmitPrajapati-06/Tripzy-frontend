import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Mail, MailCheck, Save, UserRound } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { TextField } from '../../components/ui/TextField';
import { PasswordField } from '../../components/ui/PasswordField';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { UserAvatar } from '../../components/avatar/UserAvatar';
import { PageHeader } from './ProfileHeader';
import { useForm } from '../../hooks/useForm';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { requestEmailChange, selectCurrentUser, updateProfile } from '../../features/user/userSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { required, validateEmail, validateFullName } from '../../utils/validation';

function NameForm({ user }) {
  const dispatch = useDispatch();
  const form = useForm({ fullName: user.full_name }, { fullName: validateFullName });
  const [saving, setSaving] = useState(false);
  const normalized = form.values.fullName.trim().replace(/\s+/g, ' ');
  const unchanged = normalized === user.full_name;

  const onSubmit = async (event) => {
    event.preventDefault();
    if (!form.validate() || unchanged) return;
    setSaving(true);
    const result = await dispatch(updateProfile({ full_name: normalized }));
    setSaving(false);
    if (updateProfile.fulfilled.match(result)) {
      form.reset({ fullName: result.payload.full_name });
      dispatch(toast.success('Your name has been updated.'));
    } else {
      form.setServerErrors(result.payload?.fieldErrors, { full_name: 'fullName' });
      dispatch(toast.error(result.payload?.message ?? 'Could not update your name.'));
    }
  };

  return (
    <Card>
      <CardHeader icon={UserRound} title="Personal details" description="This is how your crew will see you." />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div className="flex items-center gap-4">
          <UserAvatar avatarId={user.avatar_id} name={normalized || user.full_name} size="md" />
          <Link to="/profile/avatar" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline">
            Change avatar
          </Link>
        </div>
        <TextField label="Full name" icon={UserRound} autoComplete="name" maxLength={80} {...form.bind('fullName')} />
        <div className="flex justify-end">
          <Button type="submit" icon={Save} loading={saving} loadingText="Saving…" disabled={unchanged}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function EmailForm({ user }) {
  const dispatch = useDispatch();
  const form = useForm(
    { newEmail: '', currentPassword: '' },
    {
      newEmail: (value) =>
        validateEmail(value) ||
        (value.trim().toLowerCase() === user.email ? 'That is already your email address' : null),
      currentPassword: required('Current password'),
    },
  );
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.validate()) return;
    setSaving(true);
    const result = await dispatch(
      requestEmailChange({ newEmail: form.values.newEmail.trim(), currentPassword: form.values.currentPassword }),
    );
    setSaving(false);
    if (requestEmailChange.fulfilled.match(result)) {
      setPending(result.payload.pending_email);
      form.reset();
      dispatch(toast.success('Confirmation link sent to your new email.'));
    } else {
      const { code, message, fieldErrors } = result.payload ?? {};
      if (code === 'invalid_current_password') form.setServerErrors({ currentPassword: message });
      else if (code === 'email_taken' || code === 'same_email') form.setServerErrors({ newEmail: message });
      else {
        form.setServerErrors(fieldErrors, { new_email: 'newEmail', current_password: 'currentPassword' });
        setError(message ?? 'Could not start the email change.');
      }
    }
  };

  return (
    <Card>
      <CardHeader
        icon={Mail}
        title="Email address"
        description={
          <>
            Current: <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{user.email}</strong>
          </>
        }
      />
      {pending && (
        <Alert variant="success" title="Confirm your new email" className="mb-5">
          We sent a link to <strong className="[overflow-wrap:anywhere]">{pending}</strong>. Your email changes once you open it. Until
          then, keep signing in with your current email.
        </Alert>
      )}
      {error && (
        <Alert variant="error" className="mb-5">
          {error}
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField label="New email address" type="email" icon={MailCheck} autoComplete="email" inputMode="email" {...form.bind('newEmail')} />
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          hint="Required to confirm it's really you."
          {...form.bind('currentPassword')}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" icon={Mail} loading={saving} loadingText="Sending link…">
            Send confirmation link
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function EditProfilePage() {
  useDocumentTitle('Edit profile');
  const user = useSelector(selectCurrentUser);
  if (!user) return null;
  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <PageHeader title="Edit profile" description="Update your name and email address." backTo="/profile" />
      <div className="space-y-6">
        <NameForm key={user.full_name} user={user} />
        <EmailForm user={user} />
      </div>
    </div>
  );
}
