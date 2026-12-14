// src/routes/app/AttendeeLayout.tsx
import React from 'react';
import { AccountButton } from '@/components/auth/AccountButton';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Outlet, NavLink, Link, useNavigate } from 'react-router-dom';
import { AntigravityLogo } from '@/components/ui/AntigravityLogo';
import { useAppStore } from '@/lib/store';
import { Ticket, Shield, HeartPulse, Smartphone, CalendarDays } from 'lucide-react';
import { UserRole } from '@/types/database';

export const AttendeeLayout: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, setUserRole, alerts, events } = useAppStore();
  // The latest message for guests at a live event, shown on every tab.
  const liveIds = new Set(events.filter((e) => e.status === 'live').map((e) => e.id));
  const guestMessage = alerts.find(
    (a) => liveIds.has(a.event_id) && ['attendees_all', 'attendees_zone', 'all'].includes(a.target_audience) && Date.now() - new Date(a.created_at).getTime() < 30 * 60000
  );

  const handleRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const role = e.target.value as UserRole;
    setUserRole(role);
    if (role === 'super_admin' || role === 'org_admin' || role === 'event_manager') {
      navigate('/dashboard');
    } else if (role === 'security' || role === 'medical') {
      navigate('/field');
    } else if (role === 'attendee') {
      navigate('/app');
    }
  };

  return (
    <div className="min-h-screen bg-ag-black text-ag-text-primary flex justify-center selection:bg-ag-blue/30 font-sans">
      {/* Mobile Shell Wrapper (Max 480px Centered) */}
      <div className="w-full max-w-md min-h-screen bg-ag-surface flex flex-col border-x border-ag-border relative">
        {/* Top Header */}
        <header className="h-16 px-4 border-b border-ag-border bg-ag-surface/95 backdrop-blur-md flex items-center justify-between sticky top-0 z-30">
          <Link to="/" className="flex items-center gap-2">
            <AntigravityLogo size="sm" />
          </Link>

          <div className="flex items-center gap-2">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white leading-tight truncate max-w-[120px]">
                {currentUser.full_name || 'Guest'}
              </div>
            </div>

            {isSupabaseConfigured ? (
              <AccountButton />
            ) : (
            <select
              value={currentUser.role}
              onChange={handleRoleChange}
              aria-label="Switch Perspective"
              className="bg-ag-black border border-ag-border rounded-lg text-xs text-white px-2 py-1 focus:outline-none focus:border-ag-blue cursor-pointer"
            >
              <option value="super_admin">Admin</option>
              <option value="event_manager">Manager</option>
              <option value="security">Security</option>
              <option value="medical">Medical</option>
              <option value="attendee">Attendee</option>
            </select>
            )}
          </div>
        </header>

        {/* Content Outlet */}
        {guestMessage && (
          <div className="mx-4 mt-4 rounded-xl border border-ag-yellow/40 bg-[#241C0E] px-4 py-3" role="status" aria-live="polite">
            <div className="text-xs font-semibold text-[#E9CE9A]">From the event team · {new Date(guestMessage.created_at).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false })}</div>
            <div className="text-[15px] font-semibold text-white mt-0.5">{guestMessage.message}</div>
          </div>
        )}
        <main className="flex-1 pb-24 p-4 overflow-y-auto">
          <Outlet />
        </main>

        {/* Bottom tabs: Events, My ticket, Safety, Phone */}
        <nav className="fixed bottom-0 max-w-md w-full h-16 bg-ag-surface border-t border-ag-border flex items-center justify-around z-40 px-2 py-1" aria-label="App sections">
          <NavLink
            to="/app"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 px-3 rounded-lg transition-colors ${
                isActive ? 'text-ag-blue font-bold' : 'text-ag-text-secondary hover:text-white'
              }`
            }
          >
            <CalendarDays className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">Events</span>
          </NavLink>

          <NavLink
            to="/app/tickets"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 px-4 rounded-lg transition-colors ${
                isActive
                  ? 'text-ag-blue font-bold'
                  : 'text-ag-text-secondary hover:text-white'
              }`
            }
          >
            <Ticket className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">My ticket</span>
          </NavLink>

          <NavLink
            to="/app/safety"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 px-4 rounded-lg transition-colors ${
                isActive
                  ? 'text-ag-green font-bold'
                  : 'text-ag-text-secondary hover:text-white'
              }`
            }
          >
            <HeartPulse className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">Safety</span>
          </NavLink>

          <NavLink
            to="/app/guardian"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 px-4 rounded-lg transition-colors ${
                isActive
                  ? 'text-ag-yellow font-bold'
                  : 'text-ag-text-secondary hover:text-white'
              }`
            }
          >
            <Smartphone className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">Phone</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
};
