export function EmptyState({ icon: Icon, title, description, children, heading: Heading = 'h3' }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-brand-200 bg-brand-50/40 px-6 py-10 text-center">
      {Icon && (
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-white text-brand-500 shadow-soft">
          <Icon className="size-7" aria-hidden="true" />
        </span>
      )}
      <Heading className="text-base font-bold text-ink">{title}</Heading>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-soft">{description}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
