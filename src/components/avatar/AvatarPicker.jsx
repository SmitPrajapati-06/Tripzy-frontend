import { useRef } from 'react';
import { Check } from 'lucide-react';
import { AVATARS } from '../../utils/avatars';

/**
 * Accessible avatar gallery (WAI-ARIA radio group): arrow keys move between
 * options, Space/Enter or click selects. Responsive 4–5–6–… column grid.
 */
export function AvatarPicker({ value, onChange, label = 'Choose your avatar' }) {
  const buttons = useRef([]);
  const selectedIndex = AVATARS.findIndex((a) => a.id === value);
  const focusIndex = selectedIndex >= 0 ? selectedIndex : 0;

  const onKeyDown = (event, index) => {
    const moves = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next = null;
    if (event.key in moves) next = (index + moves[event.key] + AVATARS.length) % AVATARS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = AVATARS.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(AVATARS[next].id);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-4 gap-3 min-[420px]:grid-cols-5 sm:gap-4 md:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6"
    >
      {AVATARS.map((avatar, index) => {
        const selected = avatar.id === value;
        return (
          <button
            key={avatar.id}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={avatar.name}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => onChange(avatar.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`group relative aspect-square w-full rounded-full p-1 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
              selected ? 'bg-gradient-to-br from-brand-500 to-pop-pink shadow-glow' : 'bg-transparent hover:scale-105'
            }`}
          >
            <img
              src={avatar.src}
              alt=""
              className={`size-full rounded-full bg-white object-cover ring-2 transition ${selected ? 'ring-white' : 'ring-brand-100 group-hover:ring-brand-300'}`}
              draggable="false"
            />
            {selected && (
              <span className="absolute -right-0.5 -top-0.5 grid size-6 place-items-center rounded-full bg-brand-600 text-white ring-2 ring-white animate-pop">
                <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
