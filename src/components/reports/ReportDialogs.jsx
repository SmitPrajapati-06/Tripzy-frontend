import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { FileSpreadsheet } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Spinner } from '../ui/Spinner';
import { CategoryIcon } from '../expenses/ExpenseBits';
import { Pagination } from '../trips/Pagination';
import { BalanceText } from './ReportSections';
import { useReport } from '../../hooks/useReport';
import { formatMinor, formatPercent } from '../../utils/money';
import { formatExpenseDate } from '../../utils/expenses';
import { formatDateTime, methodLabel } from '../../utils/settlements';
import { CSV_REPORTS, MEMBER_PAGE_SIZE } from '../../utils/reports';

export function CsvDialog({ open, busy, rangeText, onExport, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} title="Export CSV" description={`Covers: ${rangeText}. Opens in Excel, Google Sheets and Numbers.`}>
      <ul className="space-y-2">
        {CSV_REPORTS.map(({ value, label, hint }) => (
          <li key={value}>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => onExport(value)}
              className="flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-brand-100 transition hover:bg-brand-50 disabled:opacity-60"
            >
              {busy === value ? <Spinner className="size-5 shrink-0 text-brand-600" /> : <FileSpreadsheet className="size-5 shrink-0 text-brand-600" aria-hidden="true" />}
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{label}</span>
                <span className="block text-xs text-ink-soft">{hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-soft">
        {label} {hint && <span className="text-xs">({hint})</span>}
      </dt>
      <dd className="text-right font-bold tabular-nums text-ink">{children}</dd>
    </div>
  );
}

const H3 = ({ children }) => <h3 className="mb-2 text-sm font-bold text-ink">{children}</h3>;

function MemberBody({ data, currency, tripId, onPage, loading }) {
  const m = data.member;
  const money = (minor) => formatMinor(minor, currency);
  return (
    <div className={`space-y-6 text-sm ${loading ? 'opacity-60' : ''}`}>
      <dl className="space-y-2 rounded-2xl bg-brand-50/60 p-4 ring-1 ring-brand-100">
        <Row label="Paid for expenses" hint={formatPercent(m.paid_percent_bp)}>{money(m.paid_minor)}</Row>
        <Row label="Share of expenses" hint={formatPercent(m.share_percent_bp)}>{money(m.share_minor)}</Row>
        <Row label="Net">{`${m.net_minor > 0 ? '+' : ''}${money(m.net_minor)}`}</Row>
        <Row label="Expenses">
          {m.paid_count} paid, {m.participated_count} shared
        </Row>
        <div className="space-y-2 border-t border-brand-100 pt-2">
          <Row label="Payments made" hint="whole trip">{money(m.settlements_paid_minor)}</Row>
          <Row label="Payments received" hint="whole trip">{money(m.settlements_received_minor)}</Row>
          <Row label="Balance now" hint="whole trip">
            <BalanceText member={m} currency={currency} />
          </Row>
        </div>
      </dl>

      {data.categories.length > 0 && (
        <section>
          <H3>By category</H3>
          <ul className="space-y-2">
            {data.categories.map((c) => (
              <li key={c.category.id} className="flex items-center gap-2.5">
                <CategoryIcon category={c.category} size="sm" className="!size-8 !rounded-xl [&_svg]:!size-4" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.category.name}</span>
                  <span className="block text-xs text-ink-soft">
                    {formatPercent(c.percent_bp)} of their share · paid {money(c.paid_minor)}
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">{money(c.share_minor)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <H3>Expenses ({data.contributions_total})</H3>
        {data.contributions.length === 0 ? (
          <p className="text-ink-soft">No expenses in this report.</p>
        ) : (
          <>
            <ul className="divide-y divide-brand-50">
              {data.contributions.map((c) => (
                <li key={c.expense_id} className="py-2">
                  <Link to={`/trips/${tripId}/expenses/${c.expense_id}`} className="font-semibold text-ink underline decoration-brand-300 underline-offset-4 [overflow-wrap:anywhere] hover:text-brand-700">
                    {c.title}
                  </Link>
                  <p className="text-xs text-ink-soft">
                    {formatExpenseDate(c.expense_date)} · {money(c.amount_minor)} in total
                  </p>
                  <p className="text-xs tabular-nums">
                    Paid {money(c.paid_minor)} · Share {money(c.share_minor)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <Pagination page={data.page} pages={data.pages} total={data.contributions_total} pageSize={MEMBER_PAGE_SIZE} onChange={onPage} />
            </div>
          </>
        )}
      </section>

      <section>
        <H3>Confirmed payments ({data.settlements_total})</H3>
        {data.settlements.length === 0 ? (
          <p className="text-ink-soft">None yet.</p>
        ) : (
          <ul className="divide-y divide-brand-50">
            {data.settlements.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block font-semibold [overflow-wrap:anywhere]">
                    {s.payer.id === m.user.id ? `To ${s.receiver.full_name}` : `From ${s.payer.full_name}`}
                  </span>
                  <span className="block text-xs text-ink-soft">
                    {methodLabel(s.payment_method)} · {formatDateTime(s.confirmed_at)}
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">{money(s.amount_minor)}</span>
              </li>
            ))}
          </ul>
        )}
        {data.settlements_total > data.settlements.length && <p className="mt-1 text-xs text-ink-soft">The latest {data.settlements.length} are shown.</p>}
      </section>
    </div>
  );
}

export function MemberReportDialog({ tripId, userId, name, filters, rangeText, currency, onClose }) {
  const [page, setPage] = useState(1);
  const query = useMemo(() => ({ ...filters, userId, page, pageSize: MEMBER_PAGE_SIZE }), [filters, userId, page]);
  const { loading, error, reload, ...report } = useReport(tripId, 'member', query);
  const data = report.data?.member.user.id === userId ? report.data : null; // never someone else's
  return (
    <Dialog open onClose={onClose} title={`${name}’s report`} description={`Showing ${rangeText}`}>
      {data ? (
        <MemberBody data={data} currency={currency} tripId={tripId} onPage={setPage} loading={loading} />
      ) : loading ? (
        <div className="grid place-items-center py-10 text-brand-600" role="status">
          <Spinner className="size-7" label="Loading this person’s report" />
        </div>
      ) : (
        <Alert variant="error" title={error?.code === 'member_not_found' ? 'Not on this trip any more' : 'We couldn’t load this report'}>
          <p>{error?.message}</p>
          {error?.code !== 'member_not_found' && (
            <Button variant="secondary" size="sm" className="mt-3" onClick={reload}>
              Try again
            </Button>
          )}
        </Alert>
      )}
    </Dialog>
  );
}
