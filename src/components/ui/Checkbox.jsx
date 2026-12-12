import { useId } from 'react';
import { Check } from 'lucide-react';

export function Checkbox({ label, description, checked, onChange, id, ...props }) {
  const generated = useId();
  const inputId = id || generated;
  return (
    <label htmlFor={inputId} className="group flex cursor-pointer select-none items-start gap-3">
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input
          id={inputId}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 size-5 cursor-pointer appearance-none rounded-md border-2 border-brand-200 bg-white transition checked:border-brand-600 checked:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          {...props}
        />
        <Check className="pointer-events-none relative size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden="true" />
      </span>
      <span className="text-sm">
        <span className="font-medium text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-soft">{description}</span>}
      </span>
    </label>
  );
}
