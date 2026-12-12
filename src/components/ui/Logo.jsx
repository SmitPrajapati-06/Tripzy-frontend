// Brand lock-up: the vector pin mark (public/brand/tripzy-mark.svg) plus the
// "Tripzy" wordmark with the gradient "zy" from the official logo.
export const BRAND_MARK_SRC = '/brand/tripzy-mark.svg';
export const BRAND_LOGO_SRC = '/brand/tripzy-logo.webp';
export const BRAND_TAGLINE = 'Make memories, not money calculations.';

export function Logo({ className = '', light = false }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <img src={BRAND_MARK_SRC} alt="" width="36" height="36" className="size-9 shrink-0 drop-shadow-sm" draggable="false" />
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        Trip
        <span
          className={`bg-gradient-to-r bg-clip-text text-transparent ${
            light ? 'from-pop-sun to-orange-200' : 'from-brand-600 via-fuchsia-500 to-orange-500'
          }`}
        >
          zy
        </span>
      </span>
    </span>
  );
}
