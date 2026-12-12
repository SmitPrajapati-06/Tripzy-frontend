import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMinor, formatPercent } from '../../utils/money';
import { BAR_COLOR, PAID_COLOR, SHARE_COLOR, compactMinor, pointLabel } from '../../utils/reports';

/*
 * Every chart here has the same numbers next to it as text or a table, so
 * nothing depends on seeing colours or hovering.
 */

const TICK = { fontSize: 12, fill: '#5b5470' };
const GRID = '#ede9fe';
const CURSOR = { fill: '#f5f3ff' };

function Plot({ label, height, children }) {
  return (
    <div role="group" aria-label={label} style={{ height }} className="min-w-0">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height }}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

function Swatch({ color }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} aria-hidden="true" />;
}

export function Legend({ items, className = '' }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-ink-soft ${className}`} aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <Swatch color={i.color} /> {i.label}
        </li>
      ))}
    </ul>
  );
}

function Tip({ active, payload, render }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className="max-w-60 rounded-2xl bg-white px-3 py-2 text-xs text-ink shadow-xl ring-1 ring-brand-100 [overflow-wrap:anywhere]">{render(row)}</div>;
}

function TipLine({ color, label, value }) {
  return (
    <p className="mt-0.5 flex items-center gap-1.5">
      {color && <Swatch color={color} />}
      <span className="text-ink-soft">{label}</span>
      <strong className="ml-auto pl-3 tabular-nums">{value}</strong>
    </p>
  );
}

export function CategoryDonut({ slices, total, currency }) {
  return (
    <div className="relative mx-auto w-full max-w-64">
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-xs text-ink-soft">Total</p>
          <p className="text-base font-extrabold tabular-nums text-ink">{formatMinor(total, currency, { hideZeroFraction: true })}</p>
        </div>
      </div>
      <Plot label="Spending by category, donut chart" height={232}>
        <PieChart>
          <Pie isAnimationActive={false} data={slices} dataKey="total_minor" nameKey="name" innerRadius="64%" outerRadius="96%" stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270} />
          <Tooltip
            wrapperStyle={{ zIndex: 10 }}
            content={
              <Tip
                render={(s) => (
                  <>
                    <p className="font-bold">{s.name}</p>
                    <TipLine color={s.fill} label={formatPercent(s.percent_bp)} value={formatMinor(s.total_minor, currency)} />
                  </>
                )}
              />
            }
          />
        </PieChart>
      </Plot>
    </div>
  );
}

const CHART_MEMBERS = 10;
const shortName = (name) => (name.length > 13 ? `${name.slice(0, 12)}…` : name);

export function MemberChart({ members, currency }) {
  const rows = members
    .filter((m) => m.paid_minor || m.share_minor)
    .sort((a, b) => Math.max(b.paid_minor, b.share_minor) - Math.max(a.paid_minor, a.share_minor))
    .slice(0, CHART_MEMBERS)
    .map((m) => ({ id: m.user.id, name: m.user.full_name, paid: m.paid_minor, share: m.share_minor }));
  const names = Object.fromEntries(rows.map((r) => [r.id, shortName(r.name)]));
  return (
    <>
      <Legend items={[{ label: 'Paid', color: PAID_COLOR }, { label: 'Share of expenses', color: SHARE_COLOR }]} className="mb-2" />
      <Plot label="Paid and share per member, bar chart" height={rows.length * 56 + 40}>
        <BarChart data={rows} layout="vertical" barGap={2} barCategoryGap={12} margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={TICK} tickLine={false} axisLine={false} tickFormatter={(v) => compactMinor(v, currency)} tickCount={4} />
          <YAxis type="category" dataKey="id" tick={TICK} tickLine={false} axisLine={false} width={92} tickFormatter={(id) => names[id]} />
          <Tooltip
            cursor={CURSOR}
            wrapperStyle={{ zIndex: 10 }}
            content={
              <Tip
                render={(r) => (
                  <>
                    <p className="font-bold">{r.name}</p>
                    <TipLine color={PAID_COLOR} label="Paid" value={formatMinor(r.paid, currency)} />
                    <TipLine color={SHARE_COLOR} label="Share" value={formatMinor(r.share, currency)} />
                  </>
                )}
              />
            }
          />
          <Bar isAnimationActive={false} dataKey="paid" name="Paid" fill={PAID_COLOR} maxBarSize={18} radius={[0, 4, 4, 0]} />
          <Bar isAnimationActive={false} dataKey="share" name="Share" fill={SHARE_COLOR} maxBarSize={18} radius={[0, 4, 4, 0]} />
        </BarChart>
      </Plot>
      {members.length > CHART_MEMBERS && (
        <p className="mt-1 text-xs text-ink-soft">The chart shows the {CHART_MEMBERS} largest; the table has all {members.length}.</p>
      )}
    </>
  );
}

const HIGH_COLOR = '#f47230';

export function TrendChart({ trend, currency }) {
  const { granularity } = trend;
  const rows = trend.points.map((p) => ({ ...p, fill: p.is_high ? HIGH_COLOR : BAR_COLOR }));
  return (
    <>
      {rows.some((r) => r.is_high) && (
        <Legend
          className="mb-2"
          items={[{ label: 'Spending', color: BAR_COLOR }, { label: 'Unusually high (at least twice the usual)', color: HIGH_COLOR }]}
        />
      )}
      <Plot label={`Spending per ${granularity}, bar chart`} height={256}>
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="start"
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: '#ddd6fe' }}
            minTickGap={16}
            tickFormatter={(start) => pointLabel({ start, end: start }, granularity)}
          />
          <YAxis tick={TICK} tickLine={false} axisLine={false} width={58} tickFormatter={(v) => compactMinor(v, currency)} tickCount={5} />
          <Tooltip
            cursor={CURSOR}
            wrapperStyle={{ zIndex: 10 }}
            content={
              <Tip
                render={(p) => (
                  <>
                    <p className="font-bold">{pointLabel(p, granularity, { long: true })}</p>
                    <TipLine color={p.fill} label="Spent" value={formatMinor(p.total_minor, currency)} />
                    <TipLine label="Expenses" value={p.expense_count} />
                    {p.average_expense_minor !== null && <TipLine label="Average" value={formatMinor(p.average_expense_minor, currency)} />}
                  </>
                )}
              />
            }
          />
          <Bar isAnimationActive={false} dataKey="total_minor" name="Spent" maxBarSize={24} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Plot>
    </>
  );
}
