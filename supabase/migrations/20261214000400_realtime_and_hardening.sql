-- Live ticket status for attendee passes and scanners (RLS still applies:
-- each subscriber only receives rows they are allowed to read).
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Defence in depth: the private schema is not exposed to the API, and the
-- secrets table additionally has RLS with no policies (only its owner, used by
-- SECURITY DEFINER functions, can read it).
ALTER TABLE private.app_secrets ENABLE ROW LEVEL SECURITY;
