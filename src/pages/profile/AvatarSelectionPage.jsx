import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { Check, RotateCcw } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { AvatarPicker } from '../../components/avatar/AvatarPicker';
import { UserAvatar } from '../../components/avatar/UserAvatar';
import { PageHeader } from './ProfileHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { selectCurrentUser, updateProfile } from '../../features/user/userSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { getAvatar } from '../../utils/avatars';

export default function AvatarSelectionPage() {
  useDocumentTitle('Choose avatar');
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(user?.avatar_id ?? null);
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const changed = selected !== user.avatar_id;
  const chosen = getAvatar(selected);

  const save = async () => {
    setSaving(true);
    const result = await dispatch(updateProfile({ avatar_id: selected }));
    setSaving(false);
    if (updateProfile.fulfilled.match(result)) {
      dispatch(toast.success(chosen ? `Looking good as ${chosen.name}!` : 'Avatar removed.'));
      navigate('/profile');
    } else {
      dispatch(toast.error(result.payload?.message ?? 'Could not save your avatar.'));
    }
  };

  return (
    <div className="mx-auto max-w-6xl animate-fade-up">
      <PageHeader title="Choose your avatar" description="Pick the one that matches your travel energy. You can switch any time." backTo="/profile" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card className="flex flex-col items-center text-center lg:sticky lg:top-24 lg:self-start">
          <UserAvatar avatarId={selected} name={user.full_name} size="xl" className="animate-pop" key={selected ?? 'none'} />
          <p className="mt-4 text-lg font-bold">{chosen ? chosen.name : 'No avatar yet'}</p>
          <p className="text-sm text-ink-soft">{changed ? 'Preview: not saved yet' : 'Your current avatar'}</p>
          <div className="mt-5 flex w-full flex-col gap-2">
            <Button onClick={save} icon={Check} loading={saving} loadingText="Saving…" disabled={!changed || !selected} fullWidth>
              Save avatar
            </Button>
            {changed && (
              <Button variant="ghost" icon={RotateCcw} onClick={() => setSelected(user.avatar_id ?? null)} disabled={saving} fullWidth>
                Undo
              </Button>
            )}
          </div>
        </Card>

        <Card>
          <AvatarPicker value={selected} onChange={setSelected} />
        </Card>
      </div>
    </div>
  );
}
