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
