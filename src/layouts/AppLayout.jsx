import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useSelector } from 'react-redux';
import { Bell, ChevronDown, Home, KeyRound, LogOut, Luggage, Palette, UserRound } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { PageSkeleton } from '../components/skeletons';
import { UserAvatar } from '../components/avatar/UserAvatar';
import { LogoutDialog } from '../components/LogoutDialog';
import { OfflineBanner } from '../components/OfflineBanner';
import { NotificationBell } from '../components/notifications/NotificationBell';
import { useRealtime } from '../hooks/useRealtime';
import { selectCurrentUser } from '../features/user/userSlice';

const NAV = [
  { to: '/dashboard', label: 'Home', icon: Home, end: true },
  { to: '/trips', label: 'Trips', icon: Luggage },
  { to: '/profile', label: 'Profile', icon: UserRound, end: true },
  { to: '/profile/password', label: 'Security', icon: KeyRound },
];

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-brand-50 sm:pr-3"
      >
        <UserAvatar avatarId={user?.avatar_id} name={user?.full_name} size="xs" ring={false} />
        <span className="hidden max-w-32 truncate text-sm font-semibold lg:block">{user?.full_name}</span>
        <ChevronDown className={`size-4 text-ink-soft transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-10rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain md:max-h-[calc(100dvh-6rem)] rounded-2xl bg-white p-2 shadow-xl ring-1 ring-brand-100 animate-fade-up"
        >
          <div className="border-b border-brand-50 px-3 pb-3 pt-2">
            <p className="truncate text-sm font-bold">{user?.full_name}</p>
            <p className="truncate text-xs text-ink-soft">{user?.email}</p>
          </div>
          <button role="menuitem" type="button" onClick={() => go('/profile')} className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-brand-50">
            <UserRound className="size-4 text-brand-600" aria-hidden="true" /> View profile
          </button>
          <button role="menuitem" type="button" onClick={() => go('/profile/edit')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-brand-50">
            <UserRound className="size-4 text-brand-600" aria-hidden="true" /> Edit profile
          </button>
          <button role="menuitem" type="button" onClick={() => go('/profile/avatar')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-brand-50">
            <Palette className="size-4 text-brand-600" aria-hidden="true" /> Change avatar
          </button>
          <button role="menuitem" type="button" onClick={() => go('/profile/notifications')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-brand-50">
            <Bell className="size-4 text-brand-600" aria-hidden="true" /> Notification settings
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="size-4" aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppLayout() {
  const user = useSelector(selectCurrentUser);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const { pathname } = useLocation();
  useRealtime();

  const desktopLink = ({ isActive }) =>
    `flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition lg:px-4 ${
      isActive ? 'bg-brand-600 text-white shadow-glow' : 'text-ink-soft hover:bg-brand-50 hover:text-brand-700'
    }`;
  const mobileLink = ({ isActive }) =>
    `flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-semibold transition ${
      isActive ? 'text-brand-700' : 'text-ink-soft'
    }`;

  return (
    <div className="min-h-dvh bg-surface">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-brand-100/70 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <NavLink to="/dashboard" aria-label="Tripzy home">
            <Logo />
          </NavLink>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={desktopLink} title={label}>
                <Icon className="size-4" aria-hidden="true" />
                {/* Icon-only between md and lg so the header never overflows on tablets. */}
                <span className="sr-only lg:not-sr-only">{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <NotificationBell />
            <UserMenu user={user} onLogout={() => setLogoutOpen(true)} />
          </div>
        </div>
      </header>
      <OfflineBanner />

      <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-10 md:pb-12">
        <Suspense fallback={<PageSkeleton pathname={pathname} />}>
          <Outlet />
        </Suspense>
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-100 bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-lg md:hidden"
      >
        <div className="mx-auto flex max-w-md">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={mobileLink}>
              {({ isActive }) => (
                <>
                  <span className={`grid h-8 w-12 place-items-center rounded-full transition ${isActive ? 'bg-brand-100' : ''}`}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
