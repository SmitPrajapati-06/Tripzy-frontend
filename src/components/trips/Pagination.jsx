import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../ui/Button';

export function Pagination({ page, pages, total, pageSize, onChange }) {
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-sm text-ink-soft">
        Showing <strong className="text-ink">{from}</strong>–<strong className="text-ink">{to}</strong> of{' '}
        <strong className="text-ink">{total}</strong>
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <span className="px-2 text-sm font-semibold tabular-nums" aria-current="page">
          {page} / {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next <ChevronRight className="-mr-1 inline size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
