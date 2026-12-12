import { useId } from 'react';
import { Check, CheckCheck, CircleAlert, CircleCheck, Wand2, X } from 'lucide-react';
import { UserAvatar } from '../avatar/UserAvatar';
import { CategoryIcon } from './ExpenseBits';
import { SPLIT_TYPES } from '../../utils/expenses';
import { formatMinor, formatPercent, minorToInput } from '../../utils/money';
import { payerAllocation, previewInput, splitAllocation } from '../../utils/expenseForm';
import { estimateSplit } from '../../utils/splitEngine';

/** Numbered form section. */
export function FormSection({ step, title, description, children, id, invalid = false }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-24 rounded-3xl bg-white p-4 shadow-soft ring-1 transition sm:p-6 ${invalid ? 'ring-rose-300' : 'ring-brand-100/70'}`}
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-pop-pink text-sm font-bold text-white" aria-hidden="true">
          {step}
        </span>
        <div className="min-w-0">
          <h3 id={`${id}-title`} className="text-base font-bold text-ink sm:text-lg">
            {title}
          </h3>
          {description && <p className="text-sm text-ink-soft">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** A text input for money: "₹" prefix, decimal keyboard, no number spinner. */
export function MoneyInput({ label, value, onChange, error, hint, id, hideLabel = false, size = 'lg', ...props }) {
  const generated = useId();
  const inputId = id || generated;
  const errorId = `${inputId}-error`;
  const big = size === 'lg';
  return (
    <div className="min-w-0">
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-semibold text-ink'}>
        {label}
      </label>
      <div className="relative">
        <span
          className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-ink-soft ${big ? 'text-xl' : 'text-sm'}`}
          aria-hidden="true"
        >
          ₹
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={[
            'w-full rounded-2xl border bg-white pr-4 font-bold tabular-nums text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-soft/50',
            'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15',
            big ? 'h-14 pl-10 text-2xl' : 'h-11 pl-8 text-base sm:text-sm pointer-coarse:text-base',
            error ? 'border-rose-400' : 'border-brand-100 hover:border-brand-200',
          ].join(' ')}
          {...props}
        />
      </div>
      {hint && !error && <p className="mt-1.5 text-xs text-ink-soft">{hint}</p>}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function CategoryPicker({ categories, value, onChange, error }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-ink">Category</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {categories.map((c) => (
          <label key={c.id} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={c.id}
              checked={value === c.id}
              onChange={() => onChange(c.id)}
              className="peer sr-only"
            />
            <span className="flex min-h-12 flex-col items-center gap-1.5 rounded-2xl bg-white p-2 text-center text-xs font-semibold min-[400px]:flex-row min-[400px]:pr-3 min-[400px]:text-left sm:text-sm text-ink ring-1 ring-brand-100 transition peer-checked:bg-brand-50 peer-checked:ring-2 peer-checked:ring-brand-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 hover:ring-brand-300">
              <CategoryIcon category={c} size="sm" className="!size-8 !rounded-xl [&_svg]:!size-4" />
              <span className="min-w-0 break-words leading-tight">{c.name}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function PersonCheck({ person, checked, onToggle, children, disabled = false }) {
  const id = useId();
  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl p-2.5 ring-1 transition sm:flex-row sm:items-center ${
        checked ? 'bg-brand-50/70 ring-brand-300' : 'bg-white ring-brand-100'
      }`}
    >
      <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <span className="relative grid size-5 shrink-0 place-items-center">
          <input
            id={id}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onToggle(e.target.checked)}
            className="peer absolute inset-0 size-5 cursor-pointer appearance-none rounded-md border-2 border-brand-200 bg-white transition checked:border-brand-600 checked:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          />
          <Check className="pointer-events-none relative size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden="true" />
        </span>
        <UserAvatar avatarId={person.avatar_id} name={person.full_name} size="xs" ring={false} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">
            {person.full_name}
            {person.is_me && <span className="font-normal text-ink-soft"> (you)</span>}
          </span>
          {person.former && <span className="block text-xs text-ink-soft">No longer in this trip</span>}
        </span>
      </label>
      {children && <div className="w-full sm:w-44 sm:shrink-0">{children}</div>}
    </div>
  );
}

function AllocationStatus({ remainingMinor, allocatedMinor, totalMinor, currency, unit = 'allocated', remainingLabel = 'remaining.', overLabel = 'too much.' }) {
  if (totalMinor === null) {
    return <p className="text-sm text-ink-soft">Enter the total amount first.</p>;
  }
  const ok = remainingMinor === 0;
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <p
      className={`flex flex-wrap items-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-semibold ring-1 ${
        ok ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'
      }`}
      aria-live="polite"
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {formatMinor(allocatedMinor, currency)} of {formatMinor(totalMinor, currency)} {unit}.
      {!ok &&
        (remainingMinor > 0 ? (
          <span className="font-normal">{formatMinor(remainingMinor, currency)} {remainingLabel}</span>
        ) : (
          <span className="font-normal">{formatMinor(-remainingMinor, currency)} {overLabel}</span>
        ))}
    </p>
  );
}

export function PayersEditor({ people, values, setValues, currency, showErrors, error }) {
  const allocation = payerAllocation(values, currency);
  const toggle = (id, on) =>
    setValues((v) => {
      const payerIds = on ? [...v.payerIds, id] : v.payerIds.filter((x) => x !== id);
      const payerAmounts = { ...v.payerAmounts };
      // Going from one payer to several: the first payer starts with the full amount.
      if (on && v.payerIds.length === 1 && !payerAmounts[v.payerIds[0]]) payerAmounts[v.payerIds[0]] = v.amount;
      return { ...v, payerIds, payerAmounts };
    });
  const setAmount = (id, text) => setValues((v) => ({ ...v, payerAmounts: { ...v.payerAmounts, [id]: text } }));
  /** Give this payer whatever is left after everyone else's amounts (integer maths). */
  const fillRemaining = (id) => {
    const current = payerAllocation({ ...values, payerAmounts: { ...values.payerAmounts, [id]: '0' } }, currency);
    if (current.remainingMinor > 0) setAmount(id, minorToInput(current.remainingMinor, currency));
  };
  const multi = values.payerIds.length > 1;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2">
        {people.map((person) => {
          const selected = values.payerIds.includes(person.id);
          return (
            <PersonCheck
              key={person.id}
              person={person}
              checked={selected}
              disabled={person.former && !selected}
              onToggle={(on) => toggle(person.id, on)}
            >
              {selected && multi && (
                <div className="flex items-start gap-1.5">
                  <div className="min-w-0 flex-1">
                    <MoneyInput
                      label={`Amount paid by ${person.full_name}`}
                      hideLabel
                      size="sm"
                      placeholder="0.00"
                      value={values.payerAmounts[person.id] ?? ''}
                      onChange={(text) => setAmount(person.id, text)}
                      error={showErrors ? allocation.errors[person.id] : undefined}
                    />
                  </div>
                  <button
                    type="button"
                    title="Fill in the remaining amount"
                    aria-label={`Give ${person.full_name} the remaining amount`}
                    onClick={() => fillRemaining(person.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-2xl text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50"
                  >
                    <Wand2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              {selected && !multi && allocation.totalMinor !== null && (
                <p className="text-right text-sm font-bold tabular-nums text-ink">{formatMinor(allocation.totalMinor, currency)}</p>
              )}
            </PersonCheck>
          );
        })}
      </div>
      {multi && <AllocationStatus {...allocation} currency={currency} />}
      {!multi && values.payerIds.length === 1 && <p className="text-xs text-ink-soft">One person paid the full amount. Select more people if several paid.</p>}
      {showErrors && error && (
        <p className="text-sm font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ParticipantsPicker({ people, values, setValues, error, showErrors }) {
  const ids = values.participantIds;
  const selectable = people.filter((p) => !p.former || ids.includes(p.id));
  const set = (participantIds) => setValues((v) => ({ ...v, participantIds }));
  const toggle = (id, on) => set(on ? [...ids, id] : ids.filter((x) => x !== id));
  const everyone = people.filter((p) => !p.former).map((p) => p.id);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-soft" aria-live="polite">
          <strong className="text-ink">{ids.length}</strong> of {selectable.length} selected
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => set([...new Set([...ids.filter((id) => !everyone.includes(id)), ...everyone])])}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
          >
            <CheckCheck className="size-4" aria-hidden="true" /> All members
          </button>
          <button
            type="button"
            onClick={() => set([])}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-soft ring-1 ring-brand-100 hover:bg-brand-50"
          >
            <X className="size-4" aria-hidden="true" /> Clear
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {selectable.map((person) => (
          <PersonCheck key={person.id} person={person} checked={ids.includes(person.id)} onToggle={(on) => toggle(person.id, on)} />
        ))}
      </div>
      {showErrors && error && (
        <p className="text-sm font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** "≈ ₹333.33" next to each person: the live estimate of their share. */
function EstimatedShare({ row, currency }) {
  if (!row) return <span className="text-xs text-ink-soft">—</span>;
  return (
    <span className="text-right text-sm font-bold tabular-nums text-ink">
      {formatMinor(row.share, currency)}
      {row.adjustment > 0 && (
        <span className="ml-0.5 text-xs font-semibold text-brand-600" title="Includes the rounding remainder">
          *
        </span>
      )}
    </span>
  );
}

function RoundingNote({ estimate, byId, currency }) {
  if (!estimate || estimate.remainder === 0) return null;
  const who = Object.entries(estimate.rows)
    .filter(([, r]) => r.adjustment > 0)
    .map(([id]) => byId[id]?.full_name ?? 'a former member');
  const unit = formatMinor(1, currency);
  return (
    <p className="rounded-2xl bg-brand-50/70 p-3 text-xs text-ink-soft ring-1 ring-brand-100">
      * The amount doesn’t divide exactly, so {estimate.remainder === 1 ? `1 extra ${unit}` : `${estimate.remainder} extra units of ${unit}`}{' '}
      {estimate.remainder === 1 ? 'goes' : 'go'} to {who.join(', ')}, keeping the total exact. The same person always gets it for the
      same split.
    </p>
  );
}

export function SplitEditor({ people, values, setValues, currency, showErrors, error }) {
  const name = useId();
  const split = splitAllocation(values, currency);
  const preview = previewInput(values, currency);
  const estimate = preview ? estimateSplit(preview) : null;
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const setType = (splitType) => setValues((v) => ({ ...v, splitType }));
  const setValue = (id, text) => setValues((v) => ({ ...v, splitValues: { ...v.splitValues, [id]: text } }));
  const type = values.splitType;
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="sr-only">How should this expense be split?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(SPLIT_TYPES).map(([key, info]) => (
            <label key={key} className="cursor-pointer">
              <input type="radio" name={name} value={key} checked={type === key} onChange={() => setType(key)} className="peer sr-only" />
              <span className="flex min-h-11 items-center justify-center rounded-2xl px-3 text-center text-sm font-semibold text-ink ring-1 ring-brand-100 transition peer-checked:bg-brand-600 peer-checked:text-white peer-checked:ring-brand-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 hover:ring-brand-300">
                {info.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-ink-soft">{SPLIT_TYPES[type].hint}</p>

      {type === 'equal' ? (
        values.participantIds.length ? (
          <div className="space-y-2">
            <p className="text-sm text-ink-soft">
              Shared equally among <strong className="text-ink">{values.participantIds.length}</strong>{' '}
              {values.participantIds.length === 1 ? 'person' : 'people'}.
            </p>
            <ul className="divide-y divide-brand-100 rounded-2xl bg-white ring-1 ring-brand-100" aria-label="Estimated shares">
              {values.participantIds.map((id) => {
                const person = byId[id];
                if (!person) return null;
                return (
                  <li key={id} className="flex items-center gap-3 px-3 py-2">
                    <UserAvatar avatarId={person.avatar_id} name={person.full_name} size="xs" ring={false} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{person.full_name}</span>
                    <EstimatedShare row={estimate?.rows[id]} currency={currency} />
                  </li>
                );
              })}
            </ul>
            {!estimate && <p className="text-xs text-ink-soft">Enter the amount to see each share.</p>}
            <RoundingNote estimate={estimate} byId={byId} currency={currency} />
          </div>
        ) : (
          <p className="text-sm text-ink-soft">Choose participants first.</p>
        )
      ) : !values.participantIds.length ? (
        <p className="text-sm text-ink-soft">Choose participants first.</p>
      ) : (
        <div className="space-y-2">
          {values.participantIds.map((id) => {
            const person = byId[id];
            if (!person) return null;
            const label = `${SPLIT_TYPES[type].label} for ${person.full_name}`;
            return (
              <div key={id} className="flex flex-col gap-2 rounded-2xl bg-white p-2.5 ring-1 ring-brand-100 sm:flex-row sm:items-center">
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <UserAvatar avatarId={person.avatar_id} name={person.full_name} size="xs" ring={false} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{person.full_name}</span>
                  {type !== 'exact' && (
                    <span className="sm:hidden">
                      <EstimatedShare row={estimate?.rows[id]} currency={currency} />
                    </span>
                  )}
                </span>
                {type !== 'exact' && (
                  <span className="hidden w-28 justify-end sm:flex" aria-label={`Estimated share for ${person.full_name}`}>
                    <EstimatedShare row={estimate?.rows[id]} currency={currency} />
                  </span>
                )}
                <div className="w-full sm:w-44">
                  {type === 'exact' ? (
                    <MoneyInput
                      label={label}
                      hideLabel
                      size="sm"
                      placeholder="0.00"
                      value={values.splitValues[id] ?? ''}
                      onChange={(text) => setValue(id, text)}
                      error={showErrors ? split.errors[id] : undefined}
                    />
                  ) : (
                    <SuffixInput
                      label={label}
                      suffix={type === 'percentage' ? '%' : 'shares'}
                      value={values.splitValues[id] ?? ''}
                      onChange={(text) => setValue(id, text)}
                      error={showErrors ? split.errors[id] : undefined}
                      inputMode={type === 'percentage' ? 'decimal' : 'numeric'}
                    />
                  )}
                </div>
              </div>
            );
          })}
          {type === 'exact' && (
            <AllocationStatus
              totalMinor={split.target}
              allocatedMinor={split.total}
              remainingMinor={split.target === null ? null : split.target - split.total}
              currency={currency}
              remainingLabel="remaining to allocate."
              overLabel="more than the expense total."
            />
          )}
          {type === 'percentage' && (
            <p
              className={`rounded-2xl px-3 py-2 text-sm font-semibold ring-1 ${
                split.total === 10_000 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'
              }`}
              aria-live="polite"
            >
              {formatPercent(split.total)} of 100% assigned.
              {split.total !== 10_000 && <span className="font-normal"> Your percentages must total 100%.</span>}
            </p>
          )}
          {type === 'shares' && (
            <p
              className={`rounded-2xl px-3 py-2 text-sm font-semibold ring-1 ${
                Object.keys(split.errors).length || split.total <= 0
                  ? 'bg-amber-50 text-amber-800 ring-amber-200'
                  : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              }`}
              aria-live="polite"
            >
              {Object.keys(split.errors).length || split.total <= 0
                ? 'Enter valid share values.'
                : `${split.total.toLocaleString('en-IN')} ${split.total === 1 ? 'share' : 'shares'} in total.`}
            </p>
          )}
          {type !== 'exact' && <RoundingNote estimate={estimate} byId={byId} currency={currency} />}
        </div>
      )}
      {values.participantIds.length > 0 && (
        <p className="text-xs text-ink-soft">Shares shown here are an estimate. Tripzy calculates the exact split when you save.</p>
      )}
      {showErrors && error && (
        <p className="text-sm font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SuffixInput({ label, suffix, value, onChange, error, inputMode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? 'true' : undefined}
          className={`h-11 w-full rounded-2xl border bg-white pl-4 pr-16 text-base sm:text-sm pointer-coarse:text-base font-bold tabular-nums text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 ${
            error ? 'border-rose-400' : 'border-brand-100 hover:border-brand-200'
          }`}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-soft">{suffix}</span>
      </div>
      {error && (
        <p className="mt-1 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
