/** The one shimmering block all skeletons are built from. */
export function Shimmer({ className = '' }) {
  return <div className={`tz-shimmer ${className}`} aria-hidden="true" />;
}

/**
 * A skeleton's frame. Screen readers hear `label` once; the blocks appear only
 * after a blink, so an answer that comes right away never flashes them.
 */
export function SkeletonGroup({ label, className = '', children }) {
  return (
    <div role="status" aria-label={label} className={`tz-delayed ${className}`}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
