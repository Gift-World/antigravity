// src/App.tsx
import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { CleanLandingPage } from '@/routes/CleanLandingPage';
import { PrivacyPage, TermsPage, NotFoundPage } from '@/routes/LegalPage';
import { Login } from '@/routes/auth/Login';
import { Register } from '@/routes/auth/Register';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardHome } from '@/routes/dashboard/DashboardHome';
import { EventList } from '@/routes/dashboard/events/EventList';
import { CreateEvent } from '@/routes/dashboard/events/CreateEvent';
import { EventHQ } from '@/routes/dashboard/events/EventHQ';
import { LiveCommandCenter } from '@/components/live/LiveCommandCenter';
import { VenueManagement } from '@/routes/dashboard/venues/VenueManagement';
import { TicketManagement } from '@/routes/dashboard/tickets/TicketManagement';
import { IncidentsPage } from '@/routes/dashboard/incidents/IncidentsPage';
import { AnalyticsReports } from '@/routes/dashboard/analytics/AnalyticsReports';
import { TeamManagement } from '@/routes/dashboard/team/TeamManagement';
import { MoneyPage } from '@/routes/dashboard/money/MoneyPage';
import { SettingsPage } from '@/routes/dashboard/settings/SettingsPage';
import { ScannerApp } from '@/routes/scanner/ScannerApp';
import { AttendeeLayout } from '@/routes/app/AttendeeLayout';
import { AttendeeEvents } from '@/routes/app/AttendeeEvents';
import { AttendeeTicket } from '@/routes/app/AttendeeTicket';
import { AttendeeGuardian } from '@/routes/app/AttendeeGuardian';
import { AttendeeWallet } from '@/routes/app/AttendeeWallet';
import { AttendeeSafety } from '@/routes/app/AttendeeSafety';
import { FieldResponderApp } from '@/routes/field/FieldResponderApp';
import { RoleRouteGuard } from '@/components/auth/RoleRouteGuard';
import { Loader2, Info } from 'lucide-react';

export const App: React.FC = () => {
  const { initData, isLoadingInitialData, isSupabaseConnected } = useAppStore();
  const location = useLocation();
  // Marketing and auth pages never wait on the database.
  const isPublicPage = ['/', '/login', '/register', '/privacy', '/terms'].includes(location.pathname);

  useEffect(() => {
    initData();
  }, [initData]);

  if (isLoadingInitialData && !isPublicPage) {
    return (
      <div className="h-screen w-screen bg-ag-black flex flex-col items-center justify-center text-white space-y-4 font-sans">
        <div className="w-12 h-12 rounded-2xl bg-ag-surface border border-ag-border flex items-center justify-center shadow-2xl">
          <Loader2 className="w-6 h-6 text-ag-blue animate-spin" />
        </div>
        <div className="space-y-1 text-center">
          <div className="font-display font-bold text-lg text-white">
            Antigravity
          </div>
          <div className="text-xs text-ag-text-secondary">
            Loading your event…
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Offline Demo Mode Notification Banner if Supabase is offline */}
      {!isSupabaseConnected && !isPublicPage && !isLoadingInitialData && (
        <div className="bg-ag-yellow-dim/80 border-b border-ag-yellow/30 text-ag-yellow text-[11px] font-mono py-1 px-4 text-center z-50 flex items-center justify-center gap-2">
          <Info className="w-3.5 h-3.5" />
          <span>Running in demo mode — no database connected</span>
        </div>
      )}

      <Routes>
        {/* Public Landing Page */}
        <Route path="/" element={<CleanLandingPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        {/* Authentication */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Gate Scanner Mobile Tool (staff only) */}
        <Route
          element={
            <RoleRouteGuard
              allowedRoles={['security', 'medical', 'super_admin', 'org_admin', 'event_manager']}
            />
          }
        >
          <Route path="/scanner" element={<ScannerApp />} />
        </Route>

        {/* Field Responder Mobile App (Security & Medical Patrols) */}
        <Route
          element={
            <RoleRouteGuard
              allowedRoles={['security', 'medical', 'super_admin', 'org_admin', 'event_manager']}
            />
          }
        >
          <Route path="/field" element={<FieldResponderApp />} />
        </Route>

        {/* Organizer & Manager Dashboard Routes */}
        <Route
          element={
            <RoleRouteGuard
              allowedRoles={['super_admin', 'org_admin', 'event_manager']}
            />
          }
        >
          {/* Live Event Cockpit (Hero Fullscreen) */}
          <Route path="/dashboard/events/:id/live" element={<LiveCommandCenter />} />

          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<DashboardHome />} />
            <Route path="events" element={<EventList />} />
            <Route path="events/create" element={<CreateEvent />} />
            <Route path="events/:id/overview" element={<EventHQ />} />
            <Route path="venues" element={<VenueManagement />} />
            <Route path="tickets" element={<TicketManagement />} />
            <Route path="incidents" element={<IncidentsPage />} />
            <Route path="analytics" element={<AnalyticsReports />} />
            <Route path="team" element={<TeamManagement />} />
            <Route path="money" element={<MoneyPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>

        {/* Attendee Mobile PWA */}
        <Route path="/app" element={<AttendeeLayout />}>
          <Route index element={<AttendeeEvents />} />
          <Route path="tickets" element={<AttendeeTicket />} />
          <Route path="guardian" element={<AttendeeGuardian />} />
          <Route path="wallet" element={<AttendeeWallet />} />
          <Route path="safety" element={<AttendeeSafety />} />
        </Route>

        {/* Branded 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
};
