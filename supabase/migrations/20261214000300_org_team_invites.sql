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
