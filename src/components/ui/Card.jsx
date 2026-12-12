export function Card({ as: Tag = 'section', className = '', children, ...props }) {
  return (
    <Tag className={`rounded-3xl bg-white p-5 shadow-soft ring-1 ring-brand-100/70 sm:p-7 ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, icon: Icon, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-soft">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
