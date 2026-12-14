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
