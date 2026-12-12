import { Check, X } from 'lucide-react';
import { PASSWORD_RULES, passwordScore } from '../../utils/validation';

const levels = [
  { label: 'Too weak', color: 'bg-rose-400' },
  { label: 'Too weak', color: 'bg-rose-400' },
  { label: 'Weak', color: 'bg-orange-400' },
  { label: 'Okay', color: 'bg-amber-400' },
  { label: 'Good', color: 'bg-lime-500' },
  { label: 'Strong', color: 'bg-emerald-500' },
];

export function PasswordStrength({ value = '', id }) {
  const score = passwordScore(value);
  const level = levels[score];
  return (
    <div id={id} className="mt-2.5 space-y-2" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {PASSWORD_RULES.map((rule, index) => (
            <span
              key={rule.id}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${index < score ? level.color : 'bg-brand-100'}`}
            />
          ))}
        </div>
        <span className="w-16 text-right text-xs font-semibold text-ink-soft">{value ? level.label : ''}</span>
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs min-[400px]:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(value);
          return (
            <li key={rule.id} className={`flex items-center gap-1.5 ${ok ? 'text-emerald-600' : 'text-ink-soft'}`}>
              {ok ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5 opacity-60" aria-hidden="true" />}
              <span>
                {rule.label}
                <span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
