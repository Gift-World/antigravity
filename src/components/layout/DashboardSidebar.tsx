// src/components/layout/DashboardSidebar.tsx
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { LayoutDashboard, Calendar, Building2, Users, Settings, Activity, ArrowUpRight, X, Ticket, ShieldAlert, BarChart3, ScanLine, Smartphone, Wallet } from 'lucide-react';

export const DashboardSidebar: React.FC<{ isOpen?: boolean; onClose?: () => void }> = ({ isOpen = false, onClose }) => {
  const { activeEventId, events, currentUser } = useAppStore();
  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];

  const isEventManager = currentUser.role === 'event_manager';

  // Organised by the organiser's timeline, not by database table.
  const live = activeEvent?.status === 'live' ? activeEvent : events.find((e) => e.status === 'live');
  const groups: { title: string; links: { to: string; label: string; icon: React.ReactNode; end?: boolean }[] }[] = [
    { title: '', links: [{ to: '/dashboard', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, end: true }] },
    {
      title: 'Before',
      links: [
        { to: '/dashboard/events', label: 'Events', icon: <Calendar className="w-4 h-4" /> },
        { to: '/dashboard/tickets', label: 'Tickets', icon: <Ticket className="w-4 h-4" /> },
        ...(!isEventManager
          ? [
              { to: '/dashboard/venues', label: 'Venues', icon: <Building2 className="w-4 h-4" /> },
              { to: '/dashboard/team', label: 'Team', icon: <Users className="w-4 h-4" /> },
            ]
          : []),
      ],
    },
    {
      title: 'During',
      links: [
        { to: `/dashboard/events/${(live || activeEvent)?.id || 'live'}/live`, label: 'Control room', icon: <Activity className="w-4 h-4" /> },
        { to: '/scanner', label: 'Gate scanner', icon: <ScanLine className="w-4 h-4" /> },
        { to: '/field', label: 'Steward app', icon: <Smartphone className="w-4 h-4" /> },
      ],
    },
    {
      title: 'After',
      links: [
        { to: '/dashboard/money', label: 'Money', icon: <Wallet className="w-4 h-4" /> },
        { to: '/dashboard/incidents', label: 'Incidents', icon: <ShieldAlert className="w-4 h-4" /> },
        { to: '/dashboard/analytics', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    { title: '', links: [{ to: '/dashboard/settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> }] },
  ];

  return (
    <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between border-r border-ag-border bg-ag-surface font-sans transition-transform duration-200 md:static md:z-auto md:w-60 md:translate-x-0 md:shadow-none ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      {/* Top Navigation Links */}
      <div className="p-3 space-y-4">
        <div className="flex items-center justify-between px-1 md:hidden"><p className="text-xs font-semibold text-ag-text-muted">Menu</p><button onClick={onClose} className="rounded-lg p-2 text-ag-text-secondary hover:bg-ag-surface-hover hover:text-white" aria-label="Close navigation"><X className="h-4 w-4" /></button></div>
        {live && (
          <NavLink
            to={`/dashboard/events/${live.id}/live`}
            onClick={onClose}
            className="flex items-center justify-between p-3 rounded-xl border border-ag-border bg-ag-black hover:border-ag-blue/60 transition-colors group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-ag-text-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-semibold text-[13px] text-white">Live now</div>
                <div className="text-xs text-ag-text-secondary truncate max-w-[140px]">{live.title}</div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-ag-text-secondary group-hover:text-white" />
          </NavLink>
        )}

        {/* Links Menu */}
        <nav className="space-y-4" aria-label="Dashboard">
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-1">
              {g.title && <div className="px-3 text-xs font-semibold text-ag-text-muted">{g.title}</div>}
              {g.links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 h-10 rounded-lg text-sm font-medium transition-colors ${
                      isActive ? 'bg-ag-surface-hover text-white font-semibold' : 'text-ag-text-secondary hover:text-white hover:bg-ag-surface-hover/60'
                    }`
                  }
                >
                  {link.icon}
                  <span>{link.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer System Status */}
      <div className="p-3 border-t border-ag-border text-xs text-ag-text-muted">Antigravity · Nairobi</div>
    </aside>
  );
};
