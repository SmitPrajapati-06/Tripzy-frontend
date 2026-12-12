import { useId } from 'react';
import { Check } from 'lucide-react';
import { COVERS } from '../../utils/covers';
import { TripCover } from './TripCover';

/** Native radio group (arrow-key navigation for free) styled as an image gallery. */
export function CoverPicker({ value, onChange, error }) {
  const name = useId();
  const errorId = `${name}-error`;
  const selected = COVERS.find((cover) => cover.id === value);

  return (
    <fieldset aria-describedby={error ? errorId : undefined} aria-invalid={error ? 'true' : undefined}>
      <legend className="mb-1.5 text-sm font-semibold text-ink">Cover image</legend>
      <div className="relative mb-3 aspect-[21/9] overflow-hidden rounded-2xl ring-1 ring-brand-100">
        <TripCover coverId={value} className="size-full" alt={selected ? `${selected.name} cover preview` : 'No cover selected'} loading="eager" />
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink shadow-soft">
          {selected ? selected.name : 'Pick a cover below'}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
        {COVERS.map((cover) => {
          const checked = cover.id === value;
          return (
            <label
              key={cover.id}
              className={`group relative cursor-pointer overflow-hidden rounded-xl ring-2 transition has-[:focus-visible]:ring-brand-500 ${
                checked ? 'ring-brand-600 shadow-glow' : 'ring-transparent hover:ring-brand-200'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={cover.id}
                checked={checked}
                onChange={() => onChange(cover.id)}
                className="sr-only"
                aria-label={cover.name}
              />
              <TripCover coverId={cover.id} className="aspect-[4/3] w-full" />
              <span className="block truncate bg-white px-1.5 py-1 text-center text-[11px] font-semibold text-ink-soft sm:text-xs">
                {cover.name}
              </span>
              {checked && (
                <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-brand-600 text-white shadow animate-pop">
                  <Check className="size-4" aria-hidden="true" />
                </span>
              )}
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
