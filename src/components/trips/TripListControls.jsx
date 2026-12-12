import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { TextField } from '../ui/TextField';
import { Select } from '../ui/Select';
import { SORT_OPTIONS } from '../../utils/trips';

/** Text input that reports its value after the user pauses typing. */
export function DebouncedField({ value, onCommit, delay = 350, ...props }) {
  const [draft, setDraft] = useState(value);
  const committed = useRef(value);

  // Follow external changes (e.g. "Clear filters", browser back).
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (draft === committed.current) return undefined;
    const timer = setTimeout(() => {
      committed.current = draft;
      onCommit(draft);
    }, delay);
    return () => clearTimeout(timer);
  }, [draft, delay, onCommit]);

  const clear = () => {
    setDraft('');
    committed.current = '';
    onCommit('');
  };

  return (
    <TextField
      {...props}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          committed.current = draft;
          onCommit(draft);
        }
      }}
      endAdornment={
        draft ? (
          <button
            type="button"
            onClick={clear}
            className="grid size-9 place-items-center rounded-xl text-ink-soft hover:bg-brand-50"
            aria-label={`Clear ${props.label.toLowerCase()}`}
          >
            <X className="size-4" />
          </button>
        ) : null
      }
    />
  );
}

export function TripListControls({ query, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_14rem]">
      <DebouncedField
        label="Search trips"
        type="search"
        icon={Search}
        placeholder="Search by trip name"
        maxLength={100}
        value={query.q}
        onCommit={(q) => onChange({ q })}
        className="[&_label]:sr-only sm:col-span-2 lg:col-span-1"
      />
      <DebouncedField
        label="Destination"
        icon={MapPin}
        placeholder="Filter by destination"
        maxLength={120}
        value={query.destination}
        onCommit={(destination) => onChange({ destination })}
        className="[&_label]:sr-only"
      />
      <Select
        label="Sort trips"
        hideLabel
        options={SORT_OPTIONS}
        value={query.sortValue}
        onChange={(event) => onChange({ sortValue: event.target.value })}
      />
    </div>
  );
}
