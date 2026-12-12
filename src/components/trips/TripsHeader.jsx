import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

export function TripsHeader({ title, description, actions }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function BackLink({ to, children }) {
  return (
    <Link to={to} className="-mt-3 mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-brand-700">
      <ArrowLeft className="size-4" aria-hidden="true" /> {children}
    </Link>
  );
}
