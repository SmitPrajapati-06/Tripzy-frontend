import { Card, CardHeader } from '../ui/Card';
import { Alert } from '../ui/Alert';
import { PiggyBank } from 'lucide-react';
import { formatMinor } from '../../utils/money';

const ROWS = [
  ['paid_minor', 'Total paid', 'What you paid for expenses'],
  ['share_minor', 'Your share', 'Your part of all expenses'],
  ['you_owe_minor', 'You owe', 'Across trips where you’re behind', 'text-rose-700'],
  ['youre_owed_minor', 'You’re owed', 'Across trips where you’re ahead', 'text-emerald-700'],
  ['outstanding_minor', 'Outstanding', 'Still to be settled, either way'],
  ['settled_paid_minor', 'Settled: you paid', 'Confirmed payments you made'],
  ['settled_received_minor', 'Settled: you received', 'Confirmed payments to you'],
];

export function FinancialOverview({ finances, consistent }) {
  return (
    <Card id="finances" aria-label="Financial overview" className="scroll-mt-24">
      <CardHeader icon={PiggyBank} title="Financial overview" description="Across your trips, without archived ones." />
      {!consistent && (
        <Alert variant="warning" title="Some numbers may be off" className="mb-4">
          <p>The saved splits of at least one trip don't add up to its expenses. Open that trip's Settlements tab for details.</p>
        </Alert>
      )}
      {!finances.length && <p className="text-sm text-ink-soft">Once you're on a trip, what you paid and owe shows up here.</p>}
      <div className="space-y-6">
        {finances.map((f) => (
          <div key={f.currency} role="group" aria-label={`Totals in ${f.currency}`}>
            {finances.length > 1 && <h3 className="mb-2 text-sm font-bold text-ink-soft">{f.currency}</h3>}
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {ROWS.map(([field, label, hint, tone = 'text-ink']) => (
                <div key={field} className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-brand-50">
                  <dt className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{label}</span>
                    <span className="block text-xs text-ink-soft">{hint}</span>
                  </dt>
                  <dd className={`shrink-0 font-extrabold tabular-nums ${tone}`}>{formatMinor(f[field], f.currency)}</dd>
                </div>
              ))}
            </dl>
            {(f.pending_paid_minor > 0 || f.pending_received_minor > 0) && (
              <p className="mt-3 text-xs text-ink-soft">
                Not counted until confirmed: {formatMinor(f.pending_paid_minor, f.currency)} you reported paying,{' '}
                {formatMinor(f.pending_received_minor, f.currency)} reported to you.
              </p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
