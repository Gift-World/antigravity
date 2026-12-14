-- ==========================================================================
-- ANTIGRAVITY PLATFORM SEED (realistic demo data for a fresh project)
--
-- Run once, after all migrations, in the SQL Editor (as postgres).
-- Times are relative to now(), so "Nairobi Sounds Live" is live whenever
-- this runs. Re-running is safe: fixed rows use ON CONFLICT DO NOTHING and
-- bulk rows are only generated when the event has no tickets yet.
--
-- To get into this organisation yourself, add a team invite (see the bottom
-- of this file) and sign up with that email.
-- ==========================================================================

BEGIN;

-- --------------------------------------------------------------------------
-- Organisation & team (profiles without logins; real staff join via invites)
-- --------------------------------------------------------------------------
INSERT INTO public.organizations (id, name, email, phone)
VALUES ('a1111111-1111-1111-1111-111111111111', 'Pulse Events Kenya', 'ops@pulseevents.co.ke', '+254 712 345 678')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.users (id, organization_id, full_name, email, phone, role) VALUES
  ('02222222-2222-2222-2222-222222222222', 'a1111111-1111-1111-1111-111111111111', 'Wanjiru Kamau', 'wanjiru@pulseevents.co.ke', '+254 700 000 002', 'event_manager'),
  ('03333333-3333-3333-3333-333333333333', 'a1111111-1111-1111-1111-111111111111', 'Evans Mutua', 'evans.security@pulseevents.co.ke', '+254 700 000 003', 'security'),
  ('03333333-3333-3333-3333-333333333334', 'a1111111-1111-1111-1111-111111111111', 'Faith Achieng', 'faith.security@pulseevents.co.ke', '+254 700 000 005', 'security'),
  ('04444444-4444-4444-4444-444444444444', 'a1111111-1111-1111-1111-111111111111', 'Dr. Amina Abdi', 'amina.medical@pulseevents.co.ke', '+254 700 000 004', 'medical')
ON CONFLICT (id) DO NOTHING;

-- A few ticket holders (attendee profiles) for wallets and SOS history.
INSERT INTO public.users (id, organization_id, full_name, email, phone, role) VALUES
  ('05555555-5555-5555-5555-555555555551', NULL, 'Kevin Mwangi', 'kevin.mwangi@example.com', '+254 722 998 877', 'attendee'),
  ('05555555-5555-5555-5555-555555555552', NULL, 'Aisha Noor', 'aisha.noor@example.com', '+254 733 120 455', 'attendee'),
  ('05555555-5555-5555-5555-555555555553', NULL, 'Brian Kiprop', 'brian.kiprop@example.com', '+254 711 450 223', 'attendee'),
  ('05555555-5555-5555-5555-555555555554', NULL, 'Mercy Wambui', 'mercy.wambui@example.com', '+254 798 004 312', 'attendee')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------------
-- Venues
-- --------------------------------------------------------------------------
INSERT INTO public.venues (id, organization_id, name, address, city, latitude, longitude, total_capacity) VALUES
  ('b1111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Nyayo National Stadium', 'Aerodrome Rd, Nairobi', 'Nairobi', -1.3039645, 36.8228392, 18000),
  ('b2222222-2222-2222-2222-222222222222', 'a1111111-1111-1111-1111-111111111111', 'KICC Grounds', 'Harambee Ave, CBD', 'Nairobi', -1.2885994, 36.8232977, 10000),
  ('b3333333-3333-3333-3333-333333333333', 'a1111111-1111-1111-1111-111111111111', 'Carnivore Grounds', 'Langata Rd, Nairobi', 'Nairobi', -1.3283281, 36.8041512, 15000),
  ('b4444444-4444-4444-4444-444444444444', 'a1111111-1111-1111-1111-111111111111', 'Uhuru Gardens Memorial Park', 'Langata Rd, Nairobi', 'Nairobi', -1.3212000, 36.8058000, 25000)
ON CONFLICT (id) DO NOTHING;

-- Nyayo zones (IDs match the heatmap template; areas are usable standing m²).
INSERT INTO public.venue_zones (id, venue_id, name, zone_type, capacity, area_sqm, sort_order) VALUES
  ('c1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'Gate A (North Turnstiles)', 'entry_gate', 2500, 300, 1),
  ('c2222222-2222-2222-2222-222222222222', 'b1111111-1111-1111-1111-111111111111', 'Gate B (East Entrance)', 'entry_gate', 2500, 300, 2),
  ('c3333333-3333-3333-3333-333333333333', 'b1111111-1111-1111-1111-111111111111', 'Gate C (South Express)', 'entry_gate', 2000, 250, 3),
  ('c4444444-4444-4444-4444-444444444444', 'b1111111-1111-1111-1111-111111111111', 'Gate D (VIP & Artist Fast Track)', 'entry_gate', 1000, 150, 4),
  ('c5555555-5555-5555-5555-555555555555', 'b1111111-1111-1111-1111-111111111111', 'Main Stage & Pit Barrier', 'stage', 1500, 650, 5),
  ('c6666666-6666-6666-6666-666666666666', 'b1111111-1111-1111-1111-111111111111', 'Main Floor North (Front)', 'floor_section', 3500, 1700, 6),
  ('c7777777-7777-7777-7777-777777777777', 'b1111111-1111-1111-1111-111111111111', 'Main Floor South', 'floor_section', 4500, 2400, 7),
  ('c8888888-8888-8888-8888-888888888888', 'b1111111-1111-1111-1111-111111111111', 'VIP Lounge East', 'vip', 1200, 700, 8),
  ('c9999999-9999-9999-9999-999999999999', 'b1111111-1111-1111-1111-111111111111', 'VIP Lounge West & Skybox', 'vip', 1200, 700, 9),
  ('caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'b1111111-1111-1111-1111-111111111111', 'Medical Post Alpha (Red Cross)', 'medical_post', 100, 80, 10),
  ('cbbbbbb0-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1111111-1111-1111-1111-111111111111', 'Medical Post Bravo (Triage)', 'medical_post', 100, 80, 11),
  ('ccccccc0-cccc-cccc-cccc-cccccccccccc', 'b1111111-1111-1111-1111-111111111111', 'Food & Cashless Bar Court', 'vendor_area', 1800, 1100, 12),
  ('cdddddd0-dddd-dddd-dddd-dddddddddddd', 'b1111111-1111-1111-1111-111111111111', 'Emergency Exits North', 'exit_gate', 4000, 800, 13)
ON CONFLICT (id) DO NOTHING;

-- Smaller layouts for the other venues.
INSERT INTO public.venue_zones (id, venue_id, name, zone_type, capacity, area_sqm, sort_order) VALUES
  ('d2000000-0000-4000-8000-000000000001', 'b2222222-2222-2222-2222-222222222222', 'Main Gate (Harambee Ave)', 'entry_gate', 3000, 250, 1),
  ('d2000000-0000-4000-8000-000000000002', 'b2222222-2222-2222-2222-222222222222', 'Courtyard Stage', 'stage', 2000, 900, 2),
  ('d2000000-0000-4000-8000-000000000003', 'b2222222-2222-2222-2222-222222222222', 'Amphitheatre Lawn', 'floor_section', 5000, 2600, 3),
  ('d2000000-0000-4000-8000-000000000004', 'b2222222-2222-2222-2222-222222222222', 'Food Village', 'vendor_area', 1500, 900, 4),
  ('d2000000-0000-4000-8000-000000000005', 'b2222222-2222-2222-2222-222222222222', 'First Aid Tent', 'medical_post', 80, 60, 5),
  ('d3000000-0000-4000-8000-000000000001', 'b3333333-3333-3333-3333-333333333333', 'Langata Rd Gate', 'entry_gate', 4000, 350, 1),
  ('d3000000-0000-4000-8000-000000000002', 'b3333333-3333-3333-3333-333333333333', 'Simba Saloon Stage', 'stage', 2500, 1100, 2),
  ('d3000000-0000-4000-8000-000000000003', 'b3333333-3333-3333-3333-333333333333', 'Open Grounds', 'floor_section', 8000, 4200, 3),
  ('d3000000-0000-4000-8000-000000000004', 'b3333333-3333-3333-3333-333333333333', 'Bar & Grill Court', 'vendor_area', 2000, 1200, 4),
  ('d3000000-0000-4000-8000-000000000005', 'b3333333-3333-3333-3333-333333333333', 'Medical Point', 'medical_post', 100, 70, 5)
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------------
-- Events
-- --------------------------------------------------------------------------
INSERT INTO public.events (id, organization_id, venue_id, title, description, event_date, doors_open, event_start, event_end,
                           max_capacity, current_attendance, status, ticket_tiers, safety_config) VALUES
  ('e1111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111',
   'Nairobi Sounds Live', 'Afrobeats and Gengetone night: 12 acts on one main stage.',
   current_date, now() - interval '90 minutes', now() - interval '30 minutes', now() + interval '4 hours',
   18000, 0, 'live',
   '[{"name":"Regular","price":1500,"quantity":14000,"sold":0},{"name":"VIP","price":5000,"quantity":3500,"sold":0},{"name":"VVIP Table","price":25000,"quantity":60,"sold":0}]',
   '{"density_warning":4.5,"density_critical":5.5,"capacity_slow_at":0.90,"capacity_stop_at":0.98}'),
  ('e2222222-2222-2222-2222-222222222222', 'a1111111-1111-1111-1111-111111111111', 'b3333333-3333-3333-3333-333333333333',
   'Afro Fusion Festival 2027', 'Two-day festival: live bands, DJs, food village and family zone.',
   (current_date + 24), (current_date + 24) + time '14:00' - interval '3 hours', (current_date + 24) + time '16:00' - interval '3 hours',
   (current_date + 25) + time '23:00' - interval '3 hours',
   15000, 0, 'published',
   '[{"name":"Early Bird","price":2000,"quantity":3000,"sold":0},{"name":"Regular","price":3000,"quantity":10000,"sold":0},{"name":"VIP","price":7500,"quantity":1500,"sold":0}]',
   '{"density_warning":4.0,"density_critical":5.0,"capacity_slow_at":0.85,"capacity_stop_at":0.95}'),
  ('e3333333-3333-3333-3333-333333333333', 'a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222',
   'Jazz on the Lawn', 'Sunday afternoon jazz with picnic seating.',
   (current_date + 10), (current_date + 10) + time '12:00' - interval '3 hours', (current_date + 10) + time '14:00' - interval '3 hours',
   (current_date + 10) + time '20:00' - interval '3 hours',
   6000, 0, 'published',
   '[{"name":"Lawn Pass","price":0,"quantity":2000,"sold":0},{"name":"Picnic Table (6)","price":9000,"quantity":120,"sold":0}]',
   '{"density_warning":3.5,"density_critical":4.5,"capacity_slow_at":0.90,"capacity_stop_at":0.98}'),
  ('e4444444-4444-4444-4444-444444444444', 'a1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111',
   'Gengetone Takeover (November)', 'Last month''s sold-out show.',
   (current_date - 30), (current_date - 30) + time '17:00' - interval '3 hours', (current_date - 30) + time '19:00' - interval '3 hours',
   (current_date - 30) + time '23:59' - interval '3 hours',
   16000, 15420, 'ended',
   '[{"name":"Regular","price":1200,"quantity":14000,"sold":14000},{"name":"VIP","price":4500,"quantity":2000,"sold":1890}]',
   '{"density_warning":4.5,"density_critical":5.5,"capacity_slow_at":0.90,"capacity_stop_at":0.98}'),
  ('e5555555-5555-5555-5555-555555555555', 'a1111111-1111-1111-1111-111111111111', 'b4444444-4444-4444-4444-444444444444',
   'New Year''s Eve Countdown', 'Planning in progress: fireworks, three stages.',
   make_date(extract(year FROM current_date)::int, 12, 31), now() + interval '20 days', now() + interval '20 days 2 hours', now() + interval '20 days 8 hours',
   25000, 0, 'draft',
   '[{"name":"Regular","price":2500,"quantity":20000,"sold":0},{"name":"VIP","price":8000,"quantity":5000,"sold":0}]',
   '{"density_warning":4.0,"density_critical":5.0,"capacity_slow_at":0.85,"capacity_stop_at":0.95}')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------------
-- Tickets, gate scans & attendance for the live event (bulk, once)
-- --------------------------------------------------------------------------
DO $$
DECLARE
  live UUID := 'e1111111-1111-1111-1111-111111111111';
  gates UUID[] := ARRAY['c1111111-1111-1111-1111-111111111111','c2222222-2222-2222-2222-222222222222',
                        'c3333333-3333-3333-3333-333333333333','c4444444-4444-4444-4444-444444444444']::UUID[];
  staff UUID[] := ARRAY['03333333-3333-3333-3333-333333333333','03333333-3333-3333-3333-333333333334']::UUID[];
BEGIN
  IF EXISTS (SELECT 1 FROM public.tickets WHERE event_id = live) THEN
    RETURN;
  END IF;

  -- 1,200 tickets: 1,000 Regular, 190 VIP, 10 VVIP. ~78% already inside.
  INSERT INTO public.tickets (event_id, attendee_id, tier, price, qr_code_hash, status, purchased_at, scanned_at, scanned_by, gate_id, mpesa_transaction_id)
  SELECT live,
         CASE WHEN g <= 4 THEN ('05555555-5555-5555-5555-55555555555' || g)::UUID END,
         CASE WHEN g % 120 = 0 THEN 'VVIP Table' WHEN g % 6 = 0 THEN 'VIP' ELSE 'Regular' END,
         CASE WHEN g % 120 = 0 THEN 25000 WHEN g % 6 = 0 THEN 5000 ELSE 1500 END,
         'seed',
         CASE WHEN g % 9 IN (1, 5) THEN 'valid' ELSE 'scanned' END,
         now() - (interval '1 day' * (1 + (g % 40))) - (interval '1 minute' * (g % 600)),
         CASE WHEN g % 9 IN (1, 5) THEN NULL ELSE now() - interval '88 minutes' + (interval '1 second' * (g * 4.3)) END,
         CASE WHEN g % 9 IN (1, 5) THEN NULL ELSE staff[1 + (g % 2)] END,
         CASE WHEN g % 9 IN (1, 5) THEN NULL
              WHEN g % 6 = 0 OR g % 120 = 0 THEN gates[4]
              ELSE gates[1 + (g % 3)] END,
         'S' || upper(substr(md5(g::text || 'nsl'), 1, 9))
  FROM generate_series(1, 1200) g;

  INSERT INTO public.gate_scans (event_id, gate_id, ticket_id, scanned_by, direction, scanned_at)
  SELECT event_id, gate_id, id, scanned_by, 'in', scanned_at
  FROM public.tickets WHERE event_id = live AND status = 'scanned';

  -- A trickle of re-entries in the last few minutes so gate flow shows activity.
  INSERT INTO public.gate_scans (event_id, gate_id, ticket_id, scanned_by, direction, scanned_at)
  SELECT event_id, gate_id, id, scanned_by, 'out', now() - (interval '1 second' * (row_number() OVER () * 7))
  FROM (SELECT * FROM public.tickets WHERE event_id = live AND status = 'scanned' ORDER BY scanned_at LIMIT 12) t;
  INSERT INTO public.gate_scans (event_id, gate_id, ticket_id, scanned_by, direction, scanned_at)
  SELECT event_id, gate_id, id, scanned_by, 'in', now() - (interval '1 second' * (row_number() OVER () * 5))
  FROM (SELECT * FROM public.tickets WHERE event_id = live AND status = 'scanned' ORDER BY scanned_at LIMIT 12) t;

  -- Recent arrivals (last 5 minutes) for a realistic live gate-flow chart.
  UPDATE public.gate_scans SET scanned_at = now() - (interval '1 second' * (random() * 290))
  WHERE id IN (SELECT id FROM public.gate_scans WHERE event_id = live AND direction = 'in' ORDER BY scanned_at DESC LIMIT 140);

  -- Attendance is scaled to a full-size crowd: the seeded tickets are a sample.
  UPDATE public.events SET current_attendance = 14286 WHERE id = live;

  -- Update tier "sold" counters to reflect the full show.
  UPDATE public.events SET ticket_tiers =
    '[{"name":"Regular","price":1500,"quantity":14000,"sold":12960},{"name":"VIP","price":5000,"quantity":3500,"sold":2980},{"name":"VVIP Table","price":25000,"quantity":60,"sold":41}]'
  WHERE id = live;

  -- Pre-sales for upcoming events.
  INSERT INTO public.tickets (event_id, tier, price, qr_code_hash, status, purchased_at, mpesa_transaction_id)
  SELECT 'e2222222-2222-2222-2222-222222222222',
         CASE WHEN g % 10 = 0 THEN 'VIP' WHEN g <= 120 THEN 'Early Bird' ELSE 'Regular' END,
         CASE WHEN g % 10 = 0 THEN 7500 WHEN g <= 120 THEN 2000 ELSE 3000 END,
         'seed', 'valid', now() - (interval '1 hour' * g), 'S' || upper(substr(md5(g::text || 'aff'), 1, 9))
  FROM generate_series(1, 300) g;
  UPDATE public.events SET ticket_tiers =
    '[{"name":"Early Bird","price":2000,"quantity":3000,"sold":3000},{"name":"Regular","price":3000,"quantity":10000,"sold":4120},{"name":"VIP","price":7500,"quantity":1500,"sold":610}]'
  WHERE id = 'e2222222-2222-2222-2222-222222222222';

  INSERT INTO public.tickets (event_id, tier, price, qr_code_hash, status, purchased_at)
  SELECT 'e3333333-3333-3333-3333-333333333333', 'Lawn Pass', 0, 'seed', 'valid', now() - (interval '3 hours' * g)
  FROM generate_series(1, 80) g;
  UPDATE public.events SET ticket_tiers =
    '[{"name":"Lawn Pass","price":0,"quantity":2000,"sold":1240},{"name":"Picnic Table (6)","price":9000,"quantity":120,"sold":64}]'
  WHERE id = 'e3333333-3333-3333-3333-333333333333';
END $$;

-- --------------------------------------------------------------------------
-- Density history: every 5 minutes for the last 2 hours, per crowd zone.
-- Front-of-stage builds towards a warning; everything else stays calm.
-- --------------------------------------------------------------------------
DO $$
DECLARE
  live UUID := 'e1111111-1111-1111-1111-111111111111';
BEGIN
  IF EXISTS (SELECT 1 FROM public.zone_density_readings WHERE event_id = live) THEN
    RETURN;
  END IF;
  INSERT INTO public.zone_density_readings (event_id, zone_id, timestamp, estimated_count, density_per_sqm, risk_level, source)
  SELECT live, z.id, ts,
         round(d * z.area_sqm)::int,
         d,
         CASE WHEN d >= 5.5 THEN 'critical' WHEN d >= 4.5 THEN 'warning' WHEN d >= 3.0 THEN 'elevated' ELSE 'safe' END,
         'manual'
  FROM public.venue_zones z
  CROSS JOIN LATERAL generate_series(0, 24) step
  CROSS JOIN LATERAL (SELECT now() - interval '120 minutes' + (interval '5 minutes' * step) AS ts,
                             step / 24.0 AS p) t
  CROSS JOIN LATERAL (SELECT round((CASE z.id
      WHEN 'c5555555-5555-5555-5555-555555555555' THEN 0.6 + 4.1 * power(p, 1.4)   -- stage pit -> 4.7
      WHEN 'c6666666-6666-6666-6666-666666666666' THEN 0.5 + 3.1 * p               -- floor north -> 3.6
      WHEN 'c7777777-7777-7777-7777-777777777777' THEN 0.3 + 2.1 * p               -- floor south -> 2.4
      WHEN 'c8888888-8888-8888-8888-888888888888' THEN 0.2 + 1.5 * p
      WHEN 'c9999999-9999-9999-9999-999999999999' THEN 0.2 + 1.2 * p
      WHEN 'ccccccc0-cccc-cccc-cccc-cccccccccccc' THEN 0.4 + 2.5 * sin(p * 3.1416)  -- food court peaks mid-way
      ELSE 0.2 + 0.3 * p END)::numeric, 2) AS d) dd
  WHERE z.venue_id = 'b1111111-1111-1111-1111-111111111111'
    AND z.zone_type NOT IN ('entry_gate', 'exit_gate');
END $$;

-- --------------------------------------------------------------------------
-- Incidents & alerts
-- --------------------------------------------------------------------------
INSERT INTO public.incidents (id, event_id, zone_id, incident_type, severity, title, description, reported_by, assigned_to, status, created_at, resolved_at) VALUES
  ('f1000000-0000-4000-8000-000000000001', 'e1111111-1111-1111-1111-111111111111', 'c5555555-5555-5555-5555-555555555555', 'crush_risk', 'high',
   'Pressure building at stage barrier', 'Steward count ~3,050 in front pit (4.7/m²). Second relief lane requested.',
   '03333333-3333-3333-3333-333333333333', '03333333-3333-3333-3333-333333333334', 'responding', now() - interval '4 minutes', NULL),
  ('f1000000-0000-4000-8000-000000000002', 'e1111111-1111-1111-1111-111111111111', 'ccccccc0-cccc-cccc-cccc-cccccccccccc', 'medical', 'medium',
   'Guest fainted near bar court', 'Conscious and talking. Escorted to Medical Post Alpha.',
   '03333333-3333-3333-3333-333333333334', '04444444-4444-4444-4444-444444444444', 'acknowledged', now() - interval '11 minutes', NULL),
  ('f1000000-0000-4000-8000-000000000003', 'e1111111-1111-1111-1111-111111111111', 'c2222222-2222-2222-2222-222222222222', 'phone_theft', 'low',
   'Phone snatch reported at Gate B', 'Guardian alarm triggered; device location shared with security.',
   '05555555-5555-5555-5555-555555555552', '03333333-3333-3333-3333-333333333333', 'resolved', now() - interval '26 minutes', now() - interval '15 minutes'),
  ('f1000000-0000-4000-8000-000000000004', 'e1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'gate_breach', 'medium',
   'Fence climbers at Gate A', 'Three people climbed the perimeter fence. Removed by stewards.',
   '03333333-3333-3333-3333-333333333333', '03333333-3333-3333-3333-333333333333', 'resolved', now() - interval '62 minutes', now() - interval '55 minutes'),
  ('f1000000-0000-4000-8000-000000000005', 'e4444444-4444-4444-4444-444444444444', 'c6666666-6666-6666-6666-666666666666', 'medical', 'low',
   'Dehydration case', 'Treated on site.', '04444444-4444-4444-4444-444444444444', '04444444-4444-4444-4444-444444444444', 'resolved',
   now() - interval '30 days' + interval '3 hours', now() - interval '30 days' + interval '3 hours 20 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.alerts (id, event_id, zone_id, alert_type, message, severity, target_audience, auto_generated, created_at) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'e1111111-1111-1111-1111-111111111111', 'c5555555-5555-5555-5555-555555555555', 'density_warning',
   'Main Stage & Pit Barrier is at 4.7 people/m² (warning 4.5). Slow arrivals and send stewards.', 'warning', 'security', true, now() - interval '3 minutes'),
  ('f2000000-0000-4000-8000-000000000002', 'e1111111-1111-1111-1111-111111111111', NULL, 'gate_directive',
   'Open Gate C express lane for the next 15 minutes to spread arrivals.', 'info', 'security', false, now() - interval '9 minutes'),
  ('f2000000-0000-4000-8000-000000000003', 'e1111111-1111-1111-1111-111111111111', NULL, 'custom',
   'Headline act starts at 22:00. Water points are by every gate; look after each other.', 'info', 'attendees_all', false, now() - interval '20 minutes')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------------
-- Cashless wallets
-- --------------------------------------------------------------------------
INSERT INTO public.cashless_wallets (id, user_id, event_id, balance, mpesa_phone) VALUES
  ('f3000000-0000-4000-8000-000000000001', '05555555-5555-5555-5555-555555555551', 'e1111111-1111-1111-1111-111111111111', 1850, '254722998877'),
  ('f3000000-0000-4000-8000-000000000002', '05555555-5555-5555-5555-555555555552', 'e1111111-1111-1111-1111-111111111111', 400, '254733120455'),
  ('f3000000-0000-4000-8000-000000000003', '05555555-5555-5555-5555-555555555553', 'e1111111-1111-1111-1111-111111111111', 3200, '254711450223')
ON CONFLICT DO NOTHING;

INSERT INTO public.transactions (id, wallet_id, event_id, amount, transaction_type, vendor_zone_id, description, mpesa_reference, created_at) VALUES
  ('f4000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001', 'e1111111-1111-1111-1111-111111111111', 2500, 'topup', NULL, 'M-Pesa top-up', 'SKD7H2X9LM', now() - interval '80 minutes'),
  ('f4000000-0000-4000-8000-000000000002', 'f3000000-0000-4000-8000-000000000001', 'e1111111-1111-1111-1111-111111111111', 650, 'purchase', 'ccccccc0-cccc-cccc-cccc-cccccccccccc', 'Nyama choma & soda', NULL, now() - interval '20 minutes'),
  ('f4000000-0000-4000-8000-000000000003', 'f3000000-0000-4000-8000-000000000002', 'e1111111-1111-1111-1111-111111111111', 1000, 'topup', NULL, 'M-Pesa top-up', 'SKD8Q1M3TR', now() - interval '70 minutes'),
  ('f4000000-0000-4000-8000-000000000004', 'f3000000-0000-4000-8000-000000000002', 'e1111111-1111-1111-1111-111111111111', 600, 'purchase', 'ccccccc0-cccc-cccc-cccc-cccccccccccc', 'Two Tusker Lite', NULL, now() - interval '35 minutes'),
  ('f4000000-0000-4000-8000-000000000005', 'f3000000-0000-4000-8000-000000000003', 'e1111111-1111-1111-1111-111111111111', 3500, 'topup', NULL, 'M-Pesa top-up', 'SKD9W4P7ZA', now() - interval '60 minutes'),
  ('f4000000-0000-4000-8000-000000000006', 'f3000000-0000-4000-8000-000000000003', 'e1111111-1111-1111-1111-111111111111', 300, 'purchase', 'ccccccc0-cccc-cccc-cccc-cccccccccccc', 'Samosas & water', NULL, now() - interval '12 minutes')
ON CONFLICT DO NOTHING;

-- --------------------------------------------------------------------------
-- Planning: tasks, suppliers, budget, payments
-- --------------------------------------------------------------------------
INSERT INTO public.event_tasks (id, event_id, title, workstream, owner_name, due_at, status, notes) VALUES
  ('seed_task_01', 'e1111111-1111-1111-1111-111111111111', 'County event permit and NEMA noise licence', 'Permits', 'Wanjiru Kamau', now() - interval '6 days', 'complete', 'Permit NCC/EV/2026/1182 on file.'),
  ('seed_task_02', 'e1111111-1111-1111-1111-111111111111', 'Stage barrier load test signed off', 'Safety', 'Evans Mutua', now() - interval '1 day', 'complete', NULL),
  ('seed_task_03', 'e1111111-1111-1111-1111-111111111111', 'Second relief lane at front pit', 'Safety', 'Evans Mutua', now() + interval '10 minutes', 'in_progress', 'Barrier crew moving 20m of fencing.'),
  ('seed_task_04', 'e1111111-1111-1111-1111-111111111111', 'Matatu drop-off marshals on Aerodrome Rd', 'Transport', 'Kevin Otieno', now() - interval '2 hours', 'blocked', 'Waiting on traffic police confirmation.'),
  ('seed_task_05', 'e1111111-1111-1111-1111-111111111111', 'Artist hospitality riders', 'Production', 'Wanjiru Kamau', now() - interval '3 hours', 'complete', NULL),
  ('seed_task_11', 'e2222222-2222-2222-2222-222222222222', 'Book St John Ambulance (2 units, both days)', 'Medical', 'Dr. Amina Abdi', now() + interval '7 days', 'in_progress', NULL),
  ('seed_task_12', 'e2222222-2222-2222-2222-222222222222', 'Site plan with zone areas for density limits', 'Safety', 'Evans Mutua', now() + interval '10 days', 'not_started', NULL),
  ('seed_task_13', 'e2222222-2222-2222-2222-222222222222', 'Family zone and lost-child point', 'Guest experience', 'Wanjiru Kamau', now() + interval '14 days', 'not_started', NULL),
  ('seed_task_21', 'e5555555-5555-5555-5555-555555555555', 'Fireworks licence (Ministry of Interior)', 'Permits', 'Wanjiru Kamau', now() + interval '8 days', 'in_progress', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_suppliers (id, event_id, name, category, contact_name, contact_phone, agreed_amount, deposit_paid, balance_due, status, arrival_window) VALUES
  ('seed_sup_01', 'e1111111-1111-1111-1111-111111111111', 'Sauti Sound & Light', 'Production', 'Peter Njoroge', '+254 720 111 222', 1800000, 900000, 900000, 'on_site', '08:00–10:00'),
  ('seed_sup_02', 'e1111111-1111-1111-1111-111111111111', 'Ulinzi Guards Ltd (180 stewards)', 'Security', 'Joseph Kariuki', '+254 721 333 444', 1260000, 630000, 630000, 'on_site', '13:00–14:00'),
  ('seed_sup_03', 'e1111111-1111-1111-1111-111111111111', 'St John Ambulance', 'Medical', 'Grace Wairimu', '+254 722 555 666', 240000, 240000, 0, 'on_site', '14:00–15:00'),
  ('seed_sup_04', 'e1111111-1111-1111-1111-111111111111', 'Mama Oliech Catering', 'Food & beverage', 'Susan Oliech', '+254 723 777 888', 0, 0, 0, 'on_site', '12:00–14:00'),
  ('seed_sup_05', 'e1111111-1111-1111-1111-111111111111', 'Barrier King Hire', 'Infrastructure', 'Ali Hassan', '+254 724 999 000', 380000, 190000, 190000, 'on_site', '06:00–09:00'),
  ('seed_sup_11', 'e2222222-2222-2222-2222-222222222222', 'Sauti Sound & Light', 'Production', 'Peter Njoroge', '+254 720 111 222', 3200000, 800000, 2400000, 'contracted', NULL),
  ('seed_sup_12', 'e2222222-2222-2222-2222-222222222222', 'Tent & Canopy Masters', 'Infrastructure', 'Lucy Atieno', '+254 725 121 212', 650000, 0, 650000, 'shortlisted', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_budget_lines (id, event_id, category, description, owner_name, planned_amount, committed_amount, paid_amount, status) VALUES
  ('seed_bud_01', 'e1111111-1111-1111-1111-111111111111', 'Artists', 'Headliner and support fees', 'Wanjiru Kamau', 4500000, 4500000, 2250000, 'committed'),
  ('seed_bud_02', 'e1111111-1111-1111-1111-111111111111', 'Production', 'Sound, lights, stage', 'Wanjiru Kamau', 2000000, 1800000, 900000, 'committed'),
  ('seed_bud_03', 'e1111111-1111-1111-1111-111111111111', 'Safety', 'Stewards, barriers, medical', 'Evans Mutua', 1900000, 1880000, 1060000, 'committed'),
  ('seed_bud_04', 'e1111111-1111-1111-1111-111111111111', 'Venue', 'Nyayo hire and cleaning', 'Wanjiru Kamau', 1200000, 1200000, 1200000, 'paid'),
  ('seed_bud_05', 'e1111111-1111-1111-1111-111111111111', 'Marketing', 'Radio, social, posters', 'Wanjiru Kamau', 800000, 650000, 650000, 'paid'),
  ('seed_bud_11', 'e2222222-2222-2222-2222-222222222222', 'Production', 'Two stages, two days', 'Wanjiru Kamau', 3500000, 3200000, 800000, 'committed'),
  ('seed_bud_12', 'e2222222-2222-2222-2222-222222222222', 'Safety', 'Stewards and medical, both days', 'Evans Mutua', 2400000, 0, 0, 'approved')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_payments (id, event_id, supplier_id, payee_name, description, amount, due_at, paid_at, status) VALUES
  ('seed_pay_01', 'e1111111-1111-1111-1111-111111111111', 'seed_sup_01', 'Sauti Sound & Light', 'Balance on completion', 900000, now() + interval '1 day', NULL, 'due'),
  ('seed_pay_02', 'e1111111-1111-1111-1111-111111111111', 'seed_sup_02', 'Ulinzi Guards Ltd', 'Balance after event', 630000, now() + interval '2 days', NULL, 'planned'),
  ('seed_pay_03', 'e1111111-1111-1111-1111-111111111111', 'seed_sup_05', 'Barrier King Hire', 'Balance', 190000, now() - interval '1 day', NULL, 'overdue'),
  ('seed_pay_04', 'e1111111-1111-1111-1111-111111111111', 'seed_sup_03', 'St John Ambulance', 'Full fee', 240000, now() - interval '5 days', now() - interval '5 days', 'paid'),
  ('seed_pay_11', 'e2222222-2222-2222-2222-222222222222', 'seed_sup_11', 'Sauti Sound & Light', 'Second deposit', 800000, now() + interval '9 days', NULL, 'awaiting_approval')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------------
-- Go / no-go readiness, command decisions, integrations
-- --------------------------------------------------------------------------
INSERT INTO public.event_readiness_checks (id, event_id, area, title, owner_name, status, evidence_note, acknowledged_at) VALUES
  ('seed_ready_01', 'e1111111-1111-1111-1111-111111111111', 'Safety', 'All emergency exits unlocked and staffed', 'Evans Mutua', 'ready', 'Walked at 16:40, photos in drive.', now() - interval '2 hours'),
  ('seed_ready_02', 'e1111111-1111-1111-1111-111111111111', 'Medical', 'Two ambulances and two medical posts on standby', 'Dr. Amina Abdi', 'ready', NULL, now() - interval '2 hours'),
  ('seed_ready_03', 'e1111111-1111-1111-1111-111111111111', 'Gates', 'Scanner phones charged and staff signed in', 'Faith Achieng', 'ready', NULL, now() - interval '100 minutes'),
  ('seed_ready_04', 'e1111111-1111-1111-1111-111111111111', 'Transport', 'Drop-off marshals confirmed', 'Kevin Otieno', 'blocked', 'Traffic police not confirmed.', NULL),
  ('seed_ready_05', 'e1111111-1111-1111-1111-111111111111', 'Comms', 'Radio channels tested with all supervisors', 'Evans Mutua', 'ready', NULL, now() - interval '95 minutes'),
  ('seed_ready_11', 'e2222222-2222-2222-2222-222222222222', 'Safety', 'Zone areas measured for density limits', 'Evans Mutua', 'not_started', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_command_decisions (id, event_id, title, directive, owner_name, audience, priority, status, acknowledged_at, completed_at) VALUES
  ('seed_dec_01', 'e1111111-1111-1111-1111-111111111111', 'Relieve front pit', 'Open relief lane 2 and hold Gate A arrivals to floor south.', 'Evans Mutua', 'Security supervisors', 'critical', 'acknowledged', now() - interval '3 minutes', NULL),
  ('seed_dec_02', 'e1111111-1111-1111-1111-111111111111', 'Spread arrivals', 'Open Gate C express lane for 15 minutes.', 'Wanjiru Kamau', 'Gate team', 'important', 'completed', now() - interval '9 minutes', now() - interval '4 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_integrations (id, event_id, provider, kind, status, last_synced_at, metric_label, metric_value, notes) VALUES
  ('seed_int_01', 'e1111111-1111-1111-1111-111111111111', 'Safaricom M-Pesa (Daraja)', 'payments', 'attention', NULL, 'Mode', 'Credentials not set', 'Add Daraja secrets to enable live STK push.'),
  ('seed_int_02', 'e1111111-1111-1111-1111-111111111111', 'Antigravity Scanner', 'gate_scanning', 'connected', now() - interval '1 minute', 'Scans today', '950+', NULL),
  ('seed_int_03', 'e1111111-1111-1111-1111-111111111111', 'Antigravity Tickets', 'ticketing', 'connected', now() - interval '1 minute', 'Sold', '15,981', NULL),
  ('seed_int_04', 'e1111111-1111-1111-1111-111111111111', 'SMS alerts', 'messaging', 'not_connected', NULL, NULL, NULL, 'Connect an SMS provider for attendee alerts.')
ON CONFLICT (id) DO NOTHING;

-- Waitlist leads from the landing page.
INSERT INTO public.waitlist (full_name, email, company, event_size, message)
SELECT * FROM (VALUES
  ('Njeri Mwangi', 'njeri@sautisolfest.co.ke', 'Sauti Fest', '10,000+', 'Need gate scanning and crowd monitoring for March.'),
  ('Omar Said', 'omar@coastconcerts.co.ke', 'Coast Concerts', '2,000–10,000', 'Interested in cashless bar.')
) v(full_name, email, company, event_size, message)
WHERE NOT EXISTS (SELECT 1 FROM public.waitlist);

COMMIT;

-- ==========================================================================
-- GIVE YOURSELF ACCESS
-- Replace the email below with yours, run it, then sign up in the app with
-- that email and confirm it. You'll land in Pulse Events Kenya as admin.
--
-- INSERT INTO public.org_invites (organization_id, email, full_name, role)
-- VALUES ('a1111111-1111-1111-1111-111111111111', 'you@example.com', 'Your Name', 'org_admin');
-- ==========================================================================
