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
