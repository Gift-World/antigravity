-- Antigravity: full schema for a fresh Supabase project.
-- Generated from supabase/migrations (in order). Run once in the SQL Editor.

-- ======== 20260828000000_init_antigravity.sql ========
-- ==========================================================
-- ANTIGRAVITY PLATFORM DATABASE INITIALIZATION SCHEMA
-- Real-Time Crowd Intelligence, Life-Safety & Event Management
-- ==========================================================

-- Enable UUID extension & PostGIS (if available)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ORGANIZATIONS
CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    logo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. USERS
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'org_admin', 'event_manager', 'security', 'medical', 'vendor', 'attendee')),
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. VENUES
CREATE TABLE IF NOT EXISTS public.venues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    address TEXT,
    city TEXT NOT NULL DEFAULT 'Nairobi',
    latitude NUMERIC(10,7),
    longitude NUMERIC(10,7),
    total_capacity INTEGER NOT NULL,
    venue_map_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. VENUE ZONES
CREATE TABLE IF NOT EXISTS public.venue_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    zone_type TEXT NOT NULL CHECK (zone_type IN ('entry_gate', 'exit_gate', 'floor_section', 'vip', 'stage', 'vendor_area', 'medical_post', 'parking')),
    capacity INTEGER NOT NULL,
    polygon_coords JSONB DEFAULT '[]'::jsonb,
    sort_order INTEGER DEFAULT 0
);

-- 5. EVENTS
CREATE TABLE IF NOT EXISTS public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    doors_open TIMESTAMPTZ NOT NULL,
    event_start TIMESTAMPTZ NOT NULL,
    event_end TIMESTAMPTZ,
    max_capacity INTEGER NOT NULL,
    current_attendance INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'live', 'ended', 'cancelled')),
    cover_image_url TEXT,
    ticket_tiers JSONB DEFAULT '[]'::jsonb,
    safety_config JSONB DEFAULT '{"density_warning": 4.5, "density_critical": 5.5, "capacity_slow_at": 0.90, "capacity_stop_at": 0.98}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. TICKETS
CREATE TABLE IF NOT EXISTS public.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    attendee_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    tier TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL,
    currency TEXT DEFAULT 'KES',
    qr_code_hash TEXT NOT NULL UNIQUE,
    device_fingerprint TEXT,
    status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'scanned', 'transferred', 'refunded', 'revoked')),
    purchased_at TIMESTAMPTZ DEFAULT now(),
    scanned_at TIMESTAMPTZ,
    scanned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    gate_id UUID REFERENCES public.venue_zones(id) ON DELETE SET NULL,
    mpesa_transaction_id TEXT
);

-- 7. ZONE DENSITY READINGS
CREATE TABLE IF NOT EXISTS public.zone_density_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    zone_id UUID NOT NULL REFERENCES public.venue_zones(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    estimated_count INTEGER NOT NULL,
    density_per_sqm NUMERIC(4,2),
    risk_level TEXT NOT NULL CHECK (risk_level IN ('safe', 'elevated', 'warning', 'critical')),
    source TEXT DEFAULT 'scan_count' CHECK (source IN ('scan_count', 'ble_mesh', 'manual', 'camera'))
);

-- 8. INCIDENTS
CREATE TABLE IF NOT EXISTS public.incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    zone_id UUID REFERENCES public.venue_zones(id) ON DELETE SET NULL,
    incident_type TEXT NOT NULL CHECK (incident_type IN ('crush_risk', 'stampede', 'phone_theft', 'medical', 'fight', 'gate_breach', 'capacity_exceeded', 'weather', 'other')),
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    title TEXT NOT NULL,
    description TEXT,
    reported_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'responding', 'resolved', 'escalated')),
    latitude NUMERIC(10,7),
    longitude NUMERIC(10,7),
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    resolved_at TIMESTAMPTZ
);

-- 9. ALERTS
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    alert_type TEXT NOT NULL CHECK (alert_type IN ('density_warning', 'density_critical', 'capacity_threshold', 'capacity_locked', 'sos', 'theft_detected', 'gate_directive', 'weather', 'custom')),
    zone_id UUID REFERENCES public.venue_zones(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    target_audience TEXT NOT NULL CHECK (target_audience IN ('organizer', 'security', 'medical', 'attendees_zone', 'attendees_all', 'all')),
    auto_generated BOOLEAN DEFAULT false,
    acknowledged_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 10. GATE SCANS
CREATE TABLE IF NOT EXISTS public.gate_scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    gate_id UUID NOT NULL REFERENCES public.venue_zones(id) ON DELETE CASCADE,
    ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
    scanned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
    scanned_at TIMESTAMPTZ DEFAULT now()
);

-- 11. GUARDIAN DEVICES
CREATE TABLE IF NOT EXISTS public.guardian_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    device_name TEXT,
    device_fingerprint TEXT NOT NULL,
    ble_identifier TEXT,
    paired_wristband_id TEXT,
    guardian_mode_active BOOLEAN DEFAULT false,
    last_known_lat NUMERIC(10,7),
    last_known_lng NUMERIC(10,7),
    last_ping TIMESTAMPTZ,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'stolen', 'recovered', 'deactivated')),
    activated_at TIMESTAMPTZ DEFAULT now()
);

-- 12. CASHLESS WALLETS
CREATE TABLE IF NOT EXISTS public.cashless_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    balance NUMERIC(10,2) DEFAULT 0,
    currency TEXT DEFAULT 'KES',
    mpesa_phone TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, event_id)
);

-- 13. TRANSACTIONS
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES public.cashless_wallets(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    amount NUMERIC(10,2) NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('topup', 'purchase', 'refund')),
    vendor_zone_id UUID REFERENCES public.venue_zones(id) ON DELETE SET NULL,
    description TEXT,
    mpesa_reference TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 14. WAITLIST (Landing Page)
CREATE TABLE IF NOT EXISTS public.waitlist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    company TEXT,
    event_size TEXT,
    message TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_zone_density_reading_query ON public.zone_density_readings (event_id, zone_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_gate_scans_query ON public.gate_scans (event_id, gate_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_event ON public.tickets (event_id, status);
CREATE INDEX IF NOT EXISTS idx_incidents_event ON public.incidents (event_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_event ON public.alerts (event_id, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_guardian_devices_event ON public.guardian_devices (event_id, guardian_mode_active);

-- REALTIME PUBLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE public.gate_scans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.zone_density_readings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.incidents;
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.guardian_devices;
ALTER PUBLICATION supabase_realtime ADD TABLE public.events;

-- ROW LEVEL SECURITY
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zone_density_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashless_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;

-- Public read access policies for events and tickets verification
CREATE POLICY "Public events can be viewed by all" ON public.events FOR SELECT USING (status IN ('published', 'live', 'ended') OR auth.role() = 'authenticated');
CREATE POLICY "Waitlist insert for all" ON public.waitlist FOR INSERT WITH CHECK (true);
CREATE POLICY "Authenticated users view data" ON public.organizations FOR SELECT USING (true);
CREATE POLICY "Full access to events for authenticated" ON public.events FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Full access to venue zones for authenticated" ON public.venue_zones FOR ALL USING (true);
CREATE POLICY "Full access to density readings for authenticated" ON public.zone_density_readings FOR ALL USING (true);
CREATE POLICY "Full access to incidents for authenticated" ON public.incidents FOR ALL USING (true);
CREATE POLICY "Full access to alerts for authenticated" ON public.alerts FOR ALL USING (true);
CREATE POLICY "Security can insert gate scans" ON public.gate_scans FOR INSERT WITH CHECK (true);
CREATE POLICY "Full access to tickets" ON public.tickets FOR ALL USING (true);
CREATE POLICY "Full access to guardian devices" ON public.guardian_devices FOR ALL USING (true);
CREATE POLICY "Full access to cashless wallets" ON public.cashless_wallets FOR ALL USING (true);
CREATE POLICY "Full access to transactions" ON public.transactions FOR ALL USING (true);


-- ======== 20260924000000_event_operations.sql ========
-- Phase 2: the organiser's operational plan, suppliers and proof of readiness.

CREATE TABLE IF NOT EXISTS public.event_tasks (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    workstream TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    due_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'blocked', 'complete')),
    proof_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_suppliers (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    contact_name TEXT,
    contact_phone TEXT,
    agreed_amount NUMERIC(12,2),
    deposit_paid NUMERIC(12,2) DEFAULT 0,
    balance_due NUMERIC(12,2) DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'shortlisted' CHECK (status IN ('shortlisted', 'contracted', 'confirmed', 'on_site', 'cancelled')),
    arrival_window TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_tasks_event_status ON public.event_tasks (event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_suppliers_event_status ON public.event_suppliers (event_id, status);

ALTER TABLE public.event_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Full access to event tasks" ON public.event_tasks FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Full access to event suppliers" ON public.event_suppliers FOR ALL USING (true) WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.event_tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_suppliers;


-- ======== 20260924000001_event_finance.sql ========
-- Phase 3: a shared financial truth for every event.

CREATE TABLE IF NOT EXISTS public.event_budget_lines (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    planned_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    committed_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'committed', 'paid')),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_payments (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    supplier_id TEXT REFERENCES public.event_suppliers(id) ON DELETE SET NULL,
    payee_name TEXT NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    due_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'awaiting_approval', 'due', 'paid', 'overdue')),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_budget_lines_event ON public.event_budget_lines (event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_payments_event ON public.event_payments (event_id, status, due_at);

ALTER TABLE public.event_budget_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Full access to event budget lines" ON public.event_budget_lines FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Full access to event payments" ON public.event_payments FOR ALL USING (true) WITH CHECK (true);


-- ======== 20260925000000_event_access_control.sql ========
-- Phase 5: event-scoped collaboration. These records make it possible to give
-- a person a focused workspace for one event instead of broad organisation access.

CREATE TABLE IF NOT EXISTS public.event_memberships (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    workspace TEXT NOT NULL CHECK (workspace IN ('owner', 'event_control', 'finance', 'production', 'safety', 'gate_ops', 'supplier', 'guest_experience')),
    status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('active', 'invited', 'suspended')),
    scope_label TEXT,
    invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    last_active_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.access_audit_logs (
    id TEXT PRIMARY KEY,
    event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_name TEXT,
    detail TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_access_invites (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    workspace TEXT NOT NULL CHECK (workspace IN ('owner', 'event_control', 'finance', 'production', 'safety', 'gate_ops', 'supplier', 'guest_experience')),
    scope_label TEXT,
    status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'revoked', 'accepted')),
    invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_memberships_event ON public.event_memberships (event_id, status);
CREATE INDEX IF NOT EXISTS idx_access_audit_logs_event ON public.access_audit_logs (event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_access_invites_event ON public.event_access_invites (event_id, status);

ALTER TABLE public.event_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_access_invites ENABLE ROW LEVEL SECURITY;

-- Existing project authentication is being migrated separately. These policies
-- preserve the current application behaviour until identity-backed RLS lands.
CREATE POLICY "Current app access to event memberships" ON public.event_memberships FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Current app access to access audit logs" ON public.access_audit_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Current app access to event access invites" ON public.event_access_invites FOR ALL USING (true) WITH CHECK (true);


-- ======== 20260925000001_event_access_invites.sql ========
-- Completes Phase 5 for projects that already applied the initial access schema.
CREATE TABLE IF NOT EXISTS public.event_access_invites (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    workspace TEXT NOT NULL CHECK (workspace IN ('owner', 'event_control', 'finance', 'production', 'safety', 'gate_ops', 'supplier', 'guest_experience')),
    scope_label TEXT,
    status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'revoked', 'accepted')),
    invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_access_invites_event ON public.event_access_invites (event_id, status);
ALTER TABLE public.event_access_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Current app access to event access invites" ON public.event_access_invites;
CREATE POLICY "Current app access to event access invites" ON public.event_access_invites FOR ALL USING (true) WITH CHECK (true);


-- ======== 20260926000000_execution_control.sql ========
-- Event Flight Control: launch authorisation, command decisions and source health.
-- These records make an event's operational state auditable rather than a collection
-- of dashboard widgets. The current broad policies retain compatibility with the
-- existing app while identity-bound RLS is introduced in the next auth migration.

CREATE TABLE IF NOT EXISTS public.event_readiness_checks (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    area TEXT NOT NULL,
    title TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'pending', 'ready', 'blocked')),
    evidence_note TEXT,
    due_at TIMESTAMPTZ,
    acknowledged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_command_decisions (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    directive TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    audience TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine', 'important', 'critical')),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'acknowledged', 'completed')),
    issued_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_integrations (
    id TEXT PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('ticketing', 'gate_scanning', 'payments', 'messaging')),
    status TEXT NOT NULL DEFAULT 'not_connected' CHECK (status IN ('not_connected', 'connected', 'attention')),
    last_synced_at TIMESTAMPTZ,
    metric_label TEXT,
    metric_value TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_readiness_checks_event ON public.event_readiness_checks(event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_command_decisions_event ON public.event_command_decisions(event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_integrations_event ON public.event_integrations(event_id, kind);

ALTER TABLE public.event_readiness_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_command_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Current app access to readiness checks" ON public.event_readiness_checks FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Current app access to command decisions" ON public.event_command_decisions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Current app access to integrations" ON public.event_integrations FOR ALL USING (true) WITH CHECK (true);


-- ======== 20260926000001_auth_profile_bootstrap.sql ========
-- Production identity bootstrap. Every new Supabase Auth account receives a
-- matching organisation and application profile. Existing seeded users remain
-- untouched and can be linked later by matching email during the pilot rollout.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);

CREATE OR REPLACE FUNCTION public.bootstrap_auth_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  organisation_id UUID;
  display_name TEXT;
  organisation_name TEXT;
BEGIN
  display_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1));
  organisation_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'org_name', ''), display_name || '''s organisation');

  INSERT INTO public.organizations (name, email)
  VALUES (organisation_name, new.email)
  RETURNING id INTO organisation_id;

  INSERT INTO public.users (id, auth_user_id, organization_id, full_name, email, role)
  VALUES (new.id, new.id, organisation_id, display_name, new.email, 'org_admin');
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.bootstrap_auth_profile();

DROP POLICY IF EXISTS "Users can read their own authenticated profile" ON public.users;
CREATE POLICY "Users can read their own authenticated profile"
  ON public.users FOR SELECT
  USING (auth.uid() = auth_user_id);


-- ======== 20261022000000_event_access_hardening.sql ========
-- Phase 5B: identity-bound event access.
--
-- This migration deliberately separates the secure primitives from activation
-- of global RLS. Existing pilot/demo rows may not yet have auth_user_id links;
-- turning the old broad policies off before the event owner has linked their
-- account would lock the organiser out. Run `activate_event_access_hardening()`
-- only after at least one real owner has accepted an event invitation.

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_event_workspace(p_event_id UUID, p_workspaces TEXT[] DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.event_memberships membership
    WHERE membership.event_id = p_event_id
      AND membership.user_id = public.current_app_user_id()
      AND membership.status = 'active'
      AND (p_workspaces IS NULL OR membership.workspace = ANY(p_workspaces))
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_event_access(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_event_workspace(p_event_id, ARRAY['owner', 'event_control']);
$$;

CREATE OR REPLACE FUNCTION public.accept_my_event_access_invites()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  app_user UUID;
  app_email TEXT;
  invitation RECORD;
  accepted_count INTEGER := 0;
BEGIN
  app_user := public.current_app_user_id();
  IF app_user IS NULL THEN
    RAISE EXCEPTION 'Authenticated Antigravity profile required';
  END IF;

  SELECT email INTO app_email FROM public.users WHERE id = app_user;

  FOR invitation IN
    SELECT * FROM public.event_access_invites
    WHERE status = 'invited' AND lower(email) = lower(app_email)
  LOOP
    INSERT INTO public.event_memberships (
      id, event_id, user_id, workspace, status, scope_label, invited_by, last_active_at
    ) VALUES (
      'member_' || replace(gen_random_uuid()::text, '-', ''), invitation.event_id, app_user,
      invitation.workspace, 'active', invitation.scope_label, invitation.invited_by, now()
    ) ON CONFLICT (event_id, user_id) DO UPDATE SET
      workspace = EXCLUDED.workspace,
      status = 'active',
      scope_label = EXCLUDED.scope_label,
      last_active_at = now(),
      updated_at = now();

    UPDATE public.event_access_invites SET status = 'accepted' WHERE id = invitation.id;
    INSERT INTO public.access_audit_logs (id, event_id, actor_id, action, target_name, detail)
    VALUES (
      'audit_' || replace(gen_random_uuid()::text, '-', ''), invitation.event_id, app_user,
      'Access invitation accepted', app_email, invitation.workspace || COALESCE(' · ' || invitation.scope_label, '')
    );
    accepted_count := accepted_count + 1;
  END LOOP;
  RETURN accepted_count;
END;
$$;

-- These policies are created but are not enabled until the owner has an Auth
-- profile. They make each sensitive workspace event-scoped, not organisation-wide.
CREATE OR REPLACE FUNCTION public.activate_event_access_hardening()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.event_memberships m
    JOIN public.users u ON u.id = m.user_id
    WHERE m.workspace = 'owner' AND m.status = 'active' AND u.auth_user_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Link and activate at least one event owner before enabling strict access';
  END IF;

  DROP POLICY IF EXISTS "Current app access to event memberships" ON public.event_memberships;
  DROP POLICY IF EXISTS "Current app access to event access invites" ON public.event_access_invites;
  DROP POLICY IF EXISTS "Current app access to access audit logs" ON public.access_audit_logs;

  CREATE POLICY "Members view their event membership" ON public.event_memberships FOR SELECT
    USING (user_id = public.current_app_user_id() OR public.can_manage_event_access(event_id));
  CREATE POLICY "Event controllers manage memberships" ON public.event_memberships FOR ALL
    USING (public.can_manage_event_access(event_id)) WITH CHECK (public.can_manage_event_access(event_id));

  CREATE POLICY "Event controllers view invitations" ON public.event_access_invites FOR SELECT
    USING (public.can_manage_event_access(event_id));
  CREATE POLICY "Event controllers manage invitations" ON public.event_access_invites FOR ALL
    USING (public.can_manage_event_access(event_id)) WITH CHECK (public.can_manage_event_access(event_id));

  CREATE POLICY "Authorised event users view audit trail" ON public.access_audit_logs FOR SELECT
    USING (public.can_manage_event_access(event_id));
  CREATE POLICY "Authorised event users write audit trail" ON public.access_audit_logs FOR INSERT
    WITH CHECK (public.has_event_workspace(event_id));
END;
$$;

REVOKE ALL ON FUNCTION public.current_app_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_event_workspace(UUID, TEXT[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_manage_event_access(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_my_event_access_invites() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.activate_event_access_hardening() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_event_workspace(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_event_access(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_my_event_access_invites() TO authenticated;


-- ======== 20261214000000_security_lockdown.sql ========
-- ==========================================================================
-- SECURITY LOCKDOWN
--
-- Replaces every "USING (true)" policy with identity-bound row level security.
-- Before this migration anyone holding the public anon key could read and
-- rewrite tickets, wallets, payments and incidents.
--
-- Access model
--   * Organisation staff (super_admin / org_admin / event_manager) see and
--     manage everything that belongs to their own organisation.
--   * Field staff (security / medical) of the organisation can operate live
--     events: scan, report and update incidents, raise alerts.
--   * Event workspace members (event_memberships) get exactly the slice
--     their workspace grants, for that one event.
--   * Attendees see published events, their own tickets, wallet and
--     transactions, and safety alerts for events they hold a ticket to.
--   * Money and tickets are never written by the browser. Tickets are minted
--     by the M-Pesa callback (service role) or issued by event managers;
--     scans and cashless purchases go through SECURITY DEFINER functions
--     that check authorisation and run atomically.
-- ==========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- --------------------------------------------------------------------------
-- 0. Private schema for server-only secrets (not exposed through the API)
-- --------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS private.app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
INSERT INTO private.app_secrets (name, value)
VALUES ('ticket_signing_key', encode(sha256(gen_random_uuid()::text::bytea || gen_random_uuid()::text::bytea || clock_timestamp()::text::bytea), 'hex'))
ON CONFLICT (name) DO NOTHING;

-- --------------------------------------------------------------------------
-- 1. Drop every existing policy on public tables (all of them were open)
-- --------------------------------------------------------------------------
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.activate_event_access_hardening();

-- Make sure RLS is on everywhere it matters.
ALTER TABLE public.organizations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_zones            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zone_density_readings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_scans             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_devices       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashless_wallets       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tasks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_suppliers        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_budget_lines     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_payments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_memberships      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_audit_logs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_access_invites   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_readiness_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_command_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_integrations     ENABLE ROW LEVEL SECURITY;

-- --------------------------------------------------------------------------
-- 2. Identity helpers (SECURITY DEFINER so policies don't recurse)
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_app_org_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organization_id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Organisation staff who run events for p_org.
CREATE OR REPLACE FUNCTION public.is_org_manager(p_org UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_org IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.auth_user_id = auth.uid()
      AND u.organization_id = p_org
      AND u.role IN ('super_admin', 'org_admin', 'event_manager')
  );
$$;

-- Organisation administrators (billing, team, finance).
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_org IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.auth_user_id = auth.uid()
      AND u.organization_id = p_org
      AND u.role IN ('super_admin', 'org_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.event_org_id(p_event UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organization_id FROM public.events WHERE id = p_event;
$$;

CREATE OR REPLACE FUNCTION public.has_event_workspace(p_event_id UUID, p_workspaces TEXT[] DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.event_memberships m
    WHERE m.event_id = p_event_id
      AND m.user_id = public.current_app_user_id()
      AND m.status = 'active'
      AND (p_workspaces IS NULL OR m.workspace = ANY(p_workspaces))
  );
$$;

-- Can see the event's back office at all.
CREATE OR REPLACE FUNCTION public.can_view_event(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_org_manager(public.event_org_id(p_event))
      OR public.has_event_workspace(p_event)
      OR EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_user_id = auth.uid()
          AND u.role IN ('security', 'medical')
          AND u.organization_id = public.event_org_id(p_event)
      );
$$;

-- Can run the event on the ground (scan, incidents, alerts, density).
CREATE OR REPLACE FUNCTION public.can_operate_event(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_org_manager(public.event_org_id(p_event))
      OR public.has_event_workspace(p_event, ARRAY['owner', 'event_control', 'safety', 'gate_ops'])
      OR EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_user_id = auth.uid()
          AND u.role IN ('security', 'medical')
          AND u.organization_id = public.event_org_id(p_event)
      );
$$;

-- Can change the event itself, its plan and who has access.
CREATE OR REPLACE FUNCTION public.can_manage_event(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_org_manager(public.event_org_id(p_event))
      OR public.has_event_workspace(p_event, ARRAY['owner', 'event_control']);
$$;

CREATE OR REPLACE FUNCTION public.can_manage_event_access(p_event_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_event(p_event_id);
$$;

CREATE OR REPLACE FUNCTION public.can_finance_event(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_org_manager(public.event_org_id(p_event))
      OR public.has_event_workspace(p_event, ARRAY['owner', 'finance']);
$$;

CREATE OR REPLACE FUNCTION public.can_plan_event(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_event(p_event)
      OR public.has_event_workspace(p_event, ARRAY['production', 'safety']);
$$;

CREATE OR REPLACE FUNCTION public.holds_ticket(p_event UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tickets t
    WHERE t.event_id = p_event
      AND t.attendee_id = public.current_app_user_id()
      AND t.status IN ('valid', 'scanned')
  );
$$;

-- Lock helper functions down to signed-in users.
DO $$
DECLARE fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'current_app_user_id()', 'current_app_org_id()', 'current_app_role()',
    'is_org_manager(uuid)', 'is_org_admin(uuid)', 'event_org_id(uuid)',
    'has_event_workspace(uuid, text[])', 'can_view_event(uuid)', 'can_operate_event(uuid)',
    'can_manage_event(uuid)', 'can_manage_event_access(uuid)', 'can_finance_event(uuid)',
    'can_plan_event(uuid)', 'holds_ticket(uuid)'
  ] LOOP
    -- anon may evaluate them inside policies; they simply return false/NULL
    -- when there is no signed-in user.
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO anon, authenticated', fn);
  END LOOP;
END $$;

-- --------------------------------------------------------------------------
-- 3. Organisations & people
-- --------------------------------------------------------------------------
CREATE POLICY "Members read their organisation" ON public.organizations FOR SELECT TO authenticated
  USING (id = public.current_app_org_id());
CREATE POLICY "Admins update their organisation" ON public.organizations FOR UPDATE TO authenticated
  USING (public.is_org_admin(id)) WITH CHECK (public.is_org_admin(id));

CREATE POLICY "People read themselves and their organisation" ON public.users FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR (organization_id IS NOT NULL AND organization_id = public.current_app_org_id()
        AND public.current_app_role() IN ('super_admin', 'org_admin', 'event_manager', 'security', 'medical'))
  );
CREATE POLICY "People update their own profile" ON public.users FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());
CREATE POLICY "Admins update people in their organisation" ON public.users FOR UPDATE TO authenticated
  USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- Nobody may promote themselves or hop organisations from the browser.
CREATE OR REPLACE FUNCTION public.guard_user_privileges()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW; -- service role / SQL editor
  END IF;
  IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
    RAISE EXCEPTION 'auth link cannot be changed';
  END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'organisation cannot be changed from the app';
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT public.is_org_admin(OLD.organization_id) OR OLD.auth_user_id = auth.uid() THEN
      RAISE EXCEPTION 'only an organisation admin can change someone else''s role';
    END IF;
    IF NEW.role = 'super_admin' AND public.current_app_role() <> 'super_admin' THEN
      RAISE EXCEPTION 'only a super admin can grant super admin';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_user_privileges ON public.users;
CREATE TRIGGER guard_user_privileges BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_privileges();

-- Attendees who sign up from the guest app get an attendee profile with no
-- organisation; organisers keep getting their own organisation.
CREATE OR REPLACE FUNCTION public.bootstrap_auth_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  organisation_id UUID;
  display_name TEXT;
  organisation_name TEXT;
  account_type TEXT;
BEGIN
  display_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1));
  account_type := COALESCE(new.raw_user_meta_data ->> 'account_type', 'organiser');

  IF account_type = 'attendee' THEN
    INSERT INTO public.users (id, auth_user_id, organization_id, full_name, email, phone, role)
    VALUES (new.id, new.id, NULL, display_name, new.email, new.raw_user_meta_data ->> 'phone', 'attendee');
    RETURN new;
  END IF;

  organisation_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'org_name', ''), display_name || '''s organisation');
  INSERT INTO public.organizations (name, email) VALUES (organisation_name, new.email)
  RETURNING id INTO organisation_id;
  INSERT INTO public.users (id, auth_user_id, organization_id, full_name, email, role)
  VALUES (new.id, new.id, organisation_id, display_name, new.email, 'org_admin');
  RETURN new;
END $$;

-- --------------------------------------------------------------------------
-- 4. Venues, zones, events
-- --------------------------------------------------------------------------
-- Venue layouts are public information (needed for the attendee exit map).
CREATE POLICY "Anyone reads venues" ON public.venues FOR SELECT USING (true);
CREATE POLICY "Managers write venues" ON public.venues FOR INSERT TO authenticated
  WITH CHECK (public.is_org_manager(organization_id));
CREATE POLICY "Managers update venues" ON public.venues FOR UPDATE TO authenticated
  USING (public.is_org_manager(organization_id)) WITH CHECK (public.is_org_manager(organization_id));
CREATE POLICY "Managers delete venues" ON public.venues FOR DELETE TO authenticated
  USING (public.is_org_manager(organization_id));

CREATE POLICY "Anyone reads venue zones" ON public.venue_zones FOR SELECT USING (true);
CREATE POLICY "Managers write venue zones" ON public.venue_zones FOR ALL TO authenticated
  USING (public.is_org_manager((SELECT organization_id FROM public.venues v WHERE v.id = venue_id)))
  WITH CHECK (public.is_org_manager((SELECT organization_id FROM public.venues v WHERE v.id = venue_id)));

CREATE POLICY "Public events are visible" ON public.events FOR SELECT
  USING (status IN ('published', 'live', 'ended'));
CREATE POLICY "Event staff see their events" ON public.events FOR SELECT TO authenticated
  USING (public.can_view_event(id));
CREATE POLICY "Managers create events" ON public.events FOR INSERT TO authenticated
  WITH CHECK (public.is_org_manager(organization_id));
CREATE POLICY "Managers update events" ON public.events FOR UPDATE TO authenticated
  USING (public.can_manage_event(id)) WITH CHECK (public.is_org_manager(organization_id) OR public.can_manage_event(id));
CREATE POLICY "Managers delete events" ON public.events FOR DELETE TO authenticated
  USING (public.is_org_manager(organization_id));

-- --------------------------------------------------------------------------
-- 5. Tickets: signed server-side, scanned atomically
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ticket_signature(p_ticket UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = private, public, extensions AS $$
  SELECT encode(hmac(p_ticket::text, (SELECT value FROM private.app_secrets WHERE name = 'ticket_signing_key'), 'sha256'), 'hex');
$$;
REVOKE ALL ON FUNCTION private.ticket_signature(UUID) FROM PUBLIC;

-- The QR signature is always computed here; a client can never choose it.
CREATE OR REPLACE FUNCTION public.sign_ticket()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private AS $$
BEGIN
  IF NEW.id IS NULL THEN NEW.id := gen_random_uuid(); END IF;
  IF TG_OP = 'INSERT' OR NEW.id IS DISTINCT FROM OLD.id OR NEW.qr_code_hash IS DISTINCT FROM OLD.qr_code_hash THEN
    NEW.qr_code_hash := private.ticket_signature(NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sign_ticket ON public.tickets;
CREATE TRIGGER sign_ticket BEFORE INSERT OR UPDATE ON public.tickets
  FOR EACH ROW EXECUTE FUNCTION public.sign_ticket();

-- Re-sign every existing ticket so old, forgeable hashes stop working.
UPDATE public.tickets SET qr_code_hash = private.ticket_signature(id);

CREATE POLICY "Attendees read their own tickets" ON public.tickets FOR SELECT TO authenticated
  USING (attendee_id = public.current_app_user_id());
CREATE POLICY "Event staff read event tickets" ON public.tickets FOR SELECT TO authenticated
  USING (public.can_view_event(event_id));
-- Managers may issue complimentary / door tickets and revoke or refund.
CREATE POLICY "Managers issue tickets" ON public.tickets FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id) AND status = 'valid');
CREATE POLICY "Managers revoke tickets" ON public.tickets FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id) AND status IN ('valid', 'revoked', 'refunded', 'transferred'));

-- Gate scan: verifies the signature, the scanner's authority, capacity and
-- single use, in one transaction. Two gates can never admit the same ticket.
CREATE OR REPLACE FUNCTION public.scan_ticket(
  p_ticket_id UUID,
  p_signature TEXT,
  p_gate_id UUID,
  p_direction TEXT DEFAULT 'in'
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private AS $$
DECLARE
  t public.tickets%ROWTYPE;
  e public.events%ROWTYPE;
  staff UUID := public.current_app_user_id();
  stop_at NUMERIC;
  updated INT;
  gate_ok BOOLEAN;
BEGIN
  IF p_direction NOT IN ('in', 'out') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'bad_request', 'message', 'Direction must be in or out.');
  END IF;

  SELECT * INTO t FROM public.tickets WHERE id = p_ticket_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found', 'message', 'Ticket not found.');
  END IF;

  IF NOT public.can_operate_event(t.event_id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'forbidden', 'message', 'This device is not authorised to scan for this event.');
  END IF;

  IF p_signature IS NULL OR p_signature <> private.ticket_signature(t.id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_hash', 'message', 'QR signature invalid. Possible counterfeit.');
  END IF;

  SELECT * INTO e FROM public.events WHERE id = t.event_id;
  IF e.status NOT IN ('published', 'live') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'event_closed', 'message', 'This event is not open for entry.');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.venue_zones z WHERE z.id = p_gate_id AND z.venue_id = e.venue_id) INTO gate_ok;
  IF NOT gate_ok THEN
    RETURN jsonb_build_object('success', false, 'reason', 'wrong_gate', 'message', 'Gate does not belong to this venue.');
  END IF;

  IF t.status IN ('revoked', 'refunded', 'transferred') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked', 'message', format('Ticket is %s. Entry denied.', t.status));
  END IF;

  IF p_direction = 'in' AND t.status = 'scanned' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'already_scanned',
      'message', format('Already used at %s. Duplicate entry blocked.', COALESCE(to_char(t.scanned_at AT TIME ZONE 'Africa/Nairobi', 'HH24:MI'), 'another gate')));
  END IF;

  IF p_direction = 'in' THEN
    stop_at := COALESCE((e.safety_config ->> 'capacity_stop_at')::NUMERIC, 0.98);
    IF e.max_capacity > 0 AND COALESCE(e.current_attendance, 0) >= floor(e.max_capacity * stop_at) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'capacity_locked',
        'message', 'Venue at safe capacity. Hold entry until people leave.');
    END IF;

    UPDATE public.tickets
       SET status = 'scanned', scanned_at = now(), scanned_by = staff, gate_id = p_gate_id
     WHERE id = t.id AND status = 'valid';
    GET DIAGNOSTICS updated = ROW_COUNT;
    IF updated = 0 THEN
      RETURN jsonb_build_object('success', false, 'reason', 'already_scanned',
        'message', format('Already used at %s. Duplicate entry blocked.', COALESCE(to_char(t.scanned_at AT TIME ZONE 'Africa/Nairobi', 'HH24:MI'), 'another gate just now')));
    END IF;
    UPDATE public.events SET current_attendance = COALESCE(current_attendance, 0) + 1 WHERE id = e.id;
  ELSE
    UPDATE public.tickets SET status = 'valid', scanned_at = NULL, gate_id = p_gate_id
     WHERE id = t.id AND status = 'scanned';
    GET DIAGNOSTICS updated = ROW_COUNT;
    IF updated = 0 THEN
      RETURN jsonb_build_object('success', false, 'reason', 'not_inside', 'message', 'Ticket is not checked in.');
    END IF;
    UPDATE public.events SET current_attendance = GREATEST(COALESCE(current_attendance, 0) - 1, 0) WHERE id = e.id;
  END IF;

  INSERT INTO public.gate_scans (event_id, gate_id, ticket_id, scanned_by, direction)
  VALUES (e.id, p_gate_id, t.id, staff, p_direction);

  RETURN jsonb_build_object(
    'success', true,
    'reason', CASE WHEN p_direction = 'in' THEN 'admitted' ELSE 'exited' END,
    'message', CASE WHEN p_direction = 'in' THEN format('Welcome. %s pass verified.', t.tier) ELSE 'Exit recorded.' END,
    'tier', t.tier,
    'attendance', (SELECT current_attendance FROM public.events WHERE id = e.id)
  );
END $$;
REVOKE ALL ON FUNCTION public.scan_ticket(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scan_ticket(UUID, TEXT, UUID, TEXT) TO authenticated;

-- Free (KES 0) tiers can be claimed without M-Pesa; paid tiers cannot.
CREATE OR REPLACE FUNCTION public.claim_free_ticket(p_event_id UUID, p_tier TEXT)
RETURNS public.tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := public.current_app_user_id();
  e public.events%ROWTYPE;
  tier_price NUMERIC;
  result public.tickets%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in to claim a ticket'; END IF;
  SELECT * INTO e FROM public.events WHERE id = p_event_id AND status IN ('published', 'live');
  IF NOT FOUND THEN RAISE EXCEPTION 'Event is not on sale'; END IF;
  SELECT (tier ->> 'price')::NUMERIC INTO tier_price
    FROM jsonb_array_elements(COALESCE(e.ticket_tiers, '[]'::jsonb)) tier
   WHERE tier ->> 'name' = p_tier LIMIT 1;
  IF tier_price IS NULL OR tier_price > 0 THEN
    RAISE EXCEPTION 'This tier must be paid for with M-Pesa';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tickets WHERE event_id = p_event_id AND attendee_id = me AND status IN ('valid', 'scanned')) THEN
    RAISE EXCEPTION 'You already hold a ticket for this event';
  END IF;
  INSERT INTO public.tickets (event_id, attendee_id, tier, price, qr_code_hash)
  VALUES (p_event_id, me, p_tier, 0, 'pending') RETURNING * INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.claim_free_ticket(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_free_ticket(UUID, TEXT) TO authenticated;

CREATE POLICY "Event staff read gate scans" ON public.gate_scans FOR SELECT TO authenticated
  USING (public.can_view_event(event_id));
-- No insert policy: gate scans are written only by scan_ticket().

-- --------------------------------------------------------------------------
-- 6. Payments: M-Pesa intents, wallets, transactions
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('ticket', 'wallet_topup')),
  tier TEXT,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  phone TEXT NOT NULL,
  checkout_request_id TEXT UNIQUE,
  merchant_request_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  mpesa_receipt TEXT UNIQUE,
  result_desc TEXT,
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payment_intents_user ON public.payment_intents (user_id, created_at DESC);
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People read their own payment intents" ON public.payment_intents FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id());
CREATE POLICY "Finance reads event payment intents" ON public.payment_intents FOR SELECT TO authenticated
  USING (public.can_finance_event(event_id));
-- Written only by the mpesa-stk-push / process-mpesa-callback edge functions.

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_intents;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Prevent the same receipt being credited twice.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_transactions_mpesa_reference
  ON public.transactions (mpesa_reference) WHERE mpesa_reference IS NOT NULL;

CREATE POLICY "Holders read their wallet" ON public.cashless_wallets FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id());
CREATE POLICY "Finance reads event wallets" ON public.cashless_wallets FOR SELECT TO authenticated
  USING (public.can_finance_event(event_id));
-- Wallet rows are created / credited by the M-Pesa callback and debited by wallet_purchase().

CREATE POLICY "Holders read their transactions" ON public.transactions FOR SELECT TO authenticated
  USING (wallet_id IN (SELECT id FROM public.cashless_wallets WHERE user_id = public.current_app_user_id()));
CREATE POLICY "Finance reads event transactions" ON public.transactions FOR SELECT TO authenticated
  USING (public.can_finance_event(event_id));

CREATE OR REPLACE FUNCTION public.wallet_purchase(
  p_event_id UUID, p_amount NUMERIC, p_description TEXT, p_vendor_zone_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := public.current_app_user_id();
  w public.cashless_wallets%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000 THEN RAISE EXCEPTION 'Invalid amount'; END IF;

  UPDATE public.cashless_wallets
     SET balance = balance - p_amount, updated_at = now()
   WHERE user_id = me AND event_id = p_event_id AND balance >= p_amount
  RETURNING * INTO w;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'insufficient_funds');
  END IF;

  INSERT INTO public.transactions (wallet_id, event_id, amount, transaction_type, vendor_zone_id, description)
  VALUES (w.id, p_event_id, p_amount, 'purchase', p_vendor_zone_id, left(COALESCE(p_description, 'Purchase'), 140));

  RETURN jsonb_build_object('success', true, 'balance', w.balance);
END $$;
REVOKE ALL ON FUNCTION public.wallet_purchase(UUID, NUMERIC, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wallet_purchase(UUID, NUMERIC, TEXT, UUID) TO authenticated;

-- --------------------------------------------------------------------------
-- 7. Live safety: density, incidents, alerts, guardian devices
-- --------------------------------------------------------------------------
CREATE POLICY "Live density is visible to attendees and staff" ON public.zone_density_readings FOR SELECT
  USING ((SELECT status FROM public.events ev WHERE ev.id = event_id) = 'live' OR public.can_view_event(event_id));
CREATE POLICY "Operators record density" ON public.zone_density_readings FOR INSERT TO authenticated
  WITH CHECK (public.can_operate_event(event_id));

CREATE POLICY "Staff read incidents" ON public.incidents FOR SELECT TO authenticated
  USING (public.can_view_event(event_id) OR reported_by = public.current_app_user_id());
CREATE POLICY "Staff and ticket holders report incidents" ON public.incidents FOR INSERT TO authenticated
  WITH CHECK (
    public.can_operate_event(event_id)
    OR (public.holds_ticket(event_id) AND reported_by = public.current_app_user_id())
  );
CREATE POLICY "Operators update incidents" ON public.incidents FOR UPDATE TO authenticated
  USING (public.can_operate_event(event_id)) WITH CHECK (public.can_operate_event(event_id));

CREATE POLICY "Staff read alerts" ON public.alerts FOR SELECT TO authenticated
  USING (public.can_view_event(event_id));
CREATE POLICY "Ticket holders read public alerts" ON public.alerts FOR SELECT TO authenticated
  USING (target_audience IN ('attendees_all', 'attendees_zone', 'all') AND public.holds_ticket(event_id));
CREATE POLICY "Operators raise alerts" ON public.alerts FOR INSERT TO authenticated
  WITH CHECK (public.can_operate_event(event_id));
CREATE POLICY "Operators acknowledge alerts" ON public.alerts FOR UPDATE TO authenticated
  USING (public.can_operate_event(event_id)) WITH CHECK (public.can_operate_event(event_id));

CREATE POLICY "Owners manage their guardian device" ON public.guardian_devices FOR ALL TO authenticated
  USING (user_id = public.current_app_user_id()) WITH CHECK (user_id = public.current_app_user_id());
CREATE POLICY "Operators see guardian devices" ON public.guardian_devices FOR SELECT TO authenticated
  USING (public.can_operate_event(event_id));

-- --------------------------------------------------------------------------
-- 8. Landing page waitlist: insert only, sane sizes, never readable
-- --------------------------------------------------------------------------
CREATE POLICY "Anyone joins the waitlist" ON public.waitlist FOR INSERT
  WITH CHECK (
    length(full_name) BETWEEN 1 AND 120
    AND length(email) BETWEEN 3 AND 254
    AND COALESCE(length(company), 0) <= 160
    AND COALESCE(length(message), 0) <= 2000
  );

-- --------------------------------------------------------------------------
-- 9. Planning, finance and access workspaces
-- --------------------------------------------------------------------------
CREATE POLICY "Event staff read tasks" ON public.event_tasks FOR SELECT TO authenticated USING (public.can_view_event(event_id));
CREATE POLICY "Planners write tasks" ON public.event_tasks FOR ALL TO authenticated
  USING (public.can_plan_event(event_id)) WITH CHECK (public.can_plan_event(event_id));

CREATE POLICY "Event staff read suppliers" ON public.event_suppliers FOR SELECT TO authenticated USING (public.can_view_event(event_id));
CREATE POLICY "Planners write suppliers" ON public.event_suppliers FOR ALL TO authenticated
  USING (public.can_plan_event(event_id) OR public.can_finance_event(event_id))
  WITH CHECK (public.can_plan_event(event_id) OR public.can_finance_event(event_id));

CREATE POLICY "Finance reads budget" ON public.event_budget_lines FOR SELECT TO authenticated USING (public.can_finance_event(event_id));
CREATE POLICY "Finance writes budget" ON public.event_budget_lines FOR ALL TO authenticated
  USING (public.can_finance_event(event_id)) WITH CHECK (public.can_finance_event(event_id));

CREATE POLICY "Finance reads payments" ON public.event_payments FOR SELECT TO authenticated USING (public.can_finance_event(event_id));
CREATE POLICY "Finance writes payments" ON public.event_payments FOR ALL TO authenticated
  USING (public.can_finance_event(event_id)) WITH CHECK (public.can_finance_event(event_id));

CREATE POLICY "Event staff read readiness" ON public.event_readiness_checks FOR SELECT TO authenticated USING (public.can_view_event(event_id));
CREATE POLICY "Planners write readiness" ON public.event_readiness_checks FOR ALL TO authenticated
  USING (public.can_plan_event(event_id)) WITH CHECK (public.can_plan_event(event_id));

CREATE POLICY "Event staff read decisions" ON public.event_command_decisions FOR SELECT TO authenticated USING (public.can_view_event(event_id));
CREATE POLICY "Operators write decisions" ON public.event_command_decisions FOR ALL TO authenticated
  USING (public.can_operate_event(event_id)) WITH CHECK (public.can_operate_event(event_id));

CREATE POLICY "Event staff read integrations" ON public.event_integrations FOR SELECT TO authenticated USING (public.can_view_event(event_id));
CREATE POLICY "Managers write integrations" ON public.event_integrations FOR ALL TO authenticated
  USING (public.can_manage_event(event_id)) WITH CHECK (public.can_manage_event(event_id));

CREATE POLICY "Members view their event membership" ON public.event_memberships FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id() OR public.can_manage_event(event_id));
CREATE POLICY "Event controllers manage memberships" ON public.event_memberships FOR ALL TO authenticated
  USING (public.can_manage_event(event_id)) WITH CHECK (public.can_manage_event(event_id));

CREATE POLICY "Event controllers view invitations" ON public.event_access_invites FOR SELECT TO authenticated
  USING (public.can_manage_event(event_id));
CREATE POLICY "Event controllers manage invitations" ON public.event_access_invites FOR ALL TO authenticated
  USING (public.can_manage_event(event_id)) WITH CHECK (public.can_manage_event(event_id));

CREATE POLICY "Controllers view audit trail" ON public.access_audit_logs FOR SELECT TO authenticated
  USING (public.can_manage_event(event_id));
CREATE POLICY "Event staff write audit trail" ON public.access_audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.can_view_event(event_id) AND actor_id = public.current_app_user_id());

-- --------------------------------------------------------------------------
-- 10. Invitations are only honoured for a confirmed email address
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_my_event_access_invites()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  app_user UUID := public.current_app_user_id();
  app_email TEXT;
  invitation RECORD;
  accepted_count INTEGER := 0;
BEGIN
  IF app_user IS NULL THEN
    RAISE EXCEPTION 'Authenticated Antigravity profile required';
  END IF;
  SELECT email INTO app_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF app_email IS NULL THEN
    RETURN 0;
  END IF;

  FOR invitation IN
    SELECT * FROM public.event_access_invites
    WHERE status = 'invited' AND lower(email) = lower(app_email)
  LOOP
    INSERT INTO public.event_memberships (id, event_id, user_id, workspace, status, scope_label, invited_by, last_active_at)
    VALUES ('member_' || replace(gen_random_uuid()::text, '-', ''), invitation.event_id, app_user,
            invitation.workspace, 'active', invitation.scope_label, invitation.invited_by, now())
    ON CONFLICT (event_id, user_id) DO UPDATE SET
      workspace = EXCLUDED.workspace, status = 'active', scope_label = EXCLUDED.scope_label,
      last_active_at = now(), updated_at = now();
    UPDATE public.event_access_invites SET status = 'accepted' WHERE id = invitation.id;
    INSERT INTO public.access_audit_logs (id, event_id, actor_id, action, target_name, detail)
    VALUES ('audit_' || replace(gen_random_uuid()::text, '-', ''), invitation.event_id, app_user,
            'Access invitation accepted', app_email, invitation.workspace || COALESCE(' · ' || invitation.scope_label, ''));
    accepted_count := accepted_count + 1;
  END LOOP;
  RETURN accepted_count;
END $$;
REVOKE ALL ON FUNCTION public.accept_my_event_access_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_my_event_access_invites() TO authenticated;


-- ======== 20261214000100_mpesa_settlement.sql ========
-- ==========================================================================
-- M-PESA SETTLEMENT
--
-- The mpesa-stk-push edge function creates a payment_intent with the price
-- taken from the database (never from the browser). Safaricom's callback is
-- settled here, atomically and idempotently: one receipt = one ticket or one
-- wallet credit, and an underpayment is never honoured.
-- Only the service role (edge functions) may call these.
-- ==========================================================================

-- Server-side price lookup for a tier, plus how many are still available
-- (counting tickets already issued and payments in flight).
CREATE OR REPLACE FUNCTION public.ticket_tier_quote(p_event_id UUID, p_tier TEXT)
RETURNS TABLE (price NUMERIC, remaining INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (tier ->> 'price')::NUMERIC AS price,
         CASE WHEN tier ? 'quantity' THEN
           (tier ->> 'quantity')::INT
           - (SELECT count(*) FROM public.tickets t
               WHERE t.event_id = p_event_id AND t.tier = p_tier AND t.status IN ('valid', 'scanned'))::INT
           - (SELECT count(*) FROM public.payment_intents pi
               WHERE pi.event_id = p_event_id AND pi.tier = p_tier AND pi.purpose = 'ticket'
                 AND pi.status = 'pending' AND pi.created_at > now() - interval '3 minutes')::INT
         ELSE 2147483647 END AS remaining
  FROM public.events e, jsonb_array_elements(COALESCE(e.ticket_tiers, '[]'::jsonb)) tier
  WHERE e.id = p_event_id AND e.status IN ('published', 'live') AND tier ->> 'name' = p_tier
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.complete_payment_intent(
  p_checkout_id TEXT,
  p_success BOOLEAN,
  p_receipt TEXT,
  p_amount NUMERIC,
  p_phone TEXT,
  p_result_desc TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  intent public.payment_intents%ROWTYPE;
  new_ticket UUID;
  wallet UUID;
BEGIN
  SELECT * INTO intent FROM public.payment_intents
   WHERE checkout_request_id = p_checkout_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unknown_checkout');
  END IF;
  IF intent.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', intent.status);
  END IF;

  IF NOT p_success THEN
    UPDATE public.payment_intents
       SET status = CASE WHEN p_result_desc ILIKE '%cancel%' THEN 'cancelled' ELSE 'failed' END,
           result_desc = left(p_result_desc, 300), completed_at = now()
     WHERE id = intent.id;
    RETURN jsonb_build_object('ok', true, 'status', 'failed');
  END IF;

  IF p_amount IS NULL OR p_amount < intent.amount THEN
    UPDATE public.payment_intents
       SET status = 'failed', mpesa_receipt = p_receipt,
           result_desc = format('Amount mismatch: paid %s, expected %s', p_amount, intent.amount),
           completed_at = now()
     WHERE id = intent.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'amount_mismatch');
  END IF;

  IF intent.purpose = 'ticket' THEN
    INSERT INTO public.tickets (event_id, attendee_id, tier, price, qr_code_hash, mpesa_transaction_id)
    VALUES (intent.event_id, intent.user_id, intent.tier, intent.amount, 'pending', p_receipt)
    RETURNING id INTO new_ticket;
  ELSE
    INSERT INTO public.cashless_wallets (user_id, event_id, balance, mpesa_phone)
    VALUES (intent.user_id, intent.event_id, intent.amount, p_phone)
    ON CONFLICT (user_id, event_id) DO UPDATE
      SET balance = public.cashless_wallets.balance + EXCLUDED.balance, updated_at = now()
    RETURNING id INTO wallet;
    INSERT INTO public.transactions (wallet_id, event_id, amount, transaction_type, description, mpesa_reference)
    VALUES (wallet, intent.event_id, intent.amount, 'topup', 'M-Pesa top-up', p_receipt);
  END IF;

  UPDATE public.payment_intents
     SET status = 'paid', mpesa_receipt = p_receipt, ticket_id = new_ticket,
         result_desc = left(p_result_desc, 300), completed_at = now()
   WHERE id = intent.id;

  RETURN jsonb_build_object('ok', true, 'status', 'paid', 'ticket_id', new_ticket, 'wallet_id', wallet);
END $$;

REVOKE ALL ON FUNCTION public.ticket_tier_quote(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_payment_intent(TEXT, BOOLEAN, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ticket_tier_quote(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_payment_intent(TEXT, BOOLEAN, TEXT, NUMERIC, TEXT, TEXT) TO service_role;


-- ======== 20261214000200_real_crowd_density.sql ========
-- ==========================================================================
-- REAL CROWD DENSITY
--
-- Replaces simulated density with measured inputs:
--   * Gate scans  -> venue occupancy (events.current_attendance, kept by
--                    scan_ticket) and per-gate flow rates (gate_flow()).
--   * Stewards    -> zone headcounts from the field app
--                    (record_zone_headcount()); later camera / sensor feeds
--                    call the same function with source 'camera' / 'ble_mesh'.
-- Density = people / usable floor area. Warnings and critical alerts are raised
-- by the database itself, de-duplicated, so a control room sees one clear alert
-- per zone instead of a flood.
-- ==========================================================================

-- Usable standing area per zone. When unknown we assume the zone's design
-- capacity was set at ~2 people/m² (comfortable standing), i.e. area = capacity / 2.
ALTER TABLE public.venue_zones ADD COLUMN IF NOT EXISTS area_sqm NUMERIC(10,2);

-- Readings can now exceed 9.99 people/m² only in data-entry error, but we never
-- want an insert to fail at the worst moment: widen the column.
ALTER TABLE public.zone_density_readings ALTER COLUMN density_per_sqm TYPE NUMERIC(6,2);

CREATE OR REPLACE FUNCTION public.zone_area_sqm(p_zone UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(NULLIF(area_sqm, 0), GREATEST(capacity / 2.0, 1)) FROM public.venue_zones WHERE id = p_zone;
$$;

CREATE OR REPLACE FUNCTION public.record_zone_headcount(
  p_event_id UUID,
  p_zone_id UUID,
  p_count INTEGER,
  p_source TEXT DEFAULT 'manual'
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  e public.events%ROWTYPE;
  z public.venue_zones%ROWTYPE;
  area NUMERIC;
  density NUMERIC;
  warn NUMERIC;
  crit NUMERIC;
  risk TEXT;
  reading_id UUID;
  alert_raised BOOLEAN := false;
BEGIN
  IF NOT public.can_operate_event(p_event_id) THEN
    RAISE EXCEPTION 'Not authorised to report for this event';
  END IF;
  IF p_count IS NULL OR p_count < 0 OR p_count > 200000 THEN
    RAISE EXCEPTION 'Headcount must be between 0 and 200000';
  END IF;
  IF p_source NOT IN ('manual', 'camera', 'ble_mesh', 'scan_count') THEN
    RAISE EXCEPTION 'Unknown source';
  END IF;

  SELECT * INTO e FROM public.events WHERE id = p_event_id;
  SELECT * INTO z FROM public.venue_zones WHERE id = p_zone_id AND venue_id = e.venue_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Zone does not belong to this event''s venue'; END IF;

  area := public.zone_area_sqm(z.id);
  density := round(p_count / area, 2);
  warn := COALESCE((e.safety_config ->> 'density_warning')::NUMERIC, 4.5);
  crit := COALESCE((e.safety_config ->> 'density_critical')::NUMERIC, 5.5);
  risk := CASE
    WHEN density >= crit THEN 'critical'
    WHEN density >= warn THEN 'warning'
    WHEN density >= warn * 0.67 THEN 'elevated'
    ELSE 'safe' END;

  INSERT INTO public.zone_density_readings (event_id, zone_id, estimated_count, density_per_sqm, risk_level, source)
  VALUES (p_event_id, z.id, p_count, LEAST(density, 9999.99), risk, p_source)
  RETURNING id INTO reading_id;

  -- One alert per zone per 5 minutes per level.
  IF risk IN ('warning', 'critical') AND NOT EXISTS (
    SELECT 1 FROM public.alerts a
    WHERE a.event_id = p_event_id AND a.zone_id = z.id
      AND a.alert_type = CASE WHEN risk = 'critical' THEN 'density_critical' ELSE 'density_warning' END
      AND a.created_at > now() - interval '5 minutes'
  ) THEN
    INSERT INTO public.alerts (event_id, zone_id, alert_type, message, severity, target_audience, auto_generated)
    VALUES (
      p_event_id, z.id,
      CASE WHEN risk = 'critical' THEN 'density_critical' ELSE 'density_warning' END,
      CASE WHEN risk = 'critical'
        THEN format('%s is at %s people/m² (limit %s). Stop entry to this zone and open relief routes now.', z.name, density, crit)
        ELSE format('%s is at %s people/m² (warning %s). Slow arrivals and send stewards.', z.name, density, warn) END,
      CASE WHEN risk = 'critical' THEN 'critical' ELSE 'warning' END,
      CASE WHEN risk = 'critical' THEN 'all' ELSE 'security' END,
      true
    );
    alert_raised := true;
  END IF;

  -- A critical zone always has an open crush-risk incident someone owns.
  IF risk = 'critical' AND NOT EXISTS (
    SELECT 1 FROM public.incidents i
    WHERE i.event_id = p_event_id AND i.zone_id = z.id AND i.incident_type = 'crush_risk'
      AND i.status IN ('open', 'acknowledged', 'responding', 'escalated')
  ) THEN
    INSERT INTO public.incidents (event_id, zone_id, incident_type, severity, title, description, reported_by, status)
    VALUES (p_event_id, z.id, 'crush_risk', 'critical', format('Crush risk: %s', z.name),
            format('Measured %s people in ~%s m² (%s/m²). Source: %s.', p_count, round(area), density, p_source),
            public.current_app_user_id(), 'open');
  END IF;

  RETURN jsonb_build_object('reading_id', reading_id, 'density', density, 'risk_level', risk,
                            'area_sqm', area, 'alert_raised', alert_raised);
END $$;
REVOKE ALL ON FUNCTION public.record_zone_headcount(UUID, UUID, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_zone_headcount(UUID, UUID, INTEGER, TEXT) TO authenticated;

-- Per-gate throughput over the last N minutes, from real scans.
CREATE OR REPLACE FUNCTION public.gate_flow(p_event_id UUID, p_minutes INTEGER DEFAULT 5)
RETURNS TABLE (gate_id UUID, gate_name TEXT, scans_in BIGINT, scans_out BIGINT, in_per_minute NUMERIC, out_per_minute NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.can_view_event(p_event_id) THEN
    RAISE EXCEPTION 'Not authorised for this event';
  END IF;
  RETURN QUERY
  SELECT z.id, z.name,
         count(*) FILTER (WHERE s.direction = 'in'),
         count(*) FILTER (WHERE s.direction = 'out'),
         round(count(*) FILTER (WHERE s.direction = 'in')::NUMERIC / GREATEST(p_minutes, 1), 1),
         round(count(*) FILTER (WHERE s.direction = 'out')::NUMERIC / GREATEST(p_minutes, 1), 1)
  FROM public.venue_zones z
  JOIN public.events e ON e.id = p_event_id AND z.venue_id = e.venue_id
  LEFT JOIN public.gate_scans s
    ON s.gate_id = z.id AND s.event_id = p_event_id
   AND s.scanned_at > now() - make_interval(mins => GREATEST(p_minutes, 1))
  WHERE z.zone_type IN ('entry_gate', 'exit_gate')
  GROUP BY z.id, z.name, z.sort_order
  ORDER BY z.sort_order;
END $$;
REVOKE ALL ON FUNCTION public.gate_flow(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gate_flow(UUID, INTEGER) TO authenticated;

-- Venue occupancy alerts as the attendance counter crosses the slow-down
-- and stop thresholds (fired once per crossing).
CREATE OR REPLACE FUNCTION public.capacity_threshold_alerts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  slow_at INT := floor(NEW.max_capacity * COALESCE((NEW.safety_config ->> 'capacity_slow_at')::NUMERIC, 0.90));
  stop_at INT := floor(NEW.max_capacity * COALESCE((NEW.safety_config ->> 'capacity_stop_at')::NUMERIC, 0.98));
BEGIN
  IF NEW.max_capacity IS NULL OR NEW.max_capacity <= 0 THEN RETURN NEW; END IF;
  IF COALESCE(OLD.current_attendance, 0) < stop_at AND NEW.current_attendance >= stop_at THEN
    INSERT INTO public.alerts (event_id, alert_type, message, severity, target_audience, auto_generated)
    VALUES (NEW.id, 'capacity_locked',
            format('Venue at safe capacity (%s of %s). Gates now refuse entry until people leave.', NEW.current_attendance, NEW.max_capacity),
            'critical', 'all', true);
  ELSIF COALESCE(OLD.current_attendance, 0) < slow_at AND NEW.current_attendance >= slow_at THEN
    INSERT INTO public.alerts (event_id, alert_type, message, severity, target_audience, auto_generated)
    VALUES (NEW.id, 'capacity_threshold',
            format('Venue at %s%% (%s of %s). Slow entry and prepare to hold gates.',
                   round(100.0 * NEW.current_attendance / NEW.max_capacity), NEW.current_attendance, NEW.max_capacity),
            'warning', 'security', true);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS capacity_threshold_alerts ON public.events;
CREATE TRIGGER capacity_threshold_alerts AFTER UPDATE OF current_attendance ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.capacity_threshold_alerts();


-- ======== 20261214000300_org_team_invites.sql ========
-- ==========================================================================
-- ORGANISATION TEAM INVITES
--
-- An organisation admin invites an email address with a role. When that
-- person signs up AND confirms their email, they join the organisation with
-- that role. Until the email is confirmed they are only a plain attendee, so
-- someone typing another person's address gains nothing.
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.org_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL CHECK (role IN ('org_admin', 'event_manager', 'security', 'medical', 'vendor')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'revoked')),
  invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  accepted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_org_invite
  ON public.org_invites (organization_id, lower(email)) WHERE status = 'invited';
CREATE INDEX IF NOT EXISTS idx_org_invites_email ON public.org_invites (lower(email)) WHERE status = 'invited';

ALTER TABLE public.org_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins see their organisation's invites" ON public.org_invites FOR SELECT TO authenticated
  USING (public.is_org_admin(organization_id));
CREATE POLICY "Admins invite to their organisation" ON public.org_invites FOR INSERT TO authenticated
  WITH CHECK (public.is_org_admin(organization_id) AND status = 'invited');
CREATE POLICY "Admins revoke invites" ON public.org_invites FOR UPDATE TO authenticated
  USING (public.is_org_admin(organization_id)) WITH CHECK (public.is_org_admin(organization_id));

-- Moves a confirmed account into the organisation that invited it.
CREATE OR REPLACE FUNCTION public.apply_org_invite(p_auth_user UUID, p_email TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.org_invites%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM public.org_invites
   WHERE status = 'invited' AND lower(email) = lower(p_email)
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE public.users
     SET organization_id = inv.organization_id,
         role = inv.role,
         full_name = COALESCE(NULLIF(inv.full_name, ''), full_name)
   WHERE auth_user_id = p_auth_user;
  UPDATE public.org_invites SET status = 'accepted', accepted_at = now() WHERE id = inv.id;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.apply_org_invite(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- Sign-up: an invited address starts as a plain attendee (no organisation of
-- its own) and is upgraded only once the email is confirmed.
CREATE OR REPLACE FUNCTION public.bootstrap_auth_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  organisation_id UUID;
  display_name TEXT;
  organisation_name TEXT;
  account_type TEXT;
BEGIN
  display_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1));
  account_type := COALESCE(new.raw_user_meta_data ->> 'account_type', 'organiser');

  IF account_type = 'attendee' OR EXISTS (
    SELECT 1 FROM public.org_invites WHERE status = 'invited' AND lower(email) = lower(new.email)
  ) THEN
    INSERT INTO public.users (id, auth_user_id, organization_id, full_name, email, phone, role)
    VALUES (new.id, new.id, NULL, display_name, new.email, new.raw_user_meta_data ->> 'phone', 'attendee');
    IF new.email_confirmed_at IS NOT NULL THEN
      PERFORM public.apply_org_invite(new.id, new.email);
    END IF;
    RETURN new;
  END IF;

  organisation_name := COALESCE(NULLIF(new.raw_user_meta_data ->> 'org_name', ''), display_name || '''s organisation');
  INSERT INTO public.organizations (name, email) VALUES (organisation_name, new.email)
  RETURNING id INTO organisation_id;
  INSERT INTO public.users (id, auth_user_id, organization_id, full_name, email, role)
  VALUES (new.id, new.id, organisation_id, display_name, new.email, 'org_admin');
  RETURN new;
END $$;

CREATE OR REPLACE FUNCTION public.on_auth_email_confirmed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM public.apply_org_invite(NEW.id, NEW.email);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS on_auth_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_email_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.on_auth_email_confirmed();

-- Existing signed-in users can accept an invite sent after they registered.
CREATE OR REPLACE FUNCTION public.accept_my_org_invite()
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  confirmed_email TEXT;
BEGIN
  SELECT email INTO confirmed_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF confirmed_email IS NULL THEN RETURN false; END IF;
  -- Only people not already running another organisation's events may move.
  IF EXISTS (SELECT 1 FROM public.users u WHERE u.auth_user_id = auth.uid()
               AND u.organization_id IS NOT NULL
               AND EXISTS (SELECT 1 FROM public.events e WHERE e.organization_id = u.organization_id)) THEN
    RETURN false;
  END IF;
  RETURN public.apply_org_invite(auth.uid(), confirmed_email);
END $$;
REVOKE ALL ON FUNCTION public.accept_my_org_invite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_my_org_invite() TO authenticated;

-- Live ticket status for attendee passes and scanners (RLS still applies:
-- each subscriber only receives rows they are allowed to read).
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Defence in depth: the private schema is not exposed to the API, and the
-- secrets table additionally has RLS with no policies (only its owner, used by
-- SECURITY DEFINER functions, can read it).
ALTER TABLE private.app_secrets ENABLE ROW LEVEL SECURITY;

-- ======== 20261214000500_function_privileges.sql ========
-- ==========================================================================
-- FUNCTION PRIVILEGES (least privilege)
--
-- Supabase grants EXECUTE on new functions to anon and authenticated by
-- default. Here: visitors who are not signed in can execute nothing in public;
-- signed-in users get only the access helpers that row level security needs
-- plus the intended RPCs; internal and trigger functions are server-only.
-- ==========================================================================

-- Public live density without calling any helper function for visitors.
DROP POLICY IF EXISTS "Live density is visible to attendees and staff" ON public.zone_density_readings;
DROP POLICY IF EXISTS "Anyone reads live density" ON public.zone_density_readings;
DROP POLICY IF EXISTS "Event staff read density" ON public.zone_density_readings;
CREATE POLICY "Anyone reads live density" ON public.zone_density_readings FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.events ev WHERE ev.id = event_id AND ev.status = 'live'));
CREATE POLICY "Event staff read density" ON public.zone_density_readings FOR SELECT TO authenticated
  USING (public.can_view_event(event_id));

-- Start from nothing for every function in public.
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e') -- skip extension functions
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;
END $$;

-- Access helpers used inside RLS policies for signed-in users.
GRANT EXECUTE ON FUNCTION
  public.current_app_user_id(), public.current_app_org_id(), public.current_app_role(),
  public.is_org_manager(UUID), public.is_org_admin(UUID), public.event_org_id(UUID),
  public.has_event_workspace(UUID, TEXT[]), public.can_view_event(UUID), public.can_operate_event(UUID),
  public.can_manage_event(UUID), public.can_manage_event_access(UUID), public.can_finance_event(UUID),
  public.can_plan_event(UUID), public.holds_ticket(UUID)
TO authenticated;

-- Intended RPCs (each checks authorisation itself).
GRANT EXECUTE ON FUNCTION
  public.scan_ticket(UUID, TEXT, UUID, TEXT),
  public.claim_free_ticket(UUID, TEXT),
  public.wallet_purchase(UUID, NUMERIC, TEXT, UUID),
  public.record_zone_headcount(UUID, UUID, INTEGER, TEXT),
  public.gate_flow(UUID, INTEGER),
  public.accept_my_event_access_invites(),
  public.accept_my_org_invite()
TO authenticated;

-- Server-only (edge functions with the service role).
GRANT EXECUTE ON FUNCTION
  public.complete_payment_intent(TEXT, BOOLEAN, TEXT, NUMERIC, TEXT, TEXT),
  public.ticket_tier_quote(UUID, TEXT)
TO service_role;

-- Future functions are not executable by visitors unless granted on purpose.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;


-- ======== 20261214000600_table_grants.sql ========
-- ==========================================================================
-- TABLE GRANTS (least privilege)
--
-- Newer Supabase projects do not expose tables to the Data API automatically.
-- These grants say which operations each API role may even attempt; row level
-- security then decides which rows. Tables the browser must never write
-- (gate scans, wallets, transactions, payment intents) are read-only here:
-- they are written only by SECURITY DEFINER functions or the service role.
-- ==========================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Start clean so re-running is predictable.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- Visitors (not signed in): public event listings, venue maps, live density,
-- and the landing-page waitlist.
GRANT SELECT ON public.events, public.venues, public.venue_zones, public.zone_density_readings TO anon;
GRANT INSERT ON public.waitlist TO anon;

-- Signed-in users.
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.venues, public.venue_zones, public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.tickets TO authenticated;
GRANT SELECT, INSERT ON public.zone_density_readings TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.incidents, public.alerts TO authenticated;
GRANT SELECT ON public.gate_scans, public.cashless_wallets, public.transactions, public.payment_intents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guardian_devices TO authenticated;
GRANT INSERT ON public.waitlist TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.event_tasks, public.event_suppliers, public.event_budget_lines, public.event_payments,
  public.event_readiness_checks, public.event_command_decisions, public.event_integrations,
  public.event_memberships, public.event_access_invites
TO authenticated;
GRANT SELECT, INSERT ON public.access_audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.org_invites TO authenticated;

-- Trusted server code (edge functions) bypasses RLS and needs full access.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;


-- ======== 20261214000700_checkpoints_shifts_money.sql ========
-- ==========================================================================
-- CHECKPOINTS, STAFF SHIFTS AND MONEY
--
-- 1. Zone checkpoints: a scanner at a zone entrance (e.g. the stage pit)
--    taps tickets in and out. The zone's headcount then comes from those
--    scans, not from a steward's guess, and becomes a density reading.
-- 2. Staff shifts: stewards clock in and out from their phone; finance sees
--    hours and pay owed.
-- 3. Payouts: one ledger of money requested out (organiser, supplier,
--    staff). Sending needs the organiser's M-Pesa B2C keys.
-- 4. Supplier payments can be "held" until the supplier has delivered.
-- ==========================================================================

-- 1. Zone checkpoints -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.zone_occupancy(p_event_id UUID, p_zone_id UUID)
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  -- People whose latest pass at this zone was "in".
  SELECT count(*)::INT FROM (
    SELECT DISTINCT ON (ticket_id) ticket_id, direction
    FROM public.gate_scans
    WHERE event_id = p_event_id AND gate_id = p_zone_id
    ORDER BY ticket_id, scanned_at DESC, id DESC
  ) last_pass
  WHERE direction = 'in';
$$;

CREATE OR REPLACE FUNCTION public.record_zone_pass(
  p_ticket_id UUID,
  p_signature TEXT,
  p_zone_id UUID,
  p_direction TEXT DEFAULT 'in'
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private AS $$
DECLARE
  t public.tickets%ROWTYPE;
  z public.venue_zones%ROWTYPE;
  e public.events%ROWTYPE;
  last_dir TEXT;
  occupancy INT;
  reading JSONB;
BEGIN
  IF p_direction NOT IN ('in', 'out') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'bad_request', 'message', 'Direction must be in or out.');
  END IF;
  SELECT * INTO t FROM public.tickets WHERE id = p_ticket_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found', 'message', 'Unknown ticket.');
  END IF;
  IF NOT public.can_operate_event(t.event_id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'forbidden', 'message', 'Not your event.');
  END IF;
  IF p_signature IS NULL OR p_signature <> private.ticket_signature(t.id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_hash', 'message', 'Fake ticket.');
  END IF;
  SELECT * INTO e FROM public.events WHERE id = t.event_id;
  SELECT * INTO z FROM public.venue_zones WHERE id = p_zone_id AND venue_id = e.venue_id;
  IF NOT FOUND OR z.zone_type IN ('entry_gate', 'exit_gate', 'parking') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'wrong_zone', 'message', 'Pick a crowd zone for this checkpoint.');
  END IF;
  IF t.status <> 'scanned' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_inside', 'message', 'Not checked in at the main gate.');
  END IF;

  SELECT direction INTO last_dir FROM public.gate_scans
   WHERE event_id = e.id AND gate_id = z.id AND ticket_id = t.id
   ORDER BY scanned_at DESC, id DESC LIMIT 1;
  IF p_direction = 'in' AND last_dir = 'in' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'already_inside', 'message', 'Already in this zone.');
  END IF;

  -- Zone full: refuse entry to the zone at its warning density.
  IF p_direction = 'in' AND public.zone_occupancy(e.id, z.id) + 1
       > floor(COALESCE((e.safety_config ->> 'density_warning')::NUMERIC, 4.5) * public.zone_area_sqm(z.id)) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'zone_full', 'message', format('%s is full. Hold here.', z.name));
  END IF;

  INSERT INTO public.gate_scans (event_id, gate_id, ticket_id, scanned_by, direction)
  VALUES (e.id, z.id, t.id, public.current_app_user_id(), p_direction);

  occupancy := public.zone_occupancy(e.id, z.id);
  reading := public.record_zone_headcount(e.id, z.id, occupancy, 'scan_count');

  RETURN jsonb_build_object(
    'success', true,
    'reason', CASE WHEN p_direction = 'in' THEN 'entered_zone' ELSE 'left_zone' END,
    'message', CASE WHEN p_direction = 'in' THEN format('Into %s', z.name) ELSE format('Out of %s', z.name) END,
    'zone_count', occupancy,
    'density', reading -> 'density',
    'risk_level', reading ->> 'risk_level'
  );
END $$;

-- 2. Staff shifts -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  rate_per_hour NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'paid')),
  payout_id UUID,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_shift ON public.staff_shifts (event_id, user_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_staff_shifts_event ON public.staff_shifts (event_id, status);
ALTER TABLE public.staff_shifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff see their own shifts" ON public.staff_shifts FOR SELECT TO authenticated
  USING (user_id = public.current_app_user_id());
CREATE POLICY "Finance sees all shifts" ON public.staff_shifts FOR SELECT TO authenticated
  USING (public.can_finance_event(event_id));
CREATE POLICY "Finance sets rates and pay status" ON public.staff_shifts FOR UPDATE TO authenticated
  USING (public.can_finance_event(event_id)) WITH CHECK (public.can_finance_event(event_id));

CREATE OR REPLACE FUNCTION public.start_my_shift(p_event_id UUID)
RETURNS public.staff_shifts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me UUID := public.current_app_user_id();
  s public.staff_shifts%ROWTYPE;
BEGIN
  IF me IS NULL OR NOT public.can_view_event(p_event_id) THEN RAISE EXCEPTION 'Not staff for this event'; END IF;
  SELECT * INTO s FROM public.staff_shifts WHERE event_id = p_event_id AND user_id = me AND status = 'open';
  IF FOUND THEN RETURN s; END IF;
  INSERT INTO public.staff_shifts (event_id, user_id, rate_per_hour)
  VALUES (p_event_id, me, COALESCE((SELECT rate_per_hour FROM public.staff_shifts WHERE user_id = me ORDER BY created_at DESC LIMIT 1), 0))
  RETURNING * INTO s;
  RETURN s;
END $$;

CREATE OR REPLACE FUNCTION public.end_my_shift(p_event_id UUID)
RETURNS public.staff_shifts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.staff_shifts%ROWTYPE;
BEGIN
  UPDATE public.staff_shifts SET ended_at = now(), status = 'closed'
   WHERE event_id = p_event_id AND user_id = public.current_app_user_id() AND status = 'open'
  RETURNING * INTO s;
  IF NOT FOUND THEN RAISE EXCEPTION 'No open shift'; END IF;
  RETURN s;
END $$;

-- 3. Payouts ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('organiser', 'supplier', 'staff')),
  payee_name TEXT NOT NULL,
  phone TEXT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reference_id TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'sent', 'failed', 'cancelled')),
  mpesa_receipt TEXT,
  requested_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payouts_event ON public.payouts (event_id, status);
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance reads payouts" ON public.payouts FOR SELECT TO authenticated
  USING (public.can_finance_event(event_id));
CREATE POLICY "Finance requests payouts" ON public.payouts FOR INSERT TO authenticated
  WITH CHECK (public.can_finance_event(event_id) AND status = 'requested' AND requested_by = public.current_app_user_id());
CREATE POLICY "Finance cancels payouts" ON public.payouts FOR UPDATE TO authenticated
  USING (public.can_finance_event(event_id)) WITH CHECK (public.can_finance_event(event_id) AND status IN ('requested', 'cancelled'));

-- Pay a whole list of closed shifts in one go.
CREATE OR REPLACE FUNCTION public.request_staff_pay(p_event_id UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rec RECORD;
  pid UUID;
  n INT := 0;
BEGIN
  IF NOT public.can_finance_event(p_event_id) THEN RAISE EXCEPTION 'Finance access required'; END IF;
  FOR rec IN
    SELECT s.user_id, u.full_name, u.phone,
           round(sum(EXTRACT(EPOCH FROM (s.ended_at - s.started_at)) / 3600.0 * s.rate_per_hour), 2) AS amount,
           array_agg(s.id) AS ids
    FROM public.staff_shifts s JOIN public.users u ON u.id = s.user_id
    WHERE s.event_id = p_event_id AND s.status = 'closed' AND s.rate_per_hour > 0
    GROUP BY s.user_id, u.full_name, u.phone
  LOOP
    IF rec.amount <= 0 THEN CONTINUE; END IF;
    INSERT INTO public.payouts (event_id, kind, payee_name, phone, amount, reference_id, requested_by)
    VALUES (p_event_id, 'staff', rec.full_name, rec.phone, rec.amount, rec.user_id::TEXT, public.current_app_user_id())
    RETURNING id INTO pid;
    UPDATE public.staff_shifts SET status = 'paid', payout_id = pid WHERE id = ANY(rec.ids);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- 4. Held supplier payments ---------------------------------------------------
ALTER TABLE public.event_payments DROP CONSTRAINT IF EXISTS event_payments_status_check;
ALTER TABLE public.event_payments ADD CONSTRAINT event_payments_status_check
  CHECK (status IN ('planned', 'awaiting_approval', 'due', 'held', 'paid', 'overdue'));

-- Privileges (least privilege, as in 20261214000500/0600) ----------------------
REVOKE ALL ON FUNCTION public.zone_occupancy(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_zone_pass(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_my_shift(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.end_my_shift(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_staff_pay(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_zone_pass(UUID, TEXT, UUID, TEXT), public.start_my_shift(UUID),
  public.end_my_shift(UUID), public.request_staff_pay(UUID) TO authenticated;

GRANT SELECT, UPDATE ON public.staff_shifts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.payouts TO authenticated;
GRANT ALL ON public.staff_shifts, public.payouts TO service_role;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.event_command_decisions;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
