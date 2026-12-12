import { Outlet } from 'react-router';
import { PieChart, Receipt, Users } from 'lucide-react';
import { TripzyAnimatedLogo } from '../components/brand/TripzyAnimatedLogo';
import { BRAND_TAGLINE, Logo } from '../components/ui/Logo';
import { AVATARS } from '../utils/avatars';

const highlights = [
  { icon: Users, text: 'Bring the whole crew into one trip' },
  { icon: Receipt, text: 'Log every bill in seconds' },
  { icon: PieChart, text: 'Always know who owes whom' },
];

function BrandPanel() {
  const crew = AVATARS.slice(0, 5);
  return (
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-pop-pink p-10 text-white lg:flex lg:flex-col xl:p-14">
      <div className="pointer-events-none absolute -left-24 -top-24 size-80 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-20 size-[28rem] rounded-full bg-pop-sun/25 blur-3xl" />
      <div className="pointer-events-none absolute right-16 top-28 size-16 rounded-3xl bg-white/15 animate-float" />
      <div className="pointer-events-none absolute bottom-40 left-20 size-10 rounded-2xl bg-pop-mint/40 animate-float [animation-delay:-3s]" />

      <Logo light />
      <div className="relative my-auto max-w-md space-y-8">
        <TripzyAnimatedLogo alt={`Tripzy – ${BRAND_TAGLINE}`} className="size-36 rounded-full shadow-2xl ring-4 ring-white/30 xl:size-44" />
        <h2 className="text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
          Trips are better when the maths is <span className="text-pop-sun">sorted.</span>
        </h2>
        <p className="text-lg text-white/80">
          Tripzy keeps shared expenses fair and drama-free, so you can focus on the vibes.
        </p>
        <ul className="space-y-3">
          {highlights.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <Icon className="size-5 text-pop-sun" aria-hidden="true" />
              <span className="font-medium">{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative flex items-center gap-3">
        <div className="flex -space-x-3">
          {crew.map((a) => (
            <img key={a.id} src={a.src} alt="" className="size-10 rounded-full ring-2 ring-brand-600" />
          ))}
        </div>
        <p className="text-sm text-white/80">Made for friends, families and every kind of crew.</p>
      </div>
    </aside>
  );
}

export function AuthLayout() {
  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <BrandPanel />
      <main className="relative flex min-h-dvh flex-col overflow-x-clip px-4 py-6 sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-brand-200/50 blur-3xl lg:hidden" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-pink-200/50 blur-3xl lg:hidden" />
        <div className="relative mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="relative mx-auto my-auto w-full max-w-[440px] animate-fade-up">
          <Outlet />
        </div>
        <p className="relative mt-8 text-center text-xs text-ink-soft">© {new Date().getFullYear()} Tripzy</p>
      </main>
    </div>
  );
}

/** Heading block shared by the auth screens. */
export function AuthHeader({ icon: Icon, title, subtitle, tone = 'brand' }) {
  const tones = {
    brand: 'from-brand-500 to-pop-pink',
    success: 'from-emerald-400 to-teal-500',
    error: 'from-rose-400 to-orange-400',
  };
  return (
    <header className="mb-7">
      {Icon && (
        <span className={`mb-5 grid size-14 place-items-center rounded-2xl bg-gradient-to-br ${tones[tone]} text-white shadow-glow animate-pop`}>
          <Icon className="size-7" aria-hidden="true" />
        </span>
      )}
      <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">{subtitle}</p>}
    </header>
  );
}
