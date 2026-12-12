import { useState } from 'react';
import { useSelector } from 'react-redux';
import { BadgeCheck, Bell, CalendarDays, Clock, History, KeyRound, LogOut, Mail, Palette, Pencil, ShieldCheck, UserRound } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button, ButtonLink } from '../../components/ui/Button';
import { UserAvatar } from '../../components/avatar/UserAvatar';
import { LogoutDialog } from '../../components/LogoutDialog';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { selectCurrentUser } from '../../features/user/userSlice';
import { getAvatar } from '../../utils/avatars';
import { formatDate } from '../../utils/format';

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 py-3.5">
      <Icon className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden="true" />
      <dt className="w-36 shrink-0 text-sm text-ink-soft max-sm:hidden">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm font-medium text-ink">
        <span className="block text-xs font-normal text-ink-soft sm:hidden">{label}</span>
        {children}
      </dd>
    </div>
  );
}

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  suspended: 'bg-amber-50 text-amber-700 ring-amber-200',
  deactivated: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export default function ProfilePage() {
  useDocumentTitle('Profile');
  const user = useSelector(selectCurrentUser);
  const [logoutOpen, setLogoutOpen] = useState(false);
  if (!user) return null;
  const avatar = getAvatar(user.avatar_id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
      <Card className="relative overflow-hidden !p-0">
        <div className="h-28 bg-gradient-to-r from-brand-600 via-brand-500 to-pop-pink sm:h-36" />
        <div className="flex flex-col items-center gap-4 px-5 pb-6 text-center sm:flex-row sm:flex-wrap sm:items-end sm:px-8 sm:text-left lg:flex-nowrap">
          <div className="-mt-14 shrink-0 sm:-mt-16">
            <UserAvatar avatarId={user.avatar_id} name={user.full_name} size="xl" />
          </div>
          <div className="w-full min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{user.full_name}</h1>
            <p className="text-ink-soft [overflow-wrap:anywhere]">{user.email}</p>
          </div>
          <div className="flex shrink-0 flex-wrap justify-center gap-2 sm:w-full sm:justify-start lg:w-auto">
            <ButtonLink to="/profile/edit" icon={Pencil} size="sm">
              Edit profile
            </ButtonLink>
            <ButtonLink to="/profile/avatar" icon={Palette} size="sm" variant="secondary">
              Change avatar
            </ButtonLink>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon={UserRound} title="Account information" description="Details about your Tripzy account." />
        <dl className="divide-y divide-brand-50">
          <InfoRow icon={UserRound} label="Full name">{user.full_name}</InfoRow>
          <InfoRow icon={Mail} label="Email address">
            <span className="[overflow-wrap:anywhere]">{user.email}</span>
          </InfoRow>
          <InfoRow icon={BadgeCheck} label="Verification">
            {user.is_email_verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified{user.email_verified_at ? ` · ${formatDate(user.email_verified_at)}` : ''}
              </span>
            ) : (
              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">Not verified</span>
            )}
          </InfoRow>
          <InfoRow icon={ShieldCheck} label="Account status">
            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ${STATUS_STYLES[user.status] ?? STATUS_STYLES.active}`}>
              {user.status}
            </span>
          </InfoRow>
          <InfoRow icon={Palette} label="Avatar">{avatar ? avatar.name : 'Not selected yet'}</InfoRow>
          <InfoRow icon={CalendarDays} label="Member since">{formatDate(user.created_at, { dateStyle: 'long' })}</InfoRow>
          <InfoRow icon={Clock} label="Password changed">
            {user.password_changed_at ? formatDate(user.password_changed_at, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'}
          </InfoRow>
        </dl>
      </Card>

      <Card>
        <CardHeader icon={KeyRound} title="Security & notifications" description="Keep your account safe and choose what you hear about." />
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <ButtonLink to="/profile/password" variant="secondary" icon={KeyRound}>
            Change password
          </ButtonLink>
          <ButtonLink to="/profile/notifications" variant="secondary" icon={Bell}>
            Notification settings
          </ButtonLink>
          <ButtonLink to="/profile/activity" variant="secondary" icon={History}>
            My activity
          </ButtonLink>
          <Button variant="danger" icon={LogOut} onClick={() => setLogoutOpen(true)}>
            Log out
          </Button>
        </div>
      </Card>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
