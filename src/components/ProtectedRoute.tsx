import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS, type UserRole } from '../services/api';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center">
        <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
          Access Restricted
        </h1>
        <p className="mt-3 text-sm text-[#6E6156] leading-relaxed">
          Your current role ({ROLE_LABELS[user.role]}) does not have permission to open this workspace. Required role:{' '}
          {allowedRoles.map((r) => ROLE_LABELS[r]).join(', ')}.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to="/login"
            className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] transition-colors"
          >
            Switch Demo Account
          </Link>
          <Link
            to="/"
            className="px-4 py-2 rounded-lg border border-[#E6DECE] bg-[#FFFFFF] text-[#3A2B24] text-sm font-medium hover:bg-[#FAF8F3] transition-colors"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
