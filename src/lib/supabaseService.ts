// src/lib/supabaseService.ts
// Supabase End-to-End Database, Auth & Realtime Subscriptions

import { supabase } from './supabase';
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
  WaitlistEntry,
  EventTask,
  EventSupplier,
  EventBudgetLine,
  EventPayment,
  EventMembership,
  AccessAuditLog,
  EventAccessInvite,
  EventReadinessCheck,
  EventCommandDecision,
  EventIntegration,
} from '@/types/database';

export interface SupabaseDataset {
  organizations: Organization[];
  users: User[];
  venues: Venue[];
  events: Event[];
  tickets: Ticket[];
  densityReadings: ZoneDensityReading[];
  incidents: Incident[];
  alerts: Alert[];
  wallets: Record<string, CashlessWallet>;
  transactions: Transaction[];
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
}

export const supabaseService = {
  // --- AUTHENTICATION ---
  async signIn(email: string, password: string) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return { success: true, user: data.user, session: data.session };
    } catch (err: any) {
      console.warn('Supabase Auth signIn note:', err.message);
      return { success: false, error: err.message };
    }
  },

  async signUp(email: string, password: string, fullName: string, orgName?: string) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            org_name: orgName,
          },
        },
      });
      if (error) throw error;
      return { success: true, user: data.user };
    } catch (err: any) {
      console.warn('Supabase Auth signUp note:', err.message);
      return { success: false, error: err.message };
    }
  },

  async getAuthenticatedProfile(): Promise<User | null> {
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) return null;
      const { data, error } = await supabase.from('users').select('*').eq('auth_user_id', authData.user.id).maybeSingle();
      if (error) throw error;
      return data as User | null;
    } catch (err) {
      return null;
    }
  },

  /** Accept every outstanding invitation for the signed-in person's verified
   * email. The database function performs the membership and audit write in one
   * transaction so a browser can never grant itself a workspace. */
  async acceptMyEventAccessInvites(): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('accept_my_event_access_invites');
      if (error) throw error;
      return Number(data || 0);
    } catch (err) {
      return 0;
    }
  },

  // --- INITIAL FULL DATASET FETCH ---
  async fetchInitialDataset(): Promise<{ success: boolean; data?: SupabaseDataset }> {
    try {
      const [
        orgsRes,
        usersRes,
        venuesRes,
        venueZonesRes,
        eventsRes,
        ticketsRes,
        densityRes,
        incidentsRes,
        alertsRes,
        walletsRes,
        transactionsRes,
        eventTasksRes,
        suppliersRes,
        budgetLinesRes,
        paymentsRes,
        membershipsRes,
        accessAuditRes,
        accessInvitesRes,
        readinessChecksRes,
        commandDecisionsRes,
        integrationsRes,
      ] = await Promise.all([
        supabase.from('organizations').select('*'),
        supabase.from('users').select('*'),
        supabase.from('venues').select('*'),
        supabase.from('venue_zones').select('*'),
        supabase.from('events').select('*'),
        supabase.from('tickets').select('*'),
        supabase.from('zone_density_readings').select('*').order('timestamp', { ascending: false }),
        supabase.from('incidents').select('*').order('created_at', { ascending: false }),
        supabase.from('alerts').select('*').order('created_at', { ascending: false }),
        supabase.from('cashless_wallets').select('*'),
        supabase.from('transactions').select('*').order('created_at', { ascending: false }),
        supabase.from('event_tasks').select('*').order('due_at', { ascending: true }),
        supabase.from('event_suppliers').select('*').order('created_at', { ascending: false }),
        supabase.from('event_budget_lines').select('*').order('created_at', { ascending: true }),
        supabase.from('event_payments').select('*').order('due_at', { ascending: true }),
        supabase.from('event_memberships').select('*').order('created_at', { ascending: false }),
        supabase.from('access_audit_logs').select('*').order('created_at', { ascending: false }).limit(40),
        supabase.from('event_access_invites').select('*').order('created_at', { ascending: false }),
        supabase.from('event_readiness_checks').select('*').order('created_at', { ascending: true }),
        supabase.from('event_command_decisions').select('*').order('created_at', { ascending: false }),
        supabase.from('event_integrations').select('*').order('created_at', { ascending: true }),
      ]);

      // If key tables errored out, signal failure to trigger offline demo fallback
      if (orgsRes.error && eventsRes.error) {
        return { success: false };
      }

      // Group venue zones by venue_id
      const zonesList = (venueZonesRes.data as VenueZone[]) || [];
      const zonesByVenue: Record<string, VenueZone[]> = {};
      for (const z of zonesList) {
        if (!zonesByVenue[z.venue_id]) {
          zonesByVenue[z.venue_id] = [];
        }
        zonesByVenue[z.venue_id].push(z);
      }

      // Attach zones to each venue
      const rawVenues = (venuesRes.data as Venue[]) || [];
      const populatedVenues = rawVenues.map((v) => ({
        ...v,
        zones: zonesByVenue[v.id] || v.zones || [],
      }));

      const venueMap = new Map(populatedVenues.map((v) => [v.id, v]));

      // Attach populated venue (with zones) to each event
      const rawEvents = (eventsRes.data as Event[]) || [];
      const populatedEvents = rawEvents.map((e) => ({
        ...e,
        venue: venueMap.get(e.venue_id) || populatedVenues[0],
      }));

      const walletsMap: Record<string, CashlessWallet> = {};
      if (walletsRes.data) {
        for (const w of walletsRes.data as CashlessWallet[]) {
          walletsMap[w.user_id] = w;
        }
      }

      return {
        success: true,
        data: {
          organizations: (orgsRes.data as Organization[]) || [],
          users: (usersRes.data as User[]) || [],
          venues: populatedVenues,
          events: populatedEvents,
          tickets: (ticketsRes.data as Ticket[]) || [],
          densityReadings: (densityRes.data as ZoneDensityReading[]) || [],
          incidents: (incidentsRes.data as Incident[]) || [],
          alerts: (alertsRes.data as Alert[]) || [],
          wallets: walletsMap,
          transactions: (transactionsRes.data as Transaction[]) || [],
          eventTasks: (eventTasksRes.data as EventTask[]) || [],
          eventSuppliers: (suppliersRes.data as EventSupplier[]) || [],
          eventBudgetLines: (budgetLinesRes.data as EventBudgetLine[]) || [],
          eventPayments: (paymentsRes.data as EventPayment[]) || [],
          eventMemberships: (membershipsRes.data as EventMembership[]) || [],
          accessAuditLogs: (accessAuditRes.data as AccessAuditLog[]) || [],
          eventAccessInvites: (accessInvitesRes.data as EventAccessInvite[]) || [],
          readinessChecks: (readinessChecksRes.data as EventReadinessCheck[]) || [],
          commandDecisions: (commandDecisionsRes.data as EventCommandDecision[]) || [],
          eventIntegrations: (integrationsRes.data as EventIntegration[]) || [],
        },
      };
    } catch (err: any) {
      console.warn('Supabase fetchInitialDataset caught error:', err.message);
      return { success: false };
    }
  },

  // --- WRITES & MUTATIONS ---
  async insertWaitlist(entry: Omit<WaitlistEntry, 'id' | 'created_at'>) {
    try {
      const { data, error } = await supabase.from('waitlist').insert([entry]).select();
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('Supabase waitlist insert:', err.message);
      return { success: false, error: err.message };
    }
  },

  async insertEventTask(task: EventTask) {
    try { await supabase.from('event_tasks').insert([task]); } catch (err) {}
  },

  async updateEventTask(taskId: string, updates: Partial<EventTask>) {
    try { await supabase.from('event_tasks').update(updates).eq('id', taskId); } catch (err) {}
  },

  async insertEventSupplier(supplier: EventSupplier) {
    try { await supabase.from('event_suppliers').insert([supplier]); } catch (err) {}
  },

  async updateEventSupplier(supplierId: string, updates: Partial<EventSupplier>) {
    try { await supabase.from('event_suppliers').update(updates).eq('id', supplierId); } catch (err) {}
  },

  async insertBudgetLine(line: EventBudgetLine) { try { await supabase.from('event_budget_lines').insert([line]); } catch (err) {} },
  async updateBudgetLine(lineId: string, updates: Partial<EventBudgetLine>) { try { await supabase.from('event_budget_lines').update(updates).eq('id', lineId); } catch (err) {} },
  async insertEventPayment(payment: EventPayment) { try { await supabase.from('event_payments').insert([payment]); } catch (err) {} },
  async updateEventPayment(paymentId: string, updates: Partial<EventPayment>) { try { await supabase.from('event_payments').update(updates).eq('id', paymentId); } catch (err) {} },
  async insertEventMembership(membership: EventMembership) { try { await supabase.from('event_memberships').upsert([membership], { onConflict: 'event_id,user_id' }); } catch (err) {} },
  async insertAccessAuditLog(log: AccessAuditLog) { try { await supabase.from('access_audit_logs').insert([log]); } catch (err) {} },
  async insertEventAccessInvite(invite: EventAccessInvite) { try { await supabase.from('event_access_invites').insert([invite]); } catch (err) {} },
  async insertReadinessCheck(check: EventReadinessCheck) { try { await supabase.from('event_readiness_checks').insert([check]); } catch (err) {} },
  async updateReadinessCheck(checkId: string, updates: Partial<EventReadinessCheck>) { try { await supabase.from('event_readiness_checks').update(updates).eq('id', checkId); } catch (err) {} },
  async insertCommandDecision(decision: EventCommandDecision) { try { await supabase.from('event_command_decisions').insert([decision]); } catch (err) {} },
  async updateCommandDecision(decisionId: string, updates: Partial<EventCommandDecision>) { try { await supabase.from('event_command_decisions').update(updates).eq('id', decisionId); } catch (err) {} },
  async insertEventIntegration(integration: EventIntegration) { try { await supabase.from('event_integrations').insert([integration]); } catch (err) {} },
  async updateEventIntegration(integrationId: string, updates: Partial<EventIntegration>) { try { await supabase.from('event_integrations').update(updates).eq('id', integrationId); } catch (err) {} },

  async insertAlert(alert: Omit<Alert, 'id' | 'created_at'>) {
    try {
      const { data, error } = await supabase.from('alerts').insert([alert]).select().single();
      if (error) throw error;
      return data as Alert;
    } catch (err) {
      return null;
    }
  },

  async acknowledgeAlert(alertId: string, userId?: string) {
    try {
      await supabase
        .from('alerts')
        .update({
          acknowledged_by: userId || null,
          acknowledged_at: new Date().toISOString(),
        })
        .eq('id', alertId);
    } catch (err) {}
  },

  async insertIncident(incident: Omit<Incident, 'id' | 'created_at'>) {
    try {
      const { data, error } = await supabase.from('incidents').insert([incident]).select().single();
      if (error) throw error;
      return data as Incident;
    } catch (err) {
      return null;
    }
  },

  async updateIncident(incidentId: string, status: string, assignedTo?: string) {
    try {
      const updateData: any = { status };
      if (assignedTo) updateData.assigned_to = assignedTo;
      if (status === 'resolved') updateData.resolved_at = new Date().toISOString();

      await supabase.from('incidents').update(updateData).eq('id', incidentId);
    } catch (err) {}
  },

  async updateIncidentStatus(incidentId: string, status: string, assignedTo?: string) {
    return this.updateIncident(incidentId, status, assignedTo);
  },

  async insertGateScan(scan: Omit<GateScan, 'id' | 'scanned_at'>) {
    try {
      const { data, error } = await supabase.from('gate_scans').insert([scan]).select().single();
      if (error) throw error;
      return data as GateScan;
    } catch (err) {
      return null;
    }
  },

  async updateTicketScanStatus(ticketId: string, scannedBy: string, gateId: string) {
    try {
      await supabase
        .from('tickets')
        .update({
          status: 'scanned',
          scanned_at: new Date().toISOString(),
          scanned_by: scannedBy,
          gate_id: gateId,
        })
        .eq('id', ticketId);
    } catch (err) {}
  },

  async updateTicketStatus(ticketId: string, status: string, gateId?: string, staffId?: string) {
    try {
      await supabase
        .from('tickets')
        .update({
          status,
          scanned_at: new Date().toISOString(),
          scanned_by: staffId || null,
          gate_id: gateId || null,
        })
        .eq('id', ticketId);
    } catch (err) {}
  },

  async insertTicket(ticket: Ticket) {
    try {
      await supabase.from('tickets').insert([ticket]);
    } catch (err) {}
  },

  async insertEvent(event: Event) {
    try {
      const { venue, ...dbEvent } = event;
      await supabase.from('events').insert([dbEvent]);
    } catch (err) {}
  },

  async updateEventStatus(eventId: string, status: string) {
    try {
      await supabase.from('events').update({ status }).eq('id', eventId);
    } catch (err) {}
  },

  async insertVenue(venue: Venue) {
    try {
      const { zones, ...dbVenue } = venue;
      await supabase.from('venues').insert([dbVenue]);
    } catch (err) {}
  },

  async insertVenueZone(zone: VenueZone) {
    try {
      await supabase.from('venue_zones').insert([zone]);
    } catch (err) {}
  },

  async updateEventAttendance(eventId: string, delta: number) {
    try {
      const { data: event } = await supabase.from('events').select('current_attendance').eq('id', eventId).single();
      if (event) {
        const next = Math.max(0, event.current_attendance + delta);
        await supabase.from('events').update({ current_attendance: next }).eq('id', eventId);
      }
    } catch (err) {}
  },

  async insertZoneDensityReading(reading: ZoneDensityReading) {
    try {
      await supabase.from('zone_density_readings').insert([reading]);
    } catch (err) {}
  },

  async upsertWallet(wallet: CashlessWallet) {
    try {
      await supabase.from('cashless_wallets').upsert([wallet]);
    } catch (err) {}
  },

  async insertTransaction(tx: Transaction) {
    try {
      await supabase.from('transactions').insert([tx]);
    } catch (err) {}
  },

  // --- REALTIME SUBSCRIPTIONS (MULTI-BROWSER SYNC) ---
  subscribeToAllRealtime(callbacks: {
    onAlert?: (alert: Alert) => void;
    onIncident?: (incident: Incident) => void;
    onDensity?: (reading: ZoneDensityReading) => void;
    onGateScan?: (scan: GateScan) => void;
    onTicket?: (ticket: Ticket) => void;
    onEvent?: (event: Event) => void;
  }) {
    try {
      const channel = supabase
        .channel('antigravity_global_realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alerts' }, (p) =>
          callbacks.onAlert?.(p.new as Alert)
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, (p) =>
          callbacks.onIncident?.(p.new as Incident)
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'zone_density_readings' }, (p) =>
          callbacks.onDensity?.(p.new as ZoneDensityReading)
        )
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gate_scans' }, (p) =>
          callbacks.onGateScan?.(p.new as GateScan)
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, (p) =>
          callbacks.onTicket?.(p.new as Ticket)
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, (p) =>
          callbacks.onEvent?.(p.new as Event)
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    } catch (err) {
      return () => {};
    }
  },
};
