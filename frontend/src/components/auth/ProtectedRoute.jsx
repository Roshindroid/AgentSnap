import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * Guards protected routes: shows a brief loading state while the
 * session is restored, redirects unauthenticated users to reconnect,
 * and renders the protected outlet when authenticated.
 */
export default function ProtectedRoute() {
  const { ready, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-900">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-400" aria-label="Loading session" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/reconnect" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

/** Sends already-authenticated users away from public auth pages. */
export function PublicOnlyRoute({ children }) {
  const { ready, isAuthenticated } = useAuth();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-900">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-400" aria-label="Loading session" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}
