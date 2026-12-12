import { Logo } from './ui/Logo';

/** A whole-screen notice with a way forward: crash, no connection. */
export function FullPageMessage({ icon: Icon, title, children, actions }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10 text-center">
      <Logo className="mb-10" />
      <span className="mb-6 grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-pop-pink text-white shadow-glow animate-pop">
        <Icon className="size-10" aria-hidden="true" />
      </span>
      <div role="alert">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-soft">{children}</p>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>
    </main>
  );
}
