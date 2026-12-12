import { useSelector } from 'react-redux';
import { Compass } from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';
import { Logo } from '../components/ui/Logo';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { selectIsAuthenticated } from '../features/auth/authSlice';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  const authenticated = useSelector(selectIsAuthenticated);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10 text-center">
      <Logo className="mb-10" />
      <span className="mb-6 grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-pop-pink text-white shadow-glow animate-pop">
        <Compass className="size-10" aria-hidden="true" />
      </span>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Off the map</h1>
      <p className="mt-2 max-w-sm text-ink-soft">We couldn't find that page. Let's get you back on route.</p>
      <ButtonLink to={authenticated ? '/dashboard' : '/login'} size="lg" className="mt-8">
        {authenticated ? 'Back to dashboard' : 'Go to sign in'}
      </ButtonLink>
    </main>
  );
}
