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
