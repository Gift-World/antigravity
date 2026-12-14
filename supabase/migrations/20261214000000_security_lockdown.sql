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
