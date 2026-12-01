import { Navigate, useLocation } from 'react-router-dom';
import { resolveGuard } from './guard.js';
import { useCan } from './use-can.js';
import { useSession } from './use-session.js';
import AccessDenied from '../ui/access-denied.jsx';
import Loading from '../ui/feedback/loading.jsx';

/**
 * Renders protected pages only for an authenticated session. Anonymous visitors (never
 * logged in, logged out or expired) go to the login page and return here afterwards.
 * The back end still authorizes every request; this guard only avoids showing
 * protected screens and cached data (AA04 - back button after logout).
 */
export default function RequireAuth({
  children,
  requiresAuth = true,
  permission,
}) {
  const { status } = useSession();
  const allowed = useCan(permission);
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;

  const decision = resolveGuard(status, { requiresAuth, allowed });

  switch (decision) {
    case 'allow':
      return children;
    case 'denied':
      return <AccessDenied />;
    case 'login':
      return <Navigate to="/login" replace state={{ from }} />;
    default:
      return <Loading variant="page" />;
  }
}
