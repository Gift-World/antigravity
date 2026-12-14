// src/components/auth/RoleRouteGuard.tsx
import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { isSupabaseConfigured } from '@/lib/supabase';
import { UserRole } from '@/types/database';

interface RoleRouteGuardProps {
  allowedRoles?: UserRole[];
  redirectMap?: Partial<Record<UserRole, string>>;
}

export const RoleRouteGuard: React.FC<RoleRouteGuardProps> = ({
  allowedRoles,
  redirectMap = {
    super_admin: '/dashboard',
    org_admin: '/dashboard',
    event_manager: '/dashboard',
    security: '/field',
    medical: '/field',
    attendee: '/app',
  },
}) => {
  const { currentUser, isAuthenticated } = useAppStore();
  const location = useLocation();

  // With a real database, staff areas require a real signed-in profile. The
  // role comes from the server profile; row level security is the actual
  // enforcement, this guard only keeps people out of screens they can't use.
  if (isSupabaseConfigured && !isAuthenticated) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }

  const role = currentUser?.role || (isSupabaseConfigured ? 'attendee' : 'super_admin');

  if (allowedRoles && !allowedRoles.includes(role)) {
    const target = redirectMap[role] || '/dashboard';
    if (location.pathname !== target) {
      return <Navigate to={target} replace />;
    }
  }

  return <Outlet />;
};
