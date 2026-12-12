import { CalendarDays, IndianRupee, MapPin, Save, Type } from 'lucide-react';
import { Card, CardHeader } from '../ui/Card';
import { TextField } from '../ui/TextField';
import { TextArea } from '../ui/TextArea';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { CoverPicker } from './CoverPicker';
import { CURRENCIES, tripLengthDays } from '../../utils/trips';
import { DESCRIPTION_MAX, DESTINATION_MAX, MAX_DATE, MIN_DATE, TRIP_NAME_MAX } from '../../utils/tripForm';

/**
 * Shared by the create and edit pages. `form` is a useForm instance owned by the
 * page so it can apply server errors and resets.
 */
export function TripForm({ form, onSubmit, submitLabel, submitting, onCancel, disabled = false, children }) {
  const { values } = form;
  const days = values.startDate && values.endDate && values.endDate >= values.startDate ? tripLengthDays(values.startDate, values.endDate) : 0;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6" aria-busy={submitting || undefined}>
      <fieldset disabled={disabled || submitting} className="min-w-0 space-y-6">
        <Card>
          <CardHeader icon={Type} title="Trip details" description="The basics your crew will see first." />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <TextField
              label="Trip name"
              icon={Type}
              placeholder="e.g. Goa Getaway"
              maxLength={TRIP_NAME_MAX + 20}
              autoComplete="off"
              className="sm:col-span-2"
              {...form.bind('name')}
            />
            <TextField
              label="Destination"
              icon={MapPin}
              placeholder="e.g. Goa, India"
              maxLength={DESTINATION_MAX + 20}
              autoComplete="off"
              className="sm:col-span-2"
              {...form.bind('destination')}
            />
            <TextField label="Start date" type="date" icon={CalendarDays} min={MIN_DATE} max={MAX_DATE} {...form.bind('startDate')} />
            <TextField
              label="End date"
              type="date"
              icon={CalendarDays}
              min={values.startDate || MIN_DATE}
              max={MAX_DATE}
              hint={days ? `${days} ${days === 1 ? 'day' : 'days'}` : undefined}
              {...form.bind('endDate')}
            />
          </div>
        </Card>

        <Card>
          <CoverPicker value={values.coverId} onChange={(id) => form.setValue('coverId', id)} error={form.errors.coverId} />
        </Card>

        <Card>
          <CardHeader icon={IndianRupee} title="Budget & notes" description="Optional — you can add these later." />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <TextField
              label="Estimated budget (optional)"
              icon={IndianRupee}
              inputMode="decimal"
              placeholder="e.g. 45000"
              autoComplete="off"
              {...form.bind('budget')}
            />
            <Select label="Currency" options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} {...form.bind('currency')} />
            <TextArea
              label="Description (optional)"
              placeholder="What's the plan? Who's coming? Anything the crew should know?"
              maxLength={DESCRIPTION_MAX}
              rows={4}
              className="sm:col-span-2"
              {...form.bind('description')}
            />
          </div>
        </Card>
      </fieldset>

      {children}

      <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-3xl bg-white/90 p-2.5 shadow-soft ring-1 ring-brand-100 backdrop-blur sm:p-3 md:bottom-4">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" icon={Save} loading={submitting} loadingText="Saving…" disabled={disabled}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
