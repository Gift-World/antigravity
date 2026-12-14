// src/components/auth/AccountButton.tsx
// Sign in / sign out control used in place of the demo role switcher when a
// real database is connected. Roles come from the server, never from a menu.
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, LogOut } from 'lucide-react';
import { useAppStore } from '@/lib/store';

export const AccountButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isAuthenticated, signOut } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const base = `inline-flex items-center gap-1.5 rounded-lg border border-ag-border px-2.5 py-1 text-xs text-white hover:border-ag-blue transition-colors ${className}`;

  if (!isAuthenticated) {
    return (
      <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} className={base}>
        <LogIn className="w-3.5 h-3.5" /> Sign in
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={base}
      onClick={async () => {
        await signOut();
        navigate('/');
      }}
    >
      <LogOut className="w-3.5 h-3.5" /> Sign out
    </button>
  );
};
