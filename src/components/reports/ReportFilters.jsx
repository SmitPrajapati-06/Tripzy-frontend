import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { TextField } from '../ui/TextField';
import { CategoryIcon } from '../expenses/ExpenseBits';
import { DebouncedField } from '../trips/TripListControls';
import { PERIODS } from '../../utils/reports';

const PANEL = 'rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:p-5';

function CustomRange({ view, onApply, onReset }) {
  const [from, setFrom] = useState(view.dateFrom);
  const [to, setTo] = useState(view.dateTo);
  const [error, setError] = useState(null);
  const submit = (event) => {
    event.preventDefault();
    if (!from || !to) setError('Choose a start and an end date.');
    else if (from > to) setError('The end date can’t be before the start date.');
    else {
      setError(null);
      onApply({ period: 'custom', dateFrom: from, dateTo: to });
    }
  };
  return (
    <form onSubmit={submit} noValidate className={`${PANEL} animate-fade-up`} aria-label="Custom date range">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
        <TextField label="Start date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label="End date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button type="submit" icon={Check} className="h-12">
          Apply
        </Button>
        <Button variant="secondary" icon={RotateCcw} className="h-12" onClick={onReset}>
          Reset
        </Button>
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function MoreFilters({ id, view, amounts, update, categories, people }) {
  const choices = (selected) => {
    const list = [{ value: '', label: 'Anyone' }, ...people.map((p) => ({ value: p.id, label: p.full_name }))];
    return selected && !people.some((p) => p.id === selected) ? [...list, { value: selected, label: 'Someone else' }] : list;
  };
  const setMin = useCallback((min) => update({ min }), [update]);
  const setMax = useCallback((max) => update({ max }), [update]);
  return (
    <div id={id} className={`${PANEL} space-y-4 animate-fade-up`}>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = view.categories.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => update({ toggleCategory: c.id })}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold ring-1 transition ${
                  on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink ring-brand-200 hover:bg-brand-50'
                }`}
              >
                <CategoryIcon category={c} size="sm" className="!size-7 !rounded-full [&_svg]:!size-4" />
                {c.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Paid by" options={choices(view.paidBy)} value={view.paidBy} onChange={(e) => update({ paidBy: e.target.value })} />
        <Select label="Shared by" options={choices(view.participant)} value={view.participant} onChange={(e) => update({ participant: e.target.value })} />
        <DebouncedField label="Minimum amount" inputMode="decimal" placeholder="e.g. 100" maxLength={20} value={view.min} error={amounts.minError} onCommit={setMin} />
        <DebouncedField label="Maximum amount" inputMode="decimal" placeholder="e.g. 5000" maxLength={20} value={view.max} error={amounts.maxError} onCommit={setMax} />
      </div>
    </div>
  );
}

export function ReportFilters({ trip, trips, onTrip, query, categories, people }) {
  const { view, amounts, update, reset, moreFilters } = query;
  const [choosing, setChoosing] = useState(false); // "Custom range" picked, nothing applied yet
  const [open, setOpen] = useState(moreFilters > 0);
  const custom = choosing || view.period === 'custom';
  useEffect(() => setChoosing(false), [view.period, trip.id]);

  const pickPeriod = (period) => {
    if (period === 'custom') setChoosing(true);
    else {
      setChoosing(false);
      update({ period });
    }
  };
  const tripOptions = trips.some((t) => t.id === trip.id) ? trips : [trip, ...trips];

  return (
    <section aria-label="Report filters" className="space-y-3">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
        <Select
          label="Trip"
          options={tripOptions.map((t) => ({ value: t.id, label: t.status === 'archived' ? `${t.name} (archived)` : t.name }))}
          value={trip.id}
          onChange={(e) => onTrip(e.target.value)}
        />
        <Select label="Date range" options={PERIODS} value={custom ? 'custom' : view.period} onChange={(e) => pickPeriod(e.target.value)} />
        <Button
          variant="secondary"
          icon={SlidersHorizontal}
          className="h-12"
          aria-expanded={open}
          aria-controls="report-filters"
          onClick={() => setOpen((v) => !v)}
        >
          Filters
          {moreFilters > 0 && <span className="ml-1.5 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{moreFilters}</span>}
        </Button>
      </div>
      {custom && (
        <CustomRange
          key={`${trip.id}${view.dateFrom}${view.dateTo}`}
          view={view}
          onApply={update}
          onReset={() => {
            setChoosing(false);
            update({ period: 'all' });
          }}
        />
      )}
      {open && <MoreFilters id="report-filters" view={view} amounts={amounts} update={update} categories={categories} people={people} />}
      {view.period !== 'all' || moreFilters > 0 ? (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={reset}>
            Reset filters
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** Always says which dates (and filters) the numbers on the page are about. */
export function ActiveRange({ text, filters, updating }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-brand-50/70 px-4 py-3 text-sm text-ink-soft ring-1 ring-brand-100" aria-live="polite">
      <CalendarDays className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
      <span>
        Showing <strong className="text-ink">{text}</strong>
        {filters ? <> · {filters}</> : null}
      </span>
      {updating && <span className="text-xs">Updating…</span>}
    </p>
  );
}
