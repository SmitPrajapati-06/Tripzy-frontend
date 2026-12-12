import { Crown } from 'lucide-react';
import { getAvatar } from '../../utils/avatars';
import { initials } from '../../utils/format';

const sizes = {
  xs: 'size-8 text-xs',
  sm: 'size-10 text-sm',
  md: 'size-14 text-lg',
  lg: 'size-20 text-2xl',
  xl: 'size-28 text-4xl sm:size-32',
};

/** `crown` marks a trip admin. Decoration only: the role is always written out next to it. */
export function UserAvatar({ crown = false, ...props }) {
  if (!crown) return <Picture {...props} />;
  return (
    <span className="relative inline-flex shrink-0">
      <Picture {...props} />
      <span className="absolute -right-1 -top-1 grid size-4 animate-pop place-items-center rounded-full bg-pop-sun text-brand-900 ring-2 ring-white" aria-hidden="true">
        <Crown className="size-2.5" />
      </span>
    </span>
  );
}

function Picture({ avatarId, name = '', size = 'md', className = '', ring = true }) {
  const avatar = getAvatar(avatarId);
  const classes = `${sizes[size]} shrink-0 rounded-full ${ring ? 'ring-4 ring-white shadow-soft' : ''} ${className}`;
  if (avatar) {
    return <img src={avatar.src} alt={name ? `${name}'s avatar` : `${avatar.name} avatar`} className={`${classes} bg-brand-100 object-cover`} />;
  }
  return (
    <span
      role="img"
      aria-label={name ? `${name}'s initials` : 'No avatar'}
      className={`${classes} grid place-items-center bg-gradient-to-br from-brand-400 to-pop-pink font-bold text-white`}
    >
      {initials(name)}
    </span>
  );
}
