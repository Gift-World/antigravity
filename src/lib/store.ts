// src/lib/store.ts
// Global reactive Zustand store connected directly to Supabase with Realtime sync

import { create } from 'zustand';
import {
  Organization,
  User,
  Venue,
  VenueZone,
  Event,
  Ticket,
  ZoneDensityReading,
  Incident,
  Alert,
  GateScan,
  CashlessWallet,
  Transaction,
  GuardianDevice,
  WaitlistEntry,
  EventTask,
  EventSupplier,
  EventBudgetLine,
  EventPayment,
  EventMembership,
  AccessAuditLog,
  EventAccessInvite,
  UserRole,
  IncidentStatus,
  AlertSeverity,
  EventReadinessCheck,
  EventCommandDecision,
  EventIntegration,
} from '@/types/database';
import { soundManager } from '@/lib/audio';
import { createTicketQRPayload, getDeviceFingerprint } from '@/lib/qr';
import { triggerMpesaSTKPush } from '@/lib/mpesa';
import { supabaseService } from '@/lib/supabaseService';
import { buildDemoDataset } from '@/lib/demoData';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

interface AppState {
  // Loading & Connection state
  isLoadingInitialData: boolean;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
  isSupabaseConnected: boolean;
  initData: () => Promise<void>;

  // Core Data
  currentUser: User;
  currentOrg: Organization;
  users: User[];
  venues: Venue[];
  events: Event[];
  tickets: Ticket[];
  densityReadings: ZoneDensityReading[];
  incidents: Incident[];
  alerts: Alert[];
  gateScans: GateScan[];
  wallets: Record<string, CashlessWallet>;
  transactions: Transaction[];
  guardianDevice: GuardianDevice | null;
  waitlist: WaitlistEntry[];
  eventTasks: EventTask[];
  eventSuppliers: EventSupplier[];
  eventBudgetLines: EventBudgetLine[];
  eventPayments: EventPayment[];
  eventMemberships: EventMembership[];
  accessAuditLogs: AccessAuditLog[];
  eventAccessInvites: EventAccessInvite[];
  readinessChecks: EventReadinessCheck[];
  commandDecisions: EventCommandDecision[];
  eventIntegrations: EventIntegration[];

  // App UI State
  activeEventId: string;
  isSimulationActive: boolean;
  isAudioMuted: boolean;
  selectedZoneId: string | null;
  criticalFlashAlert: Alert | null;
  simulationTicks: number;
  scansPerMinuteByGate: Record<string, { in: number; out: number }>;

  // State Mutators
  setCurrentUser: (user: User) => void;
  setUserRole: (role: UserRole) => void;
  setActiveEventId: (eventId: string) => void;
  setSelectedZoneId: (zoneId: string | null) => void;
  toggleSimulation: () => void;
  setSimulationActive: (active: boolean) => void;
  toggleAudioMute: () => void;
  dismissCriticalFlash: () => void;

  // Gate Scan Actions
  processGateScan: (params: {
    ticketId: string;
    gateId: string;
    qrHash: string;
    staffId: string;
    direction: 'in' | 'out';
  }) => Promise<{ success: boolean; reason?: string; message: string; ticket?: Ticket }>;

  // Alert Actions
  triggerAlert: (alert: Omit<Alert, 'id' | 'created_at'>) => void;
  acknowledgeAlert: (alertId: string, userId?: string) => void;
  dismissAlert: (alertId: string) => void;

  // Incident Actions
  createIncident: (incident: Omit<Incident, 'id' | 'created_at'>) => Incident;
  updateIncidentStatus: (incidentId: string, status: IncidentStatus, assignedTo?: string) => void;

  // Venue & Event Actions
  createEvent: (eventData: Partial<Event>) => Event;
  updateEventStatus: (eventId: string, status: Event['status']) => void;
  addVenue: (venueData: Partial<Venue>) => Venue;
  addVenueZone: (venueId: string, zone: Partial<VenueZone>) => VenueZone;
  addUser: (userData: Omit<User, 'id' | 'created_at'>) => User;
  createEventTask: (task: Omit<EventTask, 'id' | 'created_at' | 'updated_at'>) => EventTask;
  updateEventTask: (taskId: string, updates: Partial<Pick<EventTask, 'title' | 'owner_name' | 'due_at' | 'status' | 'proof_url' | 'notes'>>) => void;
  createEventSupplier: (supplier: Omit<EventSupplier, 'id' | 'created_at' | 'updated_at'>) => EventSupplier;
  updateEventSupplier: (supplierId: string, updates: Partial<Pick<EventSupplier, 'status' | 'deposit_paid' | 'balance_due' | 'arrival_window'>>) => void;
  createBudgetLine: (line: Omit<EventBudgetLine, 'id' | 'created_at' | 'updated_at'>) => EventBudgetLine;
  updateBudgetLine: (lineId: string, updates: Partial<Pick<EventBudgetLine, 'planned_amount' | 'committed_amount' | 'paid_amount' | 'status'>>) => void;
  createEventPayment: (payment: Omit<EventPayment, 'id' | 'created_at' | 'updated_at'>) => EventPayment;
  updateEventPayment: (paymentId: string, updates: Partial<Pick<EventPayment, 'status' | 'paid_at'>>) => void;
  assignEventWorkspace: (membership: Omit<EventMembership, 'id' | 'created_at' | 'updated_at'>) => EventMembership;
  recordAccessAudit: (log: Omit<AccessAuditLog, 'id' | 'created_at'>) => AccessAuditLog;
  createEventAccessInvite: (invite: Omit<EventAccessInvite, 'id' | 'created_at'>) => EventAccessInvite;
  createReadinessCheck: (check: Omit<EventReadinessCheck, 'id' | 'created_at' | 'updated_at'>) => EventReadinessCheck;
  updateReadinessCheck: (checkId: string, updates: Partial<Pick<EventReadinessCheck, 'status' | 'evidence_note' | 'acknowledged_at'>>) => void;
  createCommandDecision: (decision: Omit<EventCommandDecision, 'id' | 'created_at' | 'updated_at'>) => EventCommandDecision;
  updateCommandDecision: (decisionId: string, updates: Partial<Pick<EventCommandDecision, 'status' | 'acknowledged_at' | 'completed_at'>>) => void;
  createEventIntegration: (integration: Omit<EventIntegration, 'id' | 'created_at' | 'updated_at'>) => EventIntegration;
  updateEventIntegration: (integrationId: string, updates: Partial<Pick<EventIntegration, 'status' | 'last_synced_at' | 'metric_label' | 'metric_value' | 'notes'>>) => void;

  // Ticket & M-Pesa Actions
  purchaseTicket: (params: {
    eventId: string;
    tier: string;
    price: number;
    fullName: string;
    email: string;
    phone: string;
    mpesaPhone: string;
  }) => Promise<{ success: boolean; ticket: Ticket }>;

  // Cashless Wallet Actions
  topupWallet: (amount: number, mpesaPhone: string) => Promise<{ success: boolean; newBalance: number }>;
  spendCashless: (amount: number, description: string, vendorZoneId?: string) => Promise<{ success: boolean }>;

  // Guardian Mode Anti-Theft Actions
  toggleGuardianMode: (active: boolean, deviceName?: string) => void;
  triggerGuardianSOS: (reason?: string) => void;

  // Waitlist Action
  joinWaitlist: (entry: Omit<WaitlistEntry, 'id' | 'created_at'>) => void;

  // Simulation Tick
  runSimulationTick: () => void;
}

const GUEST_ATTENDEE: User = {
  id: '',
  organization_id: '',
  full_name: 'Guest',
  email: '',
  role: 'attendee',
  created_at: new Date().toISOString(),
};

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

export const useAppStore = create<AppState>((set, get) => ({
  isLoadingInitialData: true,
  isSupabaseConnected: false,
  isAuthenticated: false,

  // Clean empty initial state
  currentUser: {
    id: '',
    organization_id: '',
    full_name: 'Guest User',
    email: 'guest@antigravity.ke',
    role: isSupabaseConfigured ? 'attendee' : 'super_admin',
    created_at: new Date().toISOString(),
  },
  currentOrg: {
    id: '',
    name: 'Antigravity Platform',
    email: 'admin@antigravity.ke',
    phone: '+254 700 000 000',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  users: [],
  venues: [],
  events: [],
  tickets: [],
  densityReadings: [],
  incidents: [],
  alerts: [],
  gateScans: [],
  wallets: {},
  transactions: [],
  guardianDevice: null,
  waitlist: [],
  eventTasks: [],
  eventSuppliers: [],
  eventBudgetLines: [],
  eventPayments: [],
  eventMemberships: [],
  accessAuditLogs: [],
  eventAccessInvites: [],
  readinessChecks: [],
  commandDecisions: [],
  eventIntegrations: [],

  activeEventId: '',
  isSimulationActive: false,
  isAudioMuted: false,
  selectedZoneId: null,
  criticalFlashAlert: null,
  simulationTicks: 0,
  scansPerMinuteByGate: {},

  // Initial Data Fetcher from Supabase (with Realtime multi-browser sync)
  initData: async () => {
    if (!isSupabaseConfigured) {
      // Demo mode: a realistic live event so the product can be explored.
      const demo = buildDemoDataset();
      set({
        isLoadingInitialData: false,
        isSupabaseConnected: false,
        isAuthenticated: false,
        currentOrg: demo.organization,
        users: demo.users,
        currentUser: demo.currentUser,
        venues: demo.venues,
        events: demo.events,
        activeEventId: demo.activeEventId,
        tickets: demo.tickets,
        densityReadings: demo.densityReadings,
        incidents: demo.incidents,
        alerts: demo.alerts,
        wallets: demo.wallets,
        transactions: demo.transactions,
        eventTasks: demo.eventTasks,
        eventSuppliers: demo.eventSuppliers,
        eventBudgetLines: demo.eventBudgetLines,
        eventPayments: demo.eventPayments,
        readinessChecks: demo.readinessChecks,
        scansPerMinuteByGate: demo.scansPerMinuteByGate,
        isSimulationActive: true,
      });
      return;
    }
    try {
      // Who is signed in decides what row level security returns. Both calls
      // are time-boxed so a slow or blocked network can never freeze the app.
      const profile = await withTimeout(supabaseService.getAuthenticatedProfile(), 8000, null);
      const res = await withTimeout(supabaseService.fetchInitialDataset(Boolean(profile)), 15000, { success: false });
      if (res.success && res.data) {
        const d = res.data;
        const DEFAULT_STADIUM_ZONES: VenueZone[] = [
          { id: 'c1111111-1111-1111-1111-111111111111', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate A (Main North Turnstiles)', zone_type: 'entry_gate', capacity: 2500, sort_order: 1 },
          { id: 'c2222222-2222-2222-2222-222222222222', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate B (East Public Entrance)', zone_type: 'entry_gate', capacity: 2500, sort_order: 2 },
          { id: 'c3333333-3333-3333-3333-333333333333', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate C (South Express Gate)', zone_type: 'entry_gate', capacity: 2000, sort_order: 3 },
          { id: 'c4444444-4444-4444-4444-444444444444', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate D (VIP & Artist Fast Track)', zone_type: 'entry_gate', capacity: 1000, sort_order: 4 },
          { id: 'c5555555-5555-5555-5555-555555555555', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Stage & Pit Barrier', zone_type: 'stage', capacity: 1500, sort_order: 5 },
          { id: 'c6666666-6666-6666-6666-666666666666', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Floor North (Front Pit)', zone_type: 'floor_section', capacity: 3500, sort_order: 6 },
          { id: 'c7777777-7777-7777-7777-777777777777', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Floor South (General Pitch)', zone_type: 'floor_section', capacity: 4500, sort_order: 7 },
          { id: 'c8888888-8888-8888-8888-888888888888', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'VIP Lounge East', zone_type: 'vip', capacity: 1200, sort_order: 8 },
          { id: 'c9999999-9999-9999-9999-999999999999', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'VIP Lounge West & Skybox', zone_type: 'vip', capacity: 1200, sort_order: 9 },
          { id: 'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Medical Post Alpha (Red Cross)', zone_type: 'medical_post', capacity: 100, sort_order: 10 },
          { id: 'cbbbbbb0-bbbb-bbbb-bbbb-bbbbbbbbbbbb', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Medical Post Bravo (Triage)', zone_type: 'medical_post', capacity: 100, sort_order: 11 },
          { id: 'ccccccc0-cccc-cccc-cccc-cccccccccccc', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Food & Cashless Bar Court', zone_type: 'vendor_area', capacity: 1800, sort_order: 12 },
          { id: 'cdddddd0-dddd-dddd-dddd-dddddddddddd', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Emergency Exit 1 & 2 (North)', zone_type: 'exit_gate', capacity: 4000, sort_order: 13 },
        ];

        const FALLBACK_VENUES: Venue[] = [
          {
            id: 'b1111111-1111-1111-1111-111111111111',
            organization_id: 'a1111111-1111-1111-1111-111111111111',
            name: 'Nyayo National Stadium',
            address: 'Aerodrome Rd, Nairobi',
            city: 'Nairobi',
            total_capacity: 18000,
            created_at: new Date().toISOString(),
            zones: DEFAULT_STADIUM_ZONES,
          },
          {
            id: 'b2222222-2222-2222-2222-222222222222',
            organization_id: 'a1111111-1111-1111-1111-111111111111',
            name: 'KICC (Kenyatta Int. Convention Centre)',
            address: 'Harambee Ave, CBD',
            city: 'Nairobi',
            total_capacity: 10000,
            created_at: new Date().toISOString(),
            zones: DEFAULT_STADIUM_ZONES.map(z => ({ ...z, venue_id: 'b2222222-2222-2222-2222-222222222222' })),
          },
          {
            id: 'b3333333-3333-3333-3333-333333333333',
            organization_id: 'a1111111-1111-1111-1111-111111111111',
            name: 'Carnivore Grounds',
            address: 'Langata Rd, Nairobi',
            city: 'Nairobi',
            total_capacity: 15000,
            created_at: new Date().toISOString(),
            zones: DEFAULT_STADIUM_ZONES.map(z => ({ ...z, venue_id: 'b3333333-3333-3333-3333-333333333333' })),
          },
          {
            id: 'b4444444-4444-4444-4444-444444444444',
            organization_id: 'a1111111-1111-1111-1111-111111111111',
            name: 'Uhuru Gardens Memorial Park',
            address: 'Langata Rd, Nairobi',
            city: 'Nairobi',
            total_capacity: 25000,
            created_at: new Date().toISOString(),
            zones: DEFAULT_STADIUM_ZONES.map(z => ({ ...z, venue_id: 'b4444444-4444-4444-4444-444444444444' })),
          },
        ];

        const rawVenues = d.venues && d.venues.length > 0 ? d.venues : FALLBACK_VENUES;
        const populatedVenues = rawVenues.map((v) => ({
          ...v,
          zones: (v.zones && v.zones.length > 0) ? v.zones : DEFAULT_STADIUM_ZONES,
        }));
        const venueMap = new Map(populatedVenues.map((v) => [v.id, v]));

        const populatedEvents = (d.events && d.events.length > 0 ? d.events : []).map((e) => {
          const matchedVenue = venueMap.get(e.venue_id) || populatedVenues[0];
          return {
            ...e,
            venue: matchedVenue,
          };
        });

        const firstEventId = populatedEvents[0]?.id || '';
        const signedInUser: User = profile || GUEST_ATTENDEE;

        const liveEvent = populatedEvents.find((e) => e.status === 'live');

        set({
          isLoadingInitialData: false,
          isSupabaseConnected: true,
          isAuthenticated: Boolean(profile),
          currentOrg: d.organizations[0] || {
            id: 'a1111111-1111-1111-1111-111111111111',
            name: 'Pulse Events Kenya',
            email: 'admin@antigravity.ke',
            phone: '+254 712 345 678',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          users: d.users || [],
          currentUser: signedInUser,
          venues: populatedVenues,
          events: populatedEvents,
          activeEventId: liveEvent?.id || firstEventId,
          isSimulationActive: false,
          tickets: d.tickets,
          densityReadings: d.densityReadings,
          incidents: d.incidents,
          alerts: d.alerts,
          wallets: d.wallets,
          transactions: d.transactions,
          eventTasks: d.eventTasks,
          eventSuppliers: d.eventSuppliers,
          eventBudgetLines: d.eventBudgetLines,
          eventPayments: d.eventPayments,
          eventMemberships: d.eventMemberships,
          accessAuditLogs: d.accessAuditLogs,
          eventAccessInvites: d.eventAccessInvites,
          readinessChecks: d.readinessChecks,
          commandDecisions: d.commandDecisions,
          eventIntegrations: d.eventIntegrations,
          scansPerMinuteByGate: {},
        });

        // Set up Realtime listeners to sync across all browsers
        supabaseService.subscribeToAllRealtime({
          onAlert: (newAlert) => {
            get().triggerAlert(newAlert);
          },
          onIncident: (updatedIncident) => {
            set((state) => {
              const exists = state.incidents.some((i) => i.id === updatedIncident.id);
              if (exists) {
                return {
                  incidents: state.incidents.map((i) =>
                    i.id === updatedIncident.id ? updatedIncident : i
                  ),
                };
              }
              return { incidents: [updatedIncident, ...state.incidents] };
            });
          },
          onDensity: (newDensity) => {
            // Keep a rolling history; the newest reading per zone wins on screen.
            set((state) => ({
              densityReadings: [newDensity, ...state.densityReadings].slice(0, 1000),
            }));
          },
          onGateScan: (newScan) => {
            set((state) => ({
              gateScans: [newScan, ...state.gateScans.slice(0, 499)],
            }));
          },
          onTicket: (updatedTicket) => {
            set((state) => ({
              tickets: state.tickets.map((t) =>
                t.id === updatedTicket.id ? updatedTicket : t
              ),
            }));
          },
        });
      } else {
        set({
          isLoadingInitialData: false,
          isSupabaseConnected: false,
          users: [],
          venues: [],
          events: [],
          tickets: [],
          densityReadings: [],
          incidents: [],
          alerts: [],
          gateScans: [],
          wallets: {},
          transactions: [],
          eventTasks: [],
          eventSuppliers: [],
          eventBudgetLines: [],
          eventPayments: [],
          eventMemberships: [],
          accessAuditLogs: [],
          eventAccessInvites: [],
          readinessChecks: [],
          commandDecisions: [],
          eventIntegrations: [],
        });
      }
    } catch (err) {
      console.warn('initData error:', err);
      set({
        isLoadingInitialData: false,
        isSupabaseConnected: false,
        users: [],
        venues: [],
        events: [],
        tickets: [],
        densityReadings: [],
        incidents: [],
        alerts: [],
        gateScans: [],
        wallets: {},
        transactions: [],
        eventTasks: [],
        eventSuppliers: [],
        eventBudgetLines: [],
        eventPayments: [],
        eventMemberships: [],
        accessAuditLogs: [],
        eventAccessInvites: [],
        readinessChecks: [],
        commandDecisions: [],
        eventIntegrations: [],
      });
    }
  },

  setCurrentUser: (user) => set({ currentUser: user }),
  signOut: async () => {
    await supabaseService.signOut();
    set({ isAuthenticated: false, currentUser: GUEST_ATTENDEE, isLoadingInitialData: true });
    await get().initData();
  },
  // Demo mode only: with a real database the role comes from the server profile.
  setUserRole: (role) => {
    if (get().isSupabaseConnected) return;
    set((state) => ({ currentUser: { ...state.currentUser, role } }));
  },
  setActiveEventId: (eventId) => set({ activeEventId: eventId }),
  setSelectedZoneId: (zoneId) => set({ selectedZoneId: zoneId }),
  toggleSimulation: () => set((state) => ({ isSimulationActive: !state.isSimulationActive })),
  setSimulationActive: (active) => set({ isSimulationActive: active }),
  toggleAudioMute: () => set((state) => ({ isAudioMuted: !state.isAudioMuted })),
  dismissCriticalFlash: () => set({ criticalFlashAlert: null }),

  processGateScan: async ({ ticketId, gateId, qrHash, staffId, direction }) => {
    const { tickets, events, activeEventId, isSupabaseConnected } = get();

    if (isSupabaseConnected) {
      // The database is the single source of truth: it checks the signature,
      // that this user may scan for the event, capacity and single use.
      const res = await supabaseService.scanTicket(ticketId, qrHash, gateId, direction);
      if (res.success) soundManager.playScanSuccess();
      else soundManager.playScanError();
      const existing = tickets.find((t) => t.id === ticketId);
      if (res.success) {
        const now = new Date().toISOString();
        set((state) => ({
          tickets: state.tickets.map((t) =>
            t.id === ticketId
              ? { ...t, status: direction === 'in' ? 'scanned' : 'valid', scanned_at: direction === 'in' ? now : undefined, gate_id: gateId }
              : t
          ),
          events: state.events.map((e) =>
            e.id === (existing?.event_id || activeEventId) && typeof res.attendance === 'number'
              ? { ...e, current_attendance: res.attendance }
              : e
          ),
        }));
      }
      return { success: res.success, reason: res.reason, message: res.message, ticket: existing };
    }

    const ticket = tickets.find((t) => t.id === ticketId);

    if (!ticket) {
      soundManager.playScanError();
      return {
        success: false,
        reason: 'ticket_not_found',
        message: 'Ticket not found in database.',
      };
    }

    if (ticket.status === 'scanned') {
      soundManager.playScanError();
      return {
        success: false,
        reason: 'already_scanned',
        message: `Already scanned at ${ticket.scanned_at ? new Date(ticket.scanned_at).toLocaleTimeString() : 'entrance'}.`,
        ticket,
      };
    }

    if (ticket.status === 'revoked') {
      soundManager.playScanError();
      return {
        success: false,
        reason: 'revoked',
        message: 'This ticket has been revoked.',
        ticket,
      };
    }

    if (ticket.qr_code_hash !== qrHash) {
      soundManager.playScanError();
      return {
        success: false,
        reason: 'invalid_hash',
        message: 'Barcode security signature does not match.',
        ticket,
      };
    }

    const now = new Date().toISOString();
    const updatedTicket: Ticket = {
      ...ticket,
      status: 'scanned',
      scanned_at: now,
      scanned_by: staffId,
      gate_id: gateId,
    };

    const newGateScan: GateScan = {
      id: `scan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      event_id: activeEventId || ticket.event_id,
      gate_id: gateId,
      ticket_id: ticket.id,
      scanned_by: staffId,
      direction,
      scanned_at: now,
    };

    soundManager.playScanSuccess();

    set((state) => ({
      tickets: state.tickets.map((t) => (t.id === ticket.id ? updatedTicket : t)),
      gateScans: [newGateScan, ...state.gateScans],
      events: state.events.map((e) =>
        e.id === (activeEventId || ticket.event_id)
          ? {
              ...e,
              current_attendance:
                direction === 'in'
                  ? Math.min(e.max_capacity, e.current_attendance + 1)
                  : Math.max(0, e.current_attendance - 1),
            }
          : e
      ),
    }));

    return {
      success: true,
      message: 'Access Granted. Welcome!',
      ticket: updatedTicket,
    };
  },

  triggerAlert: (alertData) => {
    const { isAudioMuted, isSupabaseConnected } = get();

    const newAlert: Alert = {
      ...alertData,
      id: `alert_${Date.now()}`,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConnected && !alertData.auto_generated) {
      supabaseService.insertAlert(alertData);
    }

    if (!isAudioMuted) {
      if (newAlert.severity === 'critical') {
        soundManager.playCriticalAlert();
      } else {
        soundManager.playWarningAlert();
      }
    }

    set((state) => ({
      alerts: [newAlert, ...state.alerts],
      criticalFlashAlert: newAlert.severity === 'critical' ? newAlert : state.criticalFlashAlert,
    }));
  },

  acknowledgeAlert: (alertId, userId) => {
    const now = new Date().toISOString();
    const ackUser = userId || get().currentUser.id;

    if (get().isSupabaseConnected) {
      supabaseService.acknowledgeAlert(alertId, ackUser);
    }

    set((state) => ({
      alerts: state.alerts.map((a) =>
        a.id === alertId ? { ...a, acknowledged_at: now, acknowledged_by: ackUser } : a
      ),
      criticalFlashAlert: state.criticalFlashAlert?.id === alertId ? null : state.criticalFlashAlert,
    }));
  },

  dismissAlert: (alertId) => {
    set((state) => ({
      alerts: state.alerts.filter((a) => a.id !== alertId),
      criticalFlashAlert: state.criticalFlashAlert?.id === alertId ? null : state.criticalFlashAlert,
    }));
  },

  createIncident: (incidentData) => {
    const newIncident: Incident = {
      ...incidentData,
      id: `inc_${Date.now()}`,
      created_at: new Date().toISOString(),
      status: incidentData.status || 'open',
    };

    if (get().isSupabaseConnected) {
      supabaseService.insertIncident(newIncident);
    }

    set((state) => ({
      incidents: [newIncident, ...state.incidents],
    }));

    return newIncident;
  },

  updateIncidentStatus: (incidentId, status, assignedTo) => {
    const now = new Date().toISOString();

    if (get().isSupabaseConnected) {
      supabaseService.updateIncidentStatus(incidentId, status, assignedTo);
    }

    set((state) => ({
      incidents: state.incidents.map((i) =>
        i.id === incidentId
          ? {
              ...i,
              status,
              assigned_to: assignedTo !== undefined ? assignedTo : i.assigned_to,
              resolved_at: status === 'resolved' ? now : i.resolved_at,
            }
          : i
      ),
    }));
  },

  createEvent: (eventData) => {
    const newEvent: Event = {
      id: `e_${Date.now()}`,
      organization_id: get().currentOrg.id || 'org_main',
      venue_id: eventData.venue_id || (get().venues[0]?.id || ''),
      title: eventData.title || 'Untitled Event',
      description: eventData.description || '',
      event_date: eventData.event_date || new Date().toISOString().split('T')[0],
      doors_open: eventData.doors_open || new Date().toISOString(),
      event_start: eventData.event_start || new Date().toISOString(),
      event_end: eventData.event_end || new Date().toISOString(),
      max_capacity: eventData.max_capacity || 10000,
      current_attendance: 0,
      status: eventData.status || 'published',
      cover_image_url: eventData.cover_image_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1200',
      ticket_tiers: eventData.ticket_tiers || [
        { name: 'Regular', price: 2000, quantity: 5000, sold: 0 },
        { name: 'VIP', price: 5000, quantity: 1000, sold: 0 },
      ],
      safety_config: eventData.safety_config || {
        density_warning: 4.5,
        density_critical: 5.5,
        capacity_slow_at: 0.9,
        capacity_stop_at: 0.98,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      venue: get().venues.find((v) => v.id === eventData.venue_id) || get().venues[0],
    };

    if (get().isSupabaseConnected) {
      supabaseService.insertEvent(newEvent);
    }

    set((state) => ({
      events: [newEvent, ...state.events],
      activeEventId: state.activeEventId || newEvent.id,
    }));

    return newEvent;
  },

  updateEventStatus: (eventId, status) => {
    if (get().isSupabaseConnected) {
      supabaseService.updateEventStatus(eventId, status);
    }

    set((state) => ({
      events: state.events.map((e) => (e.id === eventId ? { ...e, status } : e)),
    }));
  },

  addVenue: (venueData) => {
    const newVenue: Venue = {
      id: `v_${Date.now()}`,
      organization_id: get().currentOrg.id || 'org_main',
      name: venueData.name || 'Custom Venue',
      address: venueData.address || '',
      city: venueData.city || 'Nairobi',
      total_capacity: venueData.total_capacity || 10000,
      created_at: new Date().toISOString(),
      zones: [],
    };

    if (get().isSupabaseConnected) {
      supabaseService.insertVenue(newVenue);
    }

    set((state) => ({
      venues: [...state.venues, newVenue],
    }));

    return newVenue;
  },

  addVenueZone: (venueId, zoneData) => {
    const newZone: VenueZone = {
      id: `z_${Date.now()}`,
      venue_id: venueId,
      name: zoneData.name || 'Zone',
      zone_type: zoneData.zone_type || 'floor_section',
      capacity: zoneData.capacity || 2000,
      sort_order: zoneData.sort_order || 1,
    };

    if (get().isSupabaseConnected) {
      supabaseService.insertVenueZone(newZone);
    }

    set((state) => ({
      venues: state.venues.map((v) =>
        v.id === venueId ? { ...v, zones: [...(v.zones || []), newZone] } : v
      ),
    }));

    return newZone;
  },

  addUser: (userData) => {
    const newUser: User = {
      id: `0${Math.floor(Math.random() * 8999999 + 1000000)}-${Math.floor(Math.random() * 8999 + 1000)}-4000-8000-${Date.now().toString(16).slice(-12)}`,
      organization_id: userData.organization_id || get().currentOrg.id || 'a1111111-1111-1111-1111-111111111111',
      full_name: userData.full_name || 'Staff Member',
      email: userData.email || '',
      phone: userData.phone || '+254 700 000 000',
      role: userData.role || 'security',
      avatar_url: userData.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120',
      created_at: new Date().toISOString(),
    };

    if (get().isSupabaseConnected) {
      supabase.from('users').insert({
        id: newUser.id,
        organization_id: newUser.organization_id,
        full_name: newUser.full_name,
        email: newUser.email,
        phone: newUser.phone,
        role: newUser.role,
        avatar_url: newUser.avatar_url,
      }).then();
    }

    set((state) => ({
      users: [newUser, ...state.users],
    }));

    return newUser;
  },

  assignEventWorkspace: (membershipData) => {
    const now = new Date().toISOString();
    const membership: EventMembership = {
      ...membershipData,
      id: `member_${Date.now()}_${membershipData.user_id.slice(0, 6)}`,
      created_at: now,
      updated_at: now,
    };

    if (get().isSupabaseConnected) supabaseService.insertEventMembership(membership);

    set((state) => ({
      eventMemberships: [membership, ...state.eventMemberships.filter((item) => !(item.event_id === membership.event_id && item.user_id === membership.user_id))],
    }));
    return membership;
  },

  recordAccessAudit: (logData) => {
    const log: AccessAuditLog = { ...logData, id: `audit_${Date.now()}`, created_at: new Date().toISOString() };
    if (get().isSupabaseConnected) supabaseService.insertAccessAuditLog(log);
    set((state) => ({ accessAuditLogs: [log, ...state.accessAuditLogs].slice(0, 40) }));
    return log;
  },

  createEventAccessInvite: (inviteData) => {
    const invite: EventAccessInvite = { ...inviteData, id: `invite_${Date.now()}`, created_at: new Date().toISOString() };
    if (get().isSupabaseConnected) supabaseService.insertEventAccessInvite(invite);
    set((state) => ({ eventAccessInvites: [invite, ...state.eventAccessInvites] }));
    return invite;
  },

  createReadinessCheck: (checkData) => {
    const now = new Date().toISOString();
    const check: EventReadinessCheck = { ...checkData, id: `readiness_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertReadinessCheck(check);
    set((state) => ({ readinessChecks: [...state.readinessChecks, check] }));
    return check;
  },

  updateReadinessCheck: (checkId, updates) => {
    const update = { ...updates, updated_at: new Date().toISOString() };
    if (get().isSupabaseConnected) supabaseService.updateReadinessCheck(checkId, update);
    set((state) => ({ readinessChecks: state.readinessChecks.map((check) => check.id === checkId ? { ...check, ...update } : check) }));
  },

  createCommandDecision: (decisionData) => {
    const now = new Date().toISOString();
    const decision: EventCommandDecision = { ...decisionData, id: `decision_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertCommandDecision(decision);
    set((state) => ({ commandDecisions: [decision, ...state.commandDecisions] }));
    return decision;
  },

  updateCommandDecision: (decisionId, updates) => {
    const update = { ...updates, updated_at: new Date().toISOString() };
    if (get().isSupabaseConnected) supabaseService.updateCommandDecision(decisionId, update);
    set((state) => ({ commandDecisions: state.commandDecisions.map((decision) => decision.id === decisionId ? { ...decision, ...update } : decision) }));
  },

  createEventIntegration: (integrationData) => {
    const now = new Date().toISOString();
    const integration: EventIntegration = { ...integrationData, id: `integration_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertEventIntegration(integration);
    set((state) => ({ eventIntegrations: [...state.eventIntegrations, integration] }));
    return integration;
  },

  updateEventIntegration: (integrationId, updates) => {
    const update = { ...updates, updated_at: new Date().toISOString() };
    if (get().isSupabaseConnected) supabaseService.updateEventIntegration(integrationId, update);
    set((state) => ({ eventIntegrations: state.eventIntegrations.map((integration) => integration.id === integrationId ? { ...integration, ...update } : integration) }));
  },

  createEventTask: (taskData) => {
    const now = new Date().toISOString();
    const task: EventTask = { ...taskData, id: `task_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertEventTask(task);
    set((state) => ({ eventTasks: [task, ...state.eventTasks] }));
    return task;
  },

  updateEventTask: (taskId, updates) => {
    if (get().isSupabaseConnected) supabaseService.updateEventTask(taskId, updates);
    set((state) => ({
      eventTasks: state.eventTasks.map((task) => task.id === taskId ? { ...task, ...updates, updated_at: new Date().toISOString() } : task),
    }));
  },

  createEventSupplier: (supplierData) => {
    const now = new Date().toISOString();
    const supplier: EventSupplier = { ...supplierData, id: `supplier_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertEventSupplier(supplier);
    set((state) => ({ eventSuppliers: [supplier, ...state.eventSuppliers] }));
    return supplier;
  },

  updateEventSupplier: (supplierId, updates) => {
    if (get().isSupabaseConnected) supabaseService.updateEventSupplier(supplierId, updates);
    set((state) => ({
      eventSuppliers: state.eventSuppliers.map((supplier) => supplier.id === supplierId ? { ...supplier, ...updates, updated_at: new Date().toISOString() } : supplier),
    }));
  },

  createBudgetLine: (lineData) => {
    const now = new Date().toISOString();
    const line: EventBudgetLine = { ...lineData, id: `budget_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertBudgetLine(line);
    set((state) => ({ eventBudgetLines: [line, ...state.eventBudgetLines] }));
    return line;
  },

  updateBudgetLine: (lineId, updates) => {
    if (get().isSupabaseConnected) supabaseService.updateBudgetLine(lineId, updates);
    set((state) => ({ eventBudgetLines: state.eventBudgetLines.map((line) => line.id === lineId ? { ...line, ...updates, updated_at: new Date().toISOString() } : line) }));
  },

  createEventPayment: (paymentData) => {
    const now = new Date().toISOString();
    const payment: EventPayment = { ...paymentData, id: `payment_${Date.now()}`, created_at: now, updated_at: now };
    if (get().isSupabaseConnected) supabaseService.insertEventPayment(payment);
    set((state) => ({ eventPayments: [payment, ...state.eventPayments] }));
    return payment;
  },

  updateEventPayment: (paymentId, updates) => {
    if (get().isSupabaseConnected) supabaseService.updateEventPayment(paymentId, updates);
    set((state) => ({ eventPayments: state.eventPayments.map((payment) => payment.id === paymentId ? { ...payment, ...updates, updated_at: new Date().toISOString() } : payment) }));
  },

  purchaseTicket: async ({ eventId, tier, price, fullName, email, phone, mpesaPhone }) => {
    const activeEvent = get().events.find((e) => e.id === eventId) || get().events[0];
    if (!activeEvent) throw new Error('Event not found');

    if (get().isSupabaseConnected) {
      if (!get().isAuthenticated) throw new Error('Please sign in to buy a ticket.');
      let ticket: Ticket | null;
      if (price <= 0) {
        ticket = await supabaseService.claimFreeTicket(eventId, tier);
      } else {
        const intent = await supabaseService.startMpesaPayment({ eventId, purpose: 'ticket', tier, phone: mpesaPhone });
        const result: any = await supabaseService.waitForPayment(intent.id);
        if (result.status !== 'paid' || !result.ticket_id) {
          soundManager.playScanError();
          throw new Error(result.result_desc || 'M-Pesa payment was not completed.');
        }
        ticket = await supabaseService.fetchTicket(result.ticket_id);
      }
      if (!ticket) throw new Error('Payment received. Your ticket will appear in a moment.');
      soundManager.playScanSuccess();
      set((state) => ({ tickets: [ticket as Ticket, ...state.tickets.filter((t) => t.id !== ticket!.id)] }));
      return { success: true, ticket };
    }

    const mpesaRes = await triggerMpesaSTKPush({
      phoneNumber: mpesaPhone,
      amount: price,
      accountReference: `TKT-${activeEvent.title.substring(0, 10)}`,
      transactionDesc: `${tier} Ticket Purchase`,
    });

    if (!mpesaRes.success) {
      soundManager.playScanError();
      throw new Error(mpesaRes.errorMessage || 'M-Pesa payment failed. Please try again.');
    }

    const { hash: qrCodeHash } = await createTicketQRPayload(eventId, get().currentUser.id);
    const deviceFingerprint = getDeviceFingerprint();

    const newTicket: Ticket = {
      id: `tkt_${Date.now()}`,
      event_id: eventId,
      attendee_id: get().currentUser.id,
      tier,
      price,
      currency: 'KES',
      qr_code_hash: qrCodeHash,
      device_fingerprint: deviceFingerprint,
      status: 'valid',
      purchased_at: new Date().toISOString(),
      mpesa_transaction_id: mpesaRes.receiptNumber,
    };

    soundManager.playScanSuccess();

    set((state) => ({
      tickets: [newTicket, ...state.tickets],
      events: state.events.map((e) => {
        if (e.id !== eventId) return e;
        return {
          ...e,
          ticket_tiers: e.ticket_tiers.map((tt) =>
            tt.name === tier ? { ...tt, sold: tt.sold + 1 } : tt
          ),
        };
      }),
    }));

    return { success: true, ticket: newTicket };
  },

  topupWallet: async (amount, mpesaPhone) => {
    const user = get().currentUser;
    const activeEvent = get().events.find((e) => e.id === get().activeEventId) || get().events[0];
    if (!activeEvent) throw new Error('No active event for wallet top-up');

    if (get().isSupabaseConnected) {
      if (!get().isAuthenticated) throw new Error('Please sign in to top up.');
      const intent = await supabaseService.startMpesaPayment({ eventId: activeEvent.id, purpose: 'wallet_topup', amount, phone: mpesaPhone });
      const result: any = await supabaseService.waitForPayment(intent.id);
      if (result.status !== 'paid') throw new Error(result.result_desc || 'M-Pesa payment was not completed.');
      const { wallets, transactions } = await supabaseService.fetchMyWallets();
      const mine = wallets.find((w) => w.event_id === activeEvent.id && w.user_id === user.id);
      set((state) => ({
        wallets: mine ? { ...state.wallets, [user.id]: mine } : state.wallets,
        transactions,
      }));
      return { success: true, newBalance: Number(mine?.balance || 0) };
    }

    const result = await triggerMpesaSTKPush({
      phoneNumber: mpesaPhone,
      amount,
      accountReference: `WALLET-${user.full_name.substring(0, 8)}`,
      transactionDesc: 'Antigravity Cashless Wristband Top-Up',
    });

    if (!result.success) {
      throw new Error(result.errorMessage || 'Payment could not be completed.');
    }

    const currentWallet = get().wallets[user.id] || {
      id: `w_${user.id}`,
      user_id: user.id,
      event_id: activeEvent.id,
      wristband_nfc_id: `NFC_${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
      balance: 0,
      currency: 'KES',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const newBalance = currentWallet.balance + amount;
    const updatedWallet: CashlessWallet = {
      ...currentWallet,
      balance: newBalance,
      updated_at: new Date().toISOString(),
    };

    const newTx: Transaction = {
      id: `tx_${Date.now()}`,
      wallet_id: updatedWallet.id,
      event_id: activeEvent.id,
      amount,
      transaction_type: 'topup',
      description: 'M-Pesa STK Wallet Top-Up',
      mpesa_reference: result.receiptNumber,
      created_at: new Date().toISOString(),
    };

    set((state) => ({
      wallets: { ...state.wallets, [user.id]: updatedWallet },
      transactions: [newTx, ...state.transactions],
    }));

    return { success: true, newBalance };
  },

  spendCashless: async (amount, description, vendorZoneId) => {
    const user = get().currentUser;
    const activeEvent = get().events.find((e) => e.id === get().activeEventId) || get().events[0];
    if (!activeEvent) throw new Error('No active event');

    if (get().isSupabaseConnected) {
      const res = await supabaseService.walletPurchase(activeEvent.id, amount, description, vendorZoneId);
      if (!res.success) {
        soundManager.playScanError();
        throw new Error('Insufficient wallet balance. Please top up via M-Pesa.');
      }
      const { wallets, transactions } = await supabaseService.fetchMyWallets();
      const mine = wallets.find((w) => w.event_id === activeEvent.id && w.user_id === user.id);
      soundManager.playScanSuccess();
      set((state) => ({ wallets: mine ? { ...state.wallets, [user.id]: mine } : state.wallets, transactions }));
      return { success: true };
    }

    const currentWallet = get().wallets[user.id];

    if (!currentWallet || currentWallet.balance < amount) {
      soundManager.playScanError();
      throw new Error('Insufficient wallet balance. Please top up via M-Pesa.');
    }

    const updatedWallet: CashlessWallet = {
      ...currentWallet,
      balance: currentWallet.balance - amount,
      updated_at: new Date().toISOString(),
    };

    const newTx: Transaction = {
      id: `tx_${Date.now()}`,
      wallet_id: updatedWallet.id,
      event_id: activeEvent.id,
      amount,
      transaction_type: 'purchase',
      vendor_zone_id: vendorZoneId,
      description,
      created_at: new Date().toISOString(),
    };

    soundManager.playScanSuccess();
    set((state) => ({
      wallets: { ...state.wallets, [user.id]: updatedWallet },
      transactions: [newTx, ...state.transactions],
    }));

    return { success: true };
  },

  toggleGuardianMode: (active, deviceName) => {
    const { currentUser, activeEventId } = get();
    if (!active) {
      soundManager.stopGuardianSiren();
    }
    set((state) => ({
      guardianDevice: {
        id: state.guardianDevice?.id || `gd_${Date.now()}`,
        user_id: currentUser.id,
        event_id: activeEventId,
        device_name: deviceName || state.guardianDevice?.device_name || 'Personal Phone',
        device_fingerprint: 'fp_guardian_mesh_node_01',
        guardian_mode_active: active,
        last_known_lat: -1.30392,
        last_known_lng: 36.8231,
        last_ping: new Date().toISOString(),
        status: active ? 'active' : 'deactivated',
        activated_at: new Date().toISOString(),
      },
    }));
  },

  triggerGuardianSOS: (reason) => {
    soundManager.startGuardianSiren();
    const activeEventId = get().activeEventId;
    const alertMsg = `GUARDIAN EMERGENCY SOS: Attendee device distress alarm triggered. ${reason || 'Alert'}`;

    get().triggerAlert({
      event_id: activeEventId,
      alert_type: 'theft_detected',
      zone_id: null,
      message: alertMsg,
      severity: 'critical',
      target_audience: 'security',
      auto_generated: true,
      acknowledged_by: null,
      acknowledged_at: null,
    });

    get().createIncident({
      event_id: activeEventId,
      zone_id: null,
      incident_type: 'phone_theft',
      severity: 'high',
      title: 'Active Guardian Alarm SOS',
      description: alertMsg,
      reported_by: get().currentUser.id,
      assigned_to: null,
      status: 'open',
    });
  },

  joinWaitlist: (entry) => {
    const newEntry: WaitlistEntry = {
      ...entry,
      id: `wl_${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    supabaseService.insertWaitlist(entry);
    set((state) => ({ waitlist: [newEntry, ...state.waitlist] }));
  },

  runSimulationTick: () => {
    // Never invent crowd data against a real database: live readings must
    // come from gate scans, stewards or sensors.
    if (!get().isSimulationActive || get().isSupabaseConnected) return;

    const { events, activeEventId, densityReadings, simulationTicks, isSupabaseConnected } = get();
    if (events.length === 0 || densityReadings.length === 0) return;

    const liveEvent = events.find((e) => e.id === activeEventId) || events.find((e) => e.status === 'live');
    if (!liveEvent) return;

    const nextTick = simulationTicks + 1;
    const cyclePos = nextTick % 48;

    // Pick a zone from real readings
    const targetReading = densityReadings[0];
    const scanDelta = Math.floor(Math.random() * 4) + 1;

    const updatedReadings = densityReadings.map((r, idx) => {
      if (idx === 0) {
        let targetDensity = 2.4 + (cyclePos / 40) * 3.3;
        if (cyclePos >= 44) {
          targetDensity = 3.6;
        }
        const d = Number(targetDensity.toFixed(2));
        let risk: ZoneDensityReading['risk_level'] = 'safe';
        if (d >= 5.5) risk = 'critical';
        else if (d >= 4.5) risk = 'warning';
        else if (d >= 3.0) risk = 'elevated';

        const reading: ZoneDensityReading = {
          ...r,
          density_per_sqm: d,
          risk_level: risk,
          estimated_count: Math.round(d * 600),
          timestamp: new Date().toISOString(),
        };

        if (isSupabaseConnected && cyclePos % 4 === 0) {
          supabaseService.insertZoneDensityReading(reading);
        }

        return reading;
      }

      // Other zones fluctuate slightly
      const drift = (Math.random() - 0.5) * 0.06;
      const newDensity = Math.max(1.0, Math.min(4.2, Number((r.density_per_sqm + drift).toFixed(2))));
      let risk: ZoneDensityReading['risk_level'] = 'safe';
      if (newDensity >= 4.5) risk = 'warning';
      else if (newDensity >= 3.0) risk = 'elevated';

      return {
        ...r,
        density_per_sqm: newDensity,
        risk_level: risk,
        estimated_count: Math.round(r.estimated_count + drift * 100),
        timestamp: new Date().toISOString(),
      };
    });

    if (cyclePos === 24 && targetReading) {
      get().triggerAlert({
        event_id: liveEvent.id,
        zone_id: targetReading.zone_id,
        alert_type: 'density_warning',
        message: 'DENSITY WARNING: High crowd density detected in zone. Prepare holding lanes.',
        severity: 'warning',
        target_audience: 'security',
        auto_generated: true,
        acknowledged_by: null,
        acknowledged_at: null,
      });
    } else if (cyclePos === 38 && targetReading) {
      get().triggerAlert({
        event_id: liveEvent.id,
        zone_id: targetReading.zone_id,
        alert_type: 'density_critical',
        message: 'CRITICAL CRUSH RISK: Extreme density detected. Open emergency relief exits immediately.',
        severity: 'critical',
        target_audience: 'all',
        auto_generated: true,
        acknowledged_by: null,
        acknowledged_at: null,
      });
    }

    // Gate throughput update
    const randomGateId = Object.keys(get().scansPerMinuteByGate)[0] || 'c1111111-1111-1111-1111-111111111111';

    set((state) => ({
      simulationTicks: nextTick,
      events: state.events.map((e) =>
        e.id === liveEvent.id
          ? { ...e, current_attendance: Math.min(e.max_capacity, e.current_attendance + scanDelta) }
          : e
      ),
      densityReadings: updatedReadings,
      scansPerMinuteByGate: {
        ...state.scansPerMinuteByGate,
        [randomGateId]: {
          in: Math.floor(Math.random() * 30) + 35,
          out: Math.floor(Math.random() * 8) + 1,
        },
      },
    }));
  },
}));
