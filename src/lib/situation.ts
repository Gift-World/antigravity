// src/lib/situation.ts
// Turns raw event data into the one thing an operator needs: "is anyone at
// risk, where, how soon, and what do I do?". Pure functions, no I/O, so the
// control room, the steward app and tests all read the same answer.
import type { Event, VenueZone, ZoneDensityReading, Incident, EventCommandDecision } from '@/types/database';

export type Level = 'calm' | 'watch' | 'act';

export interface ZoneState {
  zone: VenueZone;
  density: number | null;
  people: number | null;
  trendPerMin: number;
  minutesToCritical: number | null;
  staleMinutes: number | null;
  level: Level;
  history: number[];
}

export interface ActionChoice {
  id: string;
  label: string;
  primary?: boolean;
}

export interface ActionItem {
  id: string;
  kind: 'density' | 'stale' | 'gate' | 'capacity' | 'incident';
  level: Level;
  /** Lower = more urgent. Roughly "minutes until someone could get hurt". */
  urgency: number;
  area: string;
  title: string;
  detail: string;
  when?: string;
  choices: ActionChoice[];
  zoneId?: string;
  incidentId?: string;
  handled?: { label: string; at: string };
}

export interface Situation {
  level: Level;
  headline: string;
  sub: string;
  zones: ZoneState[];
  items: ActionItem[];
  inside: number;
  capacityPct: number;
}

const CROWD_TYPES = new Set(['stage', 'floor_section', 'vip', 'vendor_area', 'medical_post']);
const STALE_AFTER_MIN = 15;
const HANDLED_FOR_MIN = 15;

export function zoneArea(zone: VenueZone): number {
  return zone.area_sqm && zone.area_sqm > 0 ? zone.area_sqm : Math.max(zone.capacity / 2, 1);
}

/** Least-squares slope (per minute) of density over the recent window. */
function trendPerMinute(points: { t: number; d: number }[]): number {
  if (points.length < 2) return 0;
  const n = points.length;
  const t0 = points[0].t;
  const xs = points.map((p) => (p.t - t0) / 60000);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, p) => a + p.d, 0) / n;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (points[i].d - my);
    den += (x - mx) * (x - mx);
  });
  return den === 0 ? 0 : num / den;
}

export function shortName(name: string): string {
  return name.replace(/\s*\(.*\)\s*/, '').trim() || name;
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function computeZoneStates(event: Event | undefined, readings: ZoneDensityReading[], now = Date.now()): ZoneState[] {
  const zones = event?.venue?.zones || [];
  const warn = event?.safety_config?.density_warning ?? 4.5;
  const crit = event?.safety_config?.density_critical ?? 5.5;
  const forEvent = readings.filter((r) => !event || r.event_id === event.id);

  return zones.map((zone) => {
    const mine = forEvent
      .filter((r) => r.zone_id === zone.id)
      .map((r) => ({ t: new Date(r.timestamp).getTime(), d: Number(r.density_per_sqm), c: r.estimated_count }))
      .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.d))
      .sort((a, b) => a.t - b.t);
    const latest = mine[mine.length - 1];
    const recent = mine.filter((p) => latest && p.t >= latest.t - 20 * 60000);
    const slope = trendPerMinute(recent.length >= 3 ? recent : mine.slice(-6));
    const density = latest ? latest.d : null;
    const staleMinutes = latest ? Math.round((now - latest.t) / 60000) : null;

    let minutesToCritical: number | null = null;
    if (density !== null) {
      if (density >= crit) minutesToCritical = 0;
      else if (slope > 0.005) minutesToCritical = Math.min(180, (crit - density) / slope);
    }

    let level: Level = 'calm';
    if (density !== null && CROWD_TYPES.has(zone.zone_type)) {
      if (density >= warn || (minutesToCritical !== null && minutesToCritical <= 10)) level = 'act';
      else if (density >= warn * 0.67 || (minutesToCritical !== null && minutesToCritical <= 30)) level = 'watch';
    }

    return {
      zone,
      density,
      people: latest ? latest.c : null,
      trendPerMin: slope,
      minutesToCritical,
      staleMinutes,
      level,
      history: mine.slice(-12).map((p) => p.d),
    };
  });
}

function reliefLabel(zone: VenueZone): string {
  if (zone.zone_type === 'stage') return 'Open relief lane';
  if (zone.zone_type === 'vendor_area') return 'Close queue entry';
  return `Pause entry to ${shortName(zone.name)}`;
}

export function buildSituation(params: {
  event: Event | undefined;
  readings: ZoneDensityReading[];
  incidents: Incident[];
  decisions: EventCommandDecision[];
  gateRates: Record<string, { in: number; out: number }>;
  now?: number;
}): Situation {
  const { event, readings, incidents, decisions, gateRates } = params;
  const now = params.now ?? Date.now();
  const zones = computeZoneStates(event, readings, now);
  const crit = event?.safety_config?.density_critical ?? 5.5;
  const items: ActionItem[] = [];
  const inside = event?.current_attendance ?? 0;
  const capacityPct = event && event.max_capacity > 0 ? Math.round((100 * inside) / event.max_capacity) : 0;

  const recentDecision = (area: string) =>
    decisions
      .filter((d) => d.event_id === event?.id && d.audience === area && now - new Date(d.created_at).getTime() < HANDLED_FOR_MIN * 60000)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  // 1. Crowd density, ranked by predicted time to critical.
  for (const z of zones) {
    if (!CROWD_TYPES.has(z.zone.zone_type) || z.density === null) continue;
    const area = shortName(z.zone.name);
    const done = recentDecision(area);
    if (z.level === 'calm' && !done) continue;
    const mtc = z.minutesToCritical;
    const rising = z.trendPerMin > 0.005;
    const title =
      z.density >= crit
        ? `${area} is over the safe limit at ${z.density.toFixed(1)} people/m².`
        : mtc !== null && mtc <= 30
        ? `${area} reaches critical in about ${Math.max(1, Math.round(mtc))} min.`
        : `${area} is busy at ${z.density.toFixed(1)} people/m²${rising ? ' and rising slowly' : ''}.`;
    const detailText = `${z.density.toFixed(1)} people/m²${rising ? `, rising ${(z.trendPerMin * 5).toFixed(1)} every 5 min` : z.trendPerMin < -0.005 ? ', easing' : ', steady'}${z.people !== null ? ` · about ${z.people.toLocaleString('en-KE')} people` : ''}.`;
    items.push({
      id: `density:${z.zone.id}`,
      kind: 'density',
      level: done ? 'watch' : z.level,
      urgency: done ? 50 : mtc ?? (z.level === 'act' ? 5 : 40),
      area,
      title,
      detail: detailText,
      zoneId: z.zone.id,
      choices: [
        { id: 'relief', label: reliefLabel(z.zone), primary: true },
        { id: 'stewards', label: 'Send stewards' },
      ],
      handled: done ? { label: done.title, at: clockTime(done.created_at) } : undefined,
    });
  }

  // 2. Blind spots: a crowd zone nobody has counted recently.
  if (event?.status === 'live') {
    for (const z of zones) {
      if (!CROWD_TYPES.has(z.zone.zone_type) || z.zone.zone_type === 'medical_post') continue;
      if (z.staleMinutes === null || z.staleMinutes >= STALE_AFTER_MIN) {
        const area = shortName(z.zone.name);
        items.push({
          id: `stale:${z.zone.id}`,
          kind: 'stale',
          level: 'watch',
          urgency: 35,
          area,
          title: z.staleMinutes === null ? `No count yet from ${area}.` : `No count from ${area} for ${z.staleMinutes} min.`,
          detail: 'An area nobody is counting is an area you cannot see.',
          zoneId: z.zone.id,
          choices: [{ id: 'ask_count', label: 'Ask steward for a count', primary: true }],
        });
      }
    }
  }

  // 3. Gate balance: spread arrivals before queues push people together.
  // VIP / artist lanes are not general entrances: never send the public there.
  const gates = (event?.venue?.zones || []).filter((z) => z.zone_type === 'entry_gate' && !/vip|artist|staff/i.test(z.name));
  const rated = gates.map((g) => ({ g, rate: gateRates[g.id]?.in ?? 0 })).filter((x) => x.rate > 0);
  if (rated.length >= 2) {
    const busiest = rated.reduce((a, b) => (b.rate > a.rate ? b : a));
    const quietest = rated.reduce((a, b) => (b.rate < a.rate ? b : a));
    if (busiest.rate >= 40 && busiest.rate >= quietest.rate * 1.6) {
      const done = recentDecision(shortName(busiest.g.name));
      items.push({
        id: `gate:${busiest.g.id}`,
        kind: 'gate',
        level: 'watch',
        urgency: done ? 55 : 30,
        area: shortName(busiest.g.name),
        title: `${shortName(busiest.g.name)} takes ${Math.round(busiest.rate)}/min, ${shortName(quietest.g.name)} only ${Math.round(quietest.rate)}/min.`,
        detail: 'Long queues push people together outside the gates.',
        choices: [{ id: 'redirect', label: `Send arrivals to ${shortName(quietest.g.name)}`, primary: true }],
        handled: done ? { label: done.title, at: clockTime(done.created_at) } : undefined,
      });
    }
  }

  // 4. Venue capacity.
  if (event && event.max_capacity > 0) {
    const slow = event.safety_config?.capacity_slow_at ?? 0.9;
    const stop = event.safety_config?.capacity_stop_at ?? 0.98;
    const ratio = inside / event.max_capacity;
    if (ratio >= slow) {
      items.push({
        id: 'capacity',
        kind: 'capacity',
        level: ratio >= stop ? 'act' : 'watch',
        urgency: ratio >= stop ? 3 : 20,
        area: 'Venue',
        title: ratio >= stop ? 'Venue is at safe capacity. Gates are refusing entry.' : `Venue is ${Math.round(ratio * 100)}% full.`,
        detail: `${inside.toLocaleString('en-KE')} of ${event.max_capacity.toLocaleString('en-KE')} inside.`,
        choices: [{ id: 'slow_gates', label: ratio >= stop ? 'Tell queues to wait' : 'Slow entry at all gates', primary: true }],
      });
    }
  }

  // 5. Open incidents.
  for (const inc of incidents) {
    if (event && inc.event_id !== event.id) continue;
    if (inc.status === 'resolved') continue;
    // A crush-risk report about a zone we already track is the same problem:
    // fold it into that zone's card instead of showing two.
    const sameProblem = inc.zone_id && ['crush_risk', 'stampede', 'capacity_exceeded'].includes(inc.incident_type)
      ? items.find((i) => i.kind === 'density' && i.zoneId === inc.zone_id)
      : undefined;
    if (sameProblem) {
      sameProblem.incidentId = inc.id;
      sameProblem.detail = `${sameProblem.detail} Reported: ${inc.title.toLowerCase()}.`;
      if (!sameProblem.handled) sameProblem.level = 'act';
      sameProblem.urgency = Math.min(sameProblem.urgency, inc.severity === 'critical' ? 2 : 8);
      continue;
    }
    const zone = (event?.venue?.zones || []).find((z) => z.id === inc.zone_id);
    const sev = inc.severity;
    const mins = Math.max(0, Math.round((now - new Date(inc.created_at).getTime()) / 60000));
    items.push({
      id: `incident:${inc.id}`,
      kind: 'incident',
      level: sev === 'critical' || sev === 'high' ? 'act' : 'watch',
      urgency: sev === 'critical' ? 2 : sev === 'high' ? 8 : sev === 'medium' ? 25 : 45,
      area: zone ? shortName(zone.name) : 'Venue',
      title: inc.title,
      detail: inc.description || '',
      when: mins === 0 ? 'just now' : `${mins} min ago`,
      incidentId: inc.id,
      zoneId: inc.zone_id || undefined,
      choices:
        inc.status === 'open'
          ? [{ id: 'acknowledge', label: 'On it', primary: true }, { id: 'resolve', label: 'Mark resolved' }]
          : [{ id: 'resolve', label: 'Mark resolved', primary: true }],
    });
  }

  items.sort((a, b) => a.urgency - b.urgency);
  const active = items.filter((i) => !i.handled);
  const acts = active.filter((i) => i.level === 'act');
  const watches = active.filter((i) => i.level === 'watch');
  const level: Level = acts.length ? 'act' : watches.length ? 'watch' : 'calm';

  // A zone still over the limit stays visible even after someone acted on it:
  // the honest message is "action under way", never "nothing critical".
  const inProgress = items.filter((i) => i.handled && i.kind === 'density' && zones.find((z) => z.zone.id === i.zoneId)?.level === 'act');
  const effective: Level = level === 'calm' && inProgress.length ? 'watch' : level;

  let headline = 'All calm. Nothing needs you right now.';
  if (effective === 'act') headline = `Act now: ${acts[0].title}`;
  else if (inProgress.length) headline = `${inProgress[0].handled!.label} at ${inProgress[0].area}. Watching it ease${watches.length ? `, plus ${watches.length} more` : ''}.`;
  else if (effective === 'watch') headline = watches.length === 1 ? `Watch: ${watches[0].title}` : `Watching ${watches.length} things. Nothing critical.`;

  const atRisk = zones.filter((z) => z.level === 'act').length;
  const sub = event
    ? `${inside.toLocaleString('en-KE')} inside · ${capacityPct}% of capacity${atRisk ? ` · ${atRisk} zone${atRisk > 1 ? 's' : ''} at risk` : ''}`
    : '';

  return { level: effective, headline, sub, zones, items, inside, capacityPct };
}

// ---------------------------------------------------------------------------
// Exit plan. Most crushes happen when everyone leaves at once. The plan:
//   * give every crowd zone ONE exit, balancing people across exits, so
//     streams never cross;
//   * release in waves about 5 minutes apart: back and side zones first, the
//     stage front last (it can only move once the space behind it clears).
// ---------------------------------------------------------------------------
export interface ExitAssignment {
  zone: VenueZone;
  people: number;
  exit: VenueZone;
}
export interface ExitWave {
  number: number;
  startsInMin: number;
  zones: ExitAssignment[];
  people: number;
}

const RELEASE_ORDER: Record<string, number> = { vendor_area: 0, vip: 1, floor_section: 2, medical_post: 3, stage: 4 };

export function planExit(event: Event | undefined, zoneStates: ZoneState[], waveGapMin = 5, waves = 3): ExitWave[] {
  const zones = event?.venue?.zones || [];
  const exits = zones.filter((z) => z.zone_type === 'exit_gate' || (z.zone_type === 'entry_gate' && !/vip|artist|staff/i.test(z.name)));
  if (!exits.length) return [];
  const crowd = zoneStates
    .filter((z) => z.zone.zone_type in RELEASE_ORDER && z.zone.zone_type !== 'medical_post')
    .map((z) => ({ zone: z.zone, people: Math.max(0, Math.round(z.people ?? 0)) }));
  if (!crowd.length) return [];

  // Biggest zones claim the least-loaded exit first.
  const load = new Map(exits.map((e) => [e.id, 0]));
  const assigned: ExitAssignment[] = [...crowd]
    .sort((a, b) => b.people - a.people)
    .map((c) => {
      const exit = exits.reduce((best, e) => (load.get(e.id)! < load.get(best.id)! ? e : best));
      load.set(exit.id, load.get(exit.id)! + c.people);
      return { ...c, exit };
    });

  // Order by release priority, then split into waves of roughly equal size.
  const ordered = assigned.sort((a, b) => (RELEASE_ORDER[a.zone.zone_type] ?? 2) - (RELEASE_ORDER[b.zone.zone_type] ?? 2) || a.people - b.people);
  const total = ordered.reduce((s, a) => s + a.people, 0) || 1;
  const target = total / Math.min(waves, ordered.length);
  const out: ExitWave[] = [];
  let current: ExitAssignment[] = [];
  let sum = 0;
  ordered.forEach((a, i) => {
    current.push(a);
    sum += a.people;
    const isLast = i === ordered.length - 1;
    const nextIsStage = ordered[i + 1]?.zone.zone_type === 'stage';
    if (isLast || (sum >= target && out.length < waves - 1) || (nextIsStage && out.length < waves - 1 && current.length > 0)) {
      out.push({ number: out.length + 1, startsInMin: out.length * waveGapMin, zones: current, people: sum });
      current = [];
      sum = 0;
    }
  });
  return out;
}
