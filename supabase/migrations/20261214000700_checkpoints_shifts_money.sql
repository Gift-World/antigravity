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
