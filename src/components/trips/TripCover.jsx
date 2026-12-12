import { ImageOff } from 'lucide-react';
import { getCover } from '../../utils/covers';

/** A bundled cover illustration. Unknown IDs fall back to a neutral gradient. */
export function TripCover({ coverId, className = '', alt = '', loading = 'lazy' }) {
  const cover = getCover(coverId);
  if (!cover) {
    return (
      <div className={`grid place-items-center bg-gradient-to-br from-brand-200 to-pink-200 text-brand-500 ${className}`} role="img" aria-label={alt || undefined}>
        <ImageOff className="size-8 opacity-60" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={cover.src}
      alt={alt}
      loading={loading}
      decoding="async"
      draggable="false"
      className={`bg-brand-100 object-cover ${className}`}
    />
  );
}
