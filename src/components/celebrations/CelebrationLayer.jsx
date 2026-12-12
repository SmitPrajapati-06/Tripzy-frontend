import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { PartyPopper } from 'lucide-react';
import { celebrationOver, selectCelebration } from '../../features/celebrations/celebrationSlice';

const WITH_MESSAGE_MS = 3800;
const CONFETTI_ONLY_MS = 2000;

// Without matchMedia there's no way to ask: hold still.
const motionAllowed = () => globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false;

/** Shows the current celebration over the page. Clicks and taps go straight through it. */
export function CelebrationLayer() {
  const dispatch = useDispatch();
  const { id, size, message } = useSelector(selectCelebration) ?? {};
  const canvas = useRef(null);

  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    let stop = () => {};
    if (motionAllowed()) {
      // Downloaded only when there's something to celebrate. Should that fail, the message still shows.
      import('./confetti')
        .then(({ fireConfetti }) => {
          if (live && canvas.current) stop = fireConfetti(canvas.current, size);
        })
        .catch(() => {});
    }
    const timer = setTimeout(() => dispatch(celebrationOver(id)), message ? WITH_MESSAGE_MS : CONFETTI_ONLY_MS);
    return () => {
      live = false;
      stop();
      clearTimeout(timer);
    };
  }, [dispatch, id, size, message]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[95] overflow-hidden" data-testid="celebrations" data-size={size}>
      {id && <canvas key={id} ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />}
      <div aria-live="polite" className="absolute inset-x-4 bottom-28 flex justify-center md:bottom-12">
        {message && (
          <p key={id} className="tz-cheer flex max-w-md items-center gap-3 rounded-3xl bg-white px-5 py-3.5 text-sm font-bold text-ink shadow-xl ring-1 ring-brand-200 sm:text-base">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-pop-coral text-white">
              <PartyPopper className="size-5" aria-hidden="true" />
            </span>
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
