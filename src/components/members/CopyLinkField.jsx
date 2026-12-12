import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '../ui/Button';
import { copyText } from '../../utils/clipboard';

/** Read-only link with a Copy button. If copying is blocked, the text is
 * selected so the user can copy it manually. */
export function CopyLinkField({ url, label = 'Invitation link' }) {
  const id = useId();
  const inputRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | copied | failed
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const ok = await copyText(url);
    setState(ok ? 'copied' : 'failed');
    if (!ok) inputRef.current?.select();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2500);
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          id={id}
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          className="h-11 min-w-0 flex-1 rounded-2xl border border-brand-100 bg-surface px-4 font-mono text-xs text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
        />
        <Button variant={state === 'copied' ? 'secondary' : 'primary'} icon={state === 'copied' ? Check : Copy} onClick={copy} className="shrink-0">
          {state === 'copied' ? 'Copied!' : 'Copy link'}
        </Button>
      </div>
      <p className="mt-1.5 min-h-4 text-xs" role="status" aria-live="polite">
        {state === 'copied' && <span className="font-semibold text-emerald-700">Link copied to your clipboard.</span>}
        {state === 'failed' && <span className="font-semibold text-amber-700">Couldn't copy automatically. The link is selected: press Ctrl+C (⌘C) to copy it.</span>}
      </p>
    </div>
  );
}
