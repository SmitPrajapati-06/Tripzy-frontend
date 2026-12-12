import { Logo } from '../ui/Logo';
import { Shimmer, SkeletonGroup } from '../ui/Skeleton';

/* Skeletons that mirror the pages they stand in for, so nothing jumps when the data arrives. */

const CARD = 'rounded-3xl bg-white p-5 shadow-soft ring-1 ring-brand-100/70';
const times = (n, render) => Array.from({ length: n }, (_, i) => render(i));

// --- Building blocks -----------------------------------------------------------------------

export function CardSkeleton({ rows = 3 }) {
  return (
    <div className={`${CARD} sm:p-7`} aria-hidden="true">
      <div className="flex items-center gap-3">
        <Shimmer className="size-10 shrink-0 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Shimmer className="h-5 w-2/5 rounded-full" />
          <Shimmer className="h-3 w-3/5 rounded-full" />
        </div>
      </div>
      {rows > 0 && <div className="mt-5 space-y-3">{times(rows, (i) => <Shimmer key={i} className="h-12 rounded-2xl" />)}</div>}
    </div>
  );
}

/** A row of number tiles: dashboard, expenses, balances and reports. */
export function StatTilesSkeleton({ count = 4, className = 'grid grid-cols-2 gap-3 lg:grid-cols-4' }) {
  return (
    <div className={className} aria-hidden="true">
      {times(count, (i) => (
        <div key={i} className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70">
          <Shimmer className="size-9 rounded-xl" />
          <Shimmer className="mt-3 h-3 w-3/5 rounded-full" />
          <Shimmer className="mt-2 h-6 w-4/5 rounded-full" />
          <Shimmer className="mt-2 h-3 w-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function PersonRowsSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-brand-100">
          <Shimmer className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-4 w-1/3 rounded-full" />
            <Shimmer className="h-3 w-1/4 rounded-full" />
          </div>
          <Shimmer className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ExpenseRowsSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-soft ring-1 ring-brand-100/70">
          <Shimmer className="size-12 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Shimmer className="h-4 w-2/3 rounded-full" />
            <Shimmer className="h-3 w-1/2 rounded-full" />
            <Shimmer className="h-3 w-1/4 rounded-full" />
          </div>
          <Shimmer className="h-5 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-brand-100/70" aria-hidden="true">
      <Shimmer className="aspect-[16/9]" />
      <div className="space-y-3 p-5">
        <Shimmer className="h-5 w-2/3 rounded-full" />
        <Shimmer className="h-4 w-1/2 rounded-full" />
        <Shimmer className="h-4 w-3/5 rounded-full" />
        <div className="flex justify-between border-t border-brand-50 pt-3">
          <Shimmer className="h-4 w-1/3 rounded-full" />
          <Shimmer className="size-8 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function TripCardsSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
      {times(count, (i) => (
        <TripCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function MemberBalanceCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {times(3, (i) => (
        <div key={i} className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:p-5">
          <div className="flex items-center gap-3">
            <Shimmer className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Shimmer className="h-4 w-1/2 rounded-full" />
              <Shimmer className="h-4 w-16 rounded-full" />
            </div>
          </div>
          <Shimmer className="mt-4 h-8 w-1/2 rounded-full" />
          <Shimmer className="mt-2 h-3 w-1/3 rounded-full" />
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-brand-100 pt-3">
            {times(3, (j) => (
              <Shimmer key={j} className="h-8 rounded-xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const BARS = ['h-2/5', 'h-3/4', 'h-1/2', 'h-[90%]', 'h-1/3', 'h-2/3'];

/** Bars standing in for a chart. */
export function ChartSkeleton() {
  return (
    <div className={`${CARD} sm:p-7`} aria-hidden="true">
      <Shimmer className="h-5 w-2/5 rounded-full" />
      <div className="mt-6 flex h-48 items-end gap-3 border-b border-brand-100">
        {BARS.map((height) => (
          <Shimmer key={height} className={`flex-1 rounded-t-xl ${height}`} />
        ))}
      </div>
      <div className="mt-3 flex gap-3">
        {BARS.map((bar) => (
          <Shimmer key={bar} className="h-3 flex-1 rounded-full" />
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 4 }) {
  return (
    <div className={CARD} aria-hidden="true">
      <Shimmer className="mb-5 h-5 w-1/3 rounded-full" />
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-4 border-t border-brand-50 py-3">
          <Shimmer className="h-4 flex-[2] rounded-full" />
          <Shimmer className="h-4 flex-1 rounded-full" />
          <Shimmer className="h-4 flex-1 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function TitleSkeleton() {
  return (
    <div className="mb-6 space-y-2" aria-hidden="true">
      <Shimmer className="h-8 w-48 max-w-full rounded-full" />
      <Shimmer className="h-4 w-72 max-w-full rounded-full" />
    </div>
  );
}

// --- What each page looks like ---------------------------------------------------------------

function DashboardBody() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-5 rounded-[2rem] bg-brand-100/60 p-6 sm:flex-row sm:items-center sm:p-10">
        <Shimmer className="size-20 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-3">
          <Shimmer className="h-4 w-40 rounded-full" />
          <Shimmer className="h-9 w-4/5 max-w-sm rounded-full" />
          <Shimmer className="h-4 w-3/5 max-w-xs rounded-full" />
        </div>
      </div>
      <StatTilesSkeleton count={6} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" />
      <div className="space-y-4">
        <Shimmer className="h-7 w-44 rounded-full" />
        <Shimmer className="h-16 rounded-3xl" />
      </div>
      <div>
        <Shimmer className="mb-4 h-7 w-28 rounded-full" />
        <TripCardsSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={3} />
      </div>
    </div>
  );
}

function TripsBody() {
  return (
    <>
      <TitleSkeleton />
      <Shimmer className="mb-4 h-11 max-w-md rounded-full" />
      <Shimmer className="mb-6 h-12 rounded-2xl" />
      <TripCardsSkeleton count={6} />
    </>
  );
}

function OverviewBody() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={1} />
      </div>
      <div className="space-y-6">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={2} />
      </div>
    </div>
  );
}

function ExpensesBody() {
  return (
    <div className="space-y-5">
      <TitleSkeleton />
      <StatTilesSkeleton />
      <Shimmer className="h-12 rounded-2xl" />
      <ExpenseRowsSkeleton />
    </div>
  );
}

function ExpenseBody() {
  return (
    <div className="space-y-5">
      <Shimmer className="h-4 w-36 rounded-full" />
      <div className={CARD}>
        <div className="flex items-start gap-4">
          <Shimmer className="size-14 shrink-0 rounded-3xl" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-6 w-1/2 rounded-full" />
            <Shimmer className="h-4 w-1/3 rounded-full" />
          </div>
        </div>
        <Shimmer className="mt-5 h-10 w-40 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={2} />
      </div>
    </div>
  );
}

function SettlementsBody() {
  return (
    <div className="space-y-8">
      <TitleSkeleton />
      <StatTilesSkeleton />
      <MemberBalanceCardsSkeleton />
    </div>
  );
}

function ReportBody() {
  return (
    <div className="space-y-5">
      <StatTilesSkeleton />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
      <TableSkeleton />
    </div>
  );
}

function ReportsPage() {
  return (
    <>
      <TitleSkeleton />
      <ReportBody />
    </>
  );
}

function ProfileBody() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-brand-100/70">
        <Shimmer className="h-28 sm:h-36" />
        <div className="flex flex-col items-center gap-4 px-5 pb-6 sm:flex-row sm:px-8">
          <Shimmer className="-mt-14 size-28 shrink-0 rounded-full ring-4 ring-white sm:size-32" />
          <div className="w-full flex-1 space-y-2">
            <Shimmer className="mx-auto h-7 w-48 max-w-full rounded-full sm:mx-0" />
            <Shimmer className="mx-auto h-4 w-56 max-w-full rounded-full sm:mx-0" />
          </div>
        </div>
      </div>
      <CardSkeleton rows={4} />
    </div>
  );
}

function FormBody() {
  return (
    <div className="mx-auto max-w-3xl">
      <TitleSkeleton />
      <div className={`${CARD} space-y-5 sm:p-7`} aria-hidden="true">
        {times(4, (i) => (
          <div key={i} className="space-y-2">
            <Shimmer className="h-4 w-28 rounded-full" />
            <Shimmer className="h-12 rounded-2xl" />
          </div>
        ))}
        <div className="flex justify-end">
          <Shimmer className="h-11 w-32 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function RowsBody() {
  return (
    <>
      <TitleSkeleton />
      <PersonRowsSkeleton rows={5} />
    </>
  );
}

function SettingsBody() {
  return (
    <div className="space-y-6">
      <CardSkeleton rows={2} />
      <CardSkeleton rows={3} />
    </div>
  );
}

// --- Choosing one by address -------------------------------------------------------------------

const TRIP_TABS = [
  [/\/expenses\/(new|[^/]+\/edit)$/, FormBody],
  [/\/expenses\/[^/]+$/, ExpenseBody],
  [/\/expenses$/, ExpensesBody],
  [/\/settlements$/, SettlementsBody],
  [/\/reports$/, ReportsPage],
  [/\/(members|activity)$/, RowsBody],
  [/\/edit$/, FormBody],
  [/\/settings$/, SettingsBody],
];
const PAGES = [
  [/^\/dashboard/, DashboardBody],
  [/^\/trips(\/archived)?$/, TripsBody],
  [/^\/(trips\/new|profile\/(edit|password))$/, FormBody],
  [/^\/profile\/notifications$/, SettingsBody],
  [/^\/profile$/, ProfileBody],
];
const choose = (options, pathname, otherwise) => options.find(([pattern]) => pattern.test(pathname))?.[1] ?? otherwise;
const trim = (pathname) => pathname.replace(/(.)\/+$/, '$1');

/** The part under a trip's tabs. */
export function TripTabSkeleton({ pathname, label = 'Loading page' }) {
  const Body = choose(TRIP_TABS, trim(pathname), OverviewBody);
  return (
    <SkeletonGroup label={label}>
      <Body />
    </SkeletonGroup>
  );
}

export function TripDetailsSkeleton({ pathname }) {
  const Body = choose(TRIP_TABS, trim(pathname), OverviewBody);
  return (
    <SkeletonGroup label="Loading trip">
      <Shimmer className="mb-4 h-4 w-32 rounded-full" />
      <div className="mb-6 flex min-h-56 flex-col justify-end gap-3 rounded-[2rem] bg-brand-100/60 p-5 sm:min-h-72 sm:p-8" aria-hidden="true">
        <Shimmer className="h-6 w-24 rounded-full" />
        <Shimmer className="h-9 w-3/5 rounded-full" />
        <div className="flex items-center gap-2">
          <Shimmer className="size-8 rounded-full" />
          <Shimmer className="size-8 rounded-full" />
          <Shimmer className="h-4 w-2/5 rounded-full" />
        </div>
      </div>
      <div className="mb-6 flex gap-6 overflow-hidden border-b border-brand-100 pb-3" aria-hidden="true">
        {times(5, (i) => (
          <Shimmer key={i} className="h-6 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <Body />
    </SkeletonGroup>
  );
}

/** The skeleton of whichever page is being opened. */
export function PageSkeleton({ pathname }) {
  if (/^\/trips\/(?!new|archived)[^/]+/.test(pathname)) return <TripDetailsSkeleton pathname={pathname} />;
  const Body = choose(PAGES, trim(pathname), RowsBody);
  return (
    <SkeletonGroup label="Loading page">
      <Body />
    </SkeletonGroup>
  );
}

export function ReportSkeleton() {
  return (
    <SkeletonGroup label="Loading report">
      <ReportBody />
    </SkeletonGroup>
  );
}

/** The signed-in area while the session is being checked. Shapes only: nothing of anyone's account. */
export function AppShellSkeleton({ pathname, label }) {
  return (
    <div className="min-h-dvh bg-surface">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true">
        <div className="border-b border-brand-100/70 bg-white">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Logo />
            <div className="flex items-center gap-3">
              <Shimmer className="size-8 rounded-full" />
              <Shimmer className="size-8 rounded-full" />
            </div>
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-10">
          <PageSkeleton pathname={pathname} />
        </div>
      </div>
    </div>
  );
}
