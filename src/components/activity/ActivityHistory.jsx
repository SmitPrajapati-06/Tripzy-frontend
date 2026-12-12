import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { TextField } from '../ui/TextField';
import { DebouncedField } from '../trips/TripListControls';
import { ActivityFeed } from './ActivityFeed';
import { ActivityDetailsDialog } from './ActivityDetailsDialog';
import { ACTIVITY_ACTIONS, ACTIVITY_CATEGORIES } from '../../utils/activity';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILTERS = ['category', 'action', 'member', 'q', 'from', 'to'];
const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

const chip = (active) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
    active ? 'bg-brand-600 text-white shadow-glow' : 'bg-white text-ink-soft ring-1 ring-brand-100 hover:bg-brand-50'
  }`;

/** Filters live in the URL: they survive a refresh, the back button and opening an entry. */
function useActivityFilters(categories) {
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => {
    const get = (key) => params.get(key) ?? '';
    const category = categories.includes(get('category')) ? get('category') : '';
    const offered = Object.assign({}, ...(category ? [category] : categories).map((c) => ACTIVITY_ACTIONS[c]));
    return {
      category,
      action: get('action') in offered ? get('action') : '',
      member: UUID_RE.test(get('member')) ? get('member') : '',
      q: get('q').slice(0, 100),
      from: isDay(get('from')) ? get('from') : '',
      to: isDay(get('to')) ? get('to') : '',
      sort: get('sort') === 'oldest' ? 'oldest' : 'newest',
      entry: UUID_RE.test(get('entry')) ? get('entry') : null,
    };
  }, [params, categories]);

  const update = useCallback(
    (changes, options) =>
      setParams((current) => {
        const next = new URLSearchParams(current);
        Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
        return next;
      }, options),
    [setParams],
  );
  const clear = () => update(Object.fromEntries(FILTERS.map((key) => [key, ''])));

  const badRange = Boolean(view.from && view.to && view.from > view.to);
  const query = useMemo(
    () => ({
      category: view.category,
      action: view.action,
      memberId: view.member,
      q: view.q.trim(),
      dateFrom: view.from,
      dateTo: badRange ? '' : view.to,
      sort: view.sort,
    }),
    [view, badRange],
  );
  return { view, query, badRange, update, clear, filtered: FILTERS.some((key) => view[key]) };
}

/**
 * Filters + timeline + details. `members`: people to filter by, or null.
 * `categories`: the ones that can occur here.
 */
export function ActivityHistory({ scope, categories, members = null }) {
  const { view, query, badRange, update, clear, filtered } = useActivityFilters(categories);
  const [open, setOpen] = useState(() => Boolean(view.action || view.member || view.from || view.to));
  const extra = [view.action, view.member, view.from, view.to].filter(Boolean).length;
  const onSearch = useCallback((q) => update({ q }, { replace: true }), [update]);

  const actionOptions = [
    { value: '', label: 'Any action' },
    ...(view.category ? [view.category] : categories).flatMap((c) =>
      Object.entries(ACTIVITY_ACTIONS[c]).map(([value, label]) => ({ value, label })),
    ),
  ];
  const memberOptions = members && [
    { value: '', label: 'Anyone' },
    ...members.map((m) => ({ value: m.id, label: m.is_me ? `${m.full_name} (you)` : m.full_name })),
    // Came from a link, but isn't a current member.
    ...(view.member && members.length && !members.some((m) => m.id === view.member) ? [{ value: view.member, label: 'Former member' }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
        <button type="button" className={chip(!view.category)} aria-pressed={!view.category} onClick={() => update({ category: '', action: '' })}>
          All
        </button>
        {categories.map((value) => {
          const { plural, label, icon: Icon } = ACTIVITY_CATEGORIES[value];
          return (
            <button
              key={value}
              type="button"
              className={chip(view.category === value)}
              aria-pressed={view.category === value}
              onClick={() => update({ category: value, action: '' })}
            >
              <Icon className="size-4" aria-hidden="true" /> {categories.includes('account') ? plural : label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
        <DebouncedField
          label="Search activity"
          type="search"
          icon={Search}
          placeholder="Search activity"
          maxLength={100}
          value={view.q}
          onCommit={onSearch}
          className="[&_label]:sr-only"
        />
        <Select
          label="Sort activity"
          hideLabel
          options={SORTS}
          value={view.sort}
          onChange={(event) => update({ sort: event.target.value === 'oldest' ? 'oldest' : '' })}
        />
        <Button
          variant="secondary"
          icon={SlidersHorizontal}
          className="!h-12"
          aria-expanded={open}
          aria-controls="activity-filters"
          onClick={() => setOpen((v) => !v)}
        >
          Filters{extra ? ` (${extra})` : ''}
        </Button>
      </div>

      <div id="activity-filters" hidden={!open}>
        <Card as="div" className="!p-4 sm:!p-5">
          <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${members ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
            {memberOptions && (
              <Select label="Person" options={memberOptions} value={view.member} onChange={(event) => update({ member: event.target.value })} />
            )}
            <Select label="Action" options={actionOptions} value={view.action} onChange={(event) => update({ action: event.target.value })} />
            <TextField label="From" type="date" value={view.from} max={view.to || undefined} onChange={(event) => update({ from: event.target.value })} />
            <TextField
              label="To"
              type="date"
              value={view.to}
              min={view.from || undefined}
              error={badRange ? 'This is before the start date' : undefined}
              onChange={(event) => update({ to: event.target.value })}
            />
          </div>
        </Card>
      </div>
      {filtered && (
        <Button variant="ghost" size="sm" icon={RotateCcw} onClick={clear}>
          Clear filters
        </Button>
      )}

      <Card className="!p-3 sm:!p-5" aria-label="Activity">
        <ActivityFeed scope={scope} query={query} filtered={filtered} onClear={clear} onOpen={(entry) => update({ entry })} />
      </Card>
      <ActivityDetailsDialog id={view.entry} onClose={() => update({ entry: '' }, { replace: true })} />
    </div>
  );
}
