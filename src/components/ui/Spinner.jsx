import { TripzyAnimatedLogo } from '../brand/TripzyAnimatedLogo';

/** Tripzy's circular loader: a little plane flying laps. Takes the text colour, so it fits any button. */
export function Spinner({ className = 'size-5', label }) {
  return (
    <>
      <svg viewBox="0 0 24 24" fill="none" className={`tz-spinner animate-spin ${className}`} aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="2.5" />
        <path d="M3 12a9 9 0 0 1 14.5-7.1" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path
          d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
          fill="currentColor"
          transform="translate(19.3 7.2) rotate(140) scale(.46) translate(-11.5 -12)"
        />
      </svg>
      {label && <span className="sr-only">{label}</span>}
    </>
  );
}

export function FullPageLoader({ label = 'Loading Tripzy…' }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface" role="status" aria-live="polite">
      <div className="tz-delayed flex flex-col items-center gap-4">
        <TripzyAnimatedLogo className="size-36 sm:size-44" />
        <p className="text-sm font-medium text-ink-soft">{label}</p>
      </div>
    </div>
  );
}
