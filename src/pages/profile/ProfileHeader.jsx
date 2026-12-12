import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';

export function PageHeader({ title, description, backTo }) {
  return (
    <header className="mb-6 sm:mb-8">
      {backTo && (
        <Link to={backTo} className="-mt-3 mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-brand-700">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to profile
        </Link>
      )}
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
      {description && <p className="mt-1 text-ink-soft">{description}</p>}
    </header>
  );
}
