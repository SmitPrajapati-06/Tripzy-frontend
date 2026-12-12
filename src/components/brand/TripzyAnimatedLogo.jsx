import { useEffect, useId, useMemo, useRef } from 'react';
import { logoMarkup } from '../../services/splash';

/** The Tripzy logo with its parts gently moving. Holds still off screen and in background tabs. */
export function TripzyAnimatedLogo({ className = 'size-32', alt = '' }) {
  const ref = useRef(null);
  const id = useId().replace(/\W/g, '');
  const markup = logoMarkup();
  // Our own file. Its gradients get their own names, so copies on one page don't share them.
  const html = useMemo(() => markup && { __html: markup.replace(/(id="|url\(#|href="#)tz-/g, `$1${id}-`) }, [markup, id]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let visible = true;
    const update = () => el.classList.toggle('tzl-paused', !visible || document.hidden);
    const observer = globalThis.IntersectionObserver
      ? new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          update();
        })
      : null;
    observer?.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  if (!html) return <img src="/brand/tripzy-logo.webp" alt={alt} className={`rounded-full ${className}`} draggable="false" />;
  return (
    <div
      ref={ref}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`tzl-idle ${className}`}
      dangerouslySetInnerHTML={html}
    />
  );
}
