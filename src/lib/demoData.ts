// src/lib/demoData.ts
// A realistic live event for demo mode (no database connected), so anyone
// trying Antigravity sees a working control room instead of empty screens.
// Nothing here is ever written to a real database.
import {
  Organization,
  User,
  Venue,
  VenueZone,
  Event,
  Ticket,
  ZoneDensityReading,
  Incident,
  Alert,
  CashlessWallet,
  Transaction,
  EventTask,
  EventSupplier,
  EventBudgetLine,
  EventPayment,
  EventReadinessCheck,
  RiskLevel,
} from '@/types/database';

const ORG = 'd0000000-0000-4000-8000-000000000001';
const VENUE = 'd0000000-0000-4000-8000-000000000010';
const EVENT = 'd0000000-0000-4000-8000-000000000100';
export const DEMO_ADMIN_ID = 'd0000000-0000-4000-8000-00000000a001';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600000).toISOString();
const zid = (n: number) => `d0000000-0000-4000-8000-1${String(n).padStart(11, '0')}`;

const zoneSpecs: [string, VenueZone['zone_type'], number, number][] = [
  ['Gate A (North Turnstiles)', 'entry_gate', 2500, 300],
  ['Gate B (East Entrance)', 'entry_gate', 2500, 300],
  ['Gate C (South Express)', 'entry_gate', 2000, 250],
  ['Gate D (VIP Fast Track)', 'entry_gate', 1000, 150],
  ['Main Stage & Pit Barrier', 'stage', 1500, 650],
  ['Main Floor North (Front)', 'floor_section', 3500, 1700],
  ['Main Floor South', 'floor_section', 4500, 2400],
  ['VIP Lounge East', 'vip', 1200, 700],
  ['VIP Lounge West', 'vip', 1200, 700],
  ['Medical Post Alpha', 'medical_post', 100, 80],
  ['Medical Post Bravo', 'medical_post', 100, 80],
  ['Food & Cashless Bar Court', 'vendor_area', 1800, 1100],
  ['Emergency Exits North', 'exit_gate', 4000, 800],
];

/** Demo density curve per zone index (1-based), as a function of p in [0,1]
 * over the last two hours. The stage pit builds towards a warning. */
export function demoDensityAt(index: number, p: number): number {
  const curves: Record<number, (p: number) => number> = {
    5: (q) => 0.6 + 4.1 * Math.pow(q, 1.4),
    6: (q) => 0.5 + 3.1 * q,
    7: (q) => 0.3 + 2.1 * q,
    8: (q) => 0.2 + 1.5 * q,
    9: (q) => 0.2 + 1.2 * q,
    12: (q) => 0.4 + 2.5 * Math.sin(q * Math.PI),
  };
  const f = curves[index] || ((q: number) => 0.2 + 0.3 * q);
  return Math.round(f(p) * 100) / 100;
}

export function buildDemoDataset() {
  const now = new Date().toISOString();

  const zones: VenueZone[] = zoneSpecs.map(([name, zone_type, capacity, area_sqm], i) => ({
    id: zid(i + 1),
    venue_id: VENUE,
    name,
    zone_type,
    capacity,
    area_sqm,
    sort_order: i + 1,
  }));

  const venue: Venue = {
    id: VENUE,
    organization_id: ORG,
    name: 'Nyayo National Stadium',
    address: 'Mombasa Rd, Nairobi',
    city: 'Nairobi',
    total_capacity: 30000,
    created_at: now,
    zones,
  };

  const organization: Organization = {
    id: ORG,
    name: 'Pulse Events Kenya (demo)',
    email: 'demo@antigravity.ke',
    phone: '+254 700 000 000',
    created_at: now,
    updated_at: now,
  };

  const users: User[] = [
    { id: DEMO_ADMIN_ID, organization_id: ORG, full_name: 'Wanjiru Kamau', email: 'ops@demo.ke', role: 'super_admin', created_at: now },
    { id: 'd0000000-0000-4000-8000-00000000a002', organization_id: ORG, full_name: 'Otieno Barasa', email: 'security@demo.ke', role: 'security', created_at: now },
    { id: 'd0000000-0000-4000-8000-00000000a003', organization_id: ORG, full_name: 'Dr. Amina Hassan', email: 'medical@demo.ke', role: 'medical', created_at: now },
  ];

  const event: Event = {
    id: EVENT,
    organization_id: ORG,
    venue_id: VENUE,
    title: 'Nairobi Sounds Live',
    description: 'Afrobeats and Gengetone night with 12 acts across one main stage.',
    event_date: now.slice(0, 10),
    doors_open: minutesAgo(90),
    event_start: minutesAgo(30),
    event_end: hoursFromNow(4),
    max_capacity: 22000,
    current_attendance: 14286,
    status: 'live',
    ticket_tiers: [
      { name: 'Regular', price: 1500, quantity: 18000, sold: 15210 },
      { name: 'VIP', price: 5000, quantity: 3500, sold: 2980 },
      { name: 'VVIP Table', price: 25000, quantity: 60, sold: 41 },
    ],
    safety_config: { density_warning: 4.5, density_critical: 5.5, capacity_slow_at: 0.9, capacity_stop_at: 0.98 },
    created_at: now,
    updated_at: now,
    venue,
  };

  // Two hours of steward counts, every 5 minutes, per crowd zone.
  const risk = (d: number): RiskLevel => (d >= 5.5 ? 'critical' : d >= 4.5 ? 'warning' : d >= 3 ? 'elevated' : 'safe');
  const densityReadings: ZoneDensityReading[] = [];
  zones.forEach((z, i) => {
    if (['entry_gate', 'exit_gate'].includes(z.zone_type)) return;
    for (let step = 0; step <= 24; step++) {
      const d = demoDensityAt(i + 1, step / 24);
      densityReadings.push({
        id: `demo_dr_${i + 1}_${step}`,
        event_id: EVENT,
        zone_id: z.id,
        timestamp: minutesAgo(120 - step * 5),
        estimated_count: Math.round(d * (z.area_sqm || z.capacity / 2)),
        density_per_sqm: d,
        risk_level: risk(d),
        source: 'manual',
      });
    }
  });
  densityReadings.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const tiers = ['Regular', 'Regular', 'Regular', 'VIP'];
  const tickets: Ticket[] = Array.from({ length: 40 }, (_, i) => {
    const scanned = i % 3 !== 0;
    return {
      id: `d0000000-0000-4000-8000-${String(900000000000 + i)}`,
      event_id: EVENT,
      attendee_id: i === 0 ? DEMO_ADMIN_ID : undefined,
      tier: i === 0 ? 'VIP' : tiers[i % tiers.length],
      price: i === 0 ? 5000 : tiers[i % tiers.length] === 'VIP' ? 5000 : 1500,
      currency: 'KES',
      qr_code_hash: `demo${String(i).padStart(4, '0')}`.padEnd(64, 'a'),
      status: i === 0 ? 'valid' : scanned ? 'scanned' : 'valid',
      purchased_at: minutesAgo(60 * 24 * (i % 9 + 1)),
      scanned_at: i !== 0 && scanned ? minutesAgo(5 + i) : null,
      gate_id: i !== 0 && scanned ? zones[i % 4].id : null,
      mpesa_transaction_id: `QK${(7340000 + i * 13).toString(36).toUpperCase()}`,
    };
  });

  const incidents: Incident[] = [
    {
      id: 'demo_inc_1', event_id: EVENT, zone_id: zones[4].id, incident_type: 'crush_risk', severity: 'high',
      title: 'Pressure building at stage barrier', description: 'Steward count 3,520 in front pit. Relief lane requested.',
      status: 'responding', created_at: minutesAgo(4),
    },
    {
      id: 'demo_inc_2', event_id: EVENT, zone_id: zones[11].id, incident_type: 'medical', severity: 'medium',
      title: 'Guest fainted near bar court', description: 'Conscious, escorted to Medical Post Alpha.',
      status: 'acknowledged', created_at: minutesAgo(11),
    },
    {
      id: 'demo_inc_3', event_id: EVENT, zone_id: zones[1].id, incident_type: 'phone_theft', severity: 'low',
      title: 'Phone snatch reported at Gate B', description: 'Guardian alarm triggered; device location shared.',
      status: 'resolved', created_at: minutesAgo(26), resolved_at: minutesAgo(15),
    },
  ];

  const alerts: Alert[] = [
    {
      id: 'demo_al_1', event_id: EVENT, zone_id: zones[4].id, alert_type: 'density_warning', severity: 'warning',
      message: 'Main Stage & Pit Barrier is at 4.7 people/m² (warning 4.5). Slow arrivals and send stewards.',
      target_audience: 'security', auto_generated: true, created_at: minutesAgo(3),
    },
    {
      id: 'demo_al_2', event_id: EVENT, zone_id: null, alert_type: 'custom', severity: 'info',
      message: 'Headline act starts at 22:00. Water points are by every gate. Look after each other.',
      target_audience: 'attendees_all', auto_generated: false, created_at: minutesAgo(6),
    },
  ];

  const wallet: CashlessWallet = {
    id: 'demo_wallet', user_id: DEMO_ADMIN_ID, event_id: EVENT, balance: 1850, currency: 'KES',
    mpesa_phone: '254712345678', created_at: minutesAgo(80), updated_at: minutesAgo(20),
  };
  const transactions: Transaction[] = [
    { id: 'demo_tx_1', wallet_id: wallet.id, event_id: EVENT, amount: 2500, transaction_type: 'topup', description: 'M-Pesa top-up', mpesa_reference: 'QKD7H2X9LM', created_at: minutesAgo(80) },
    { id: 'demo_tx_2', wallet_id: wallet.id, event_id: EVENT, amount: 650, transaction_type: 'purchase', vendor_zone_id: zones[11].id, description: 'Nyama choma & soda', created_at: minutesAgo(20) },
  ];

  const task = (id: string, title: string, workstream: string, owner: string, status: EventTask['status']): EventTask => ({
    id, event_id: EVENT, title, workstream, owner_name: owner, status, due_at: hoursFromNow(-2), created_at: now, updated_at: now,
  });
  const eventTasks: EventTask[] = [
    task('demo_task_1', 'County event permit and NEMA noise licence', 'Permits', 'Wanjiru', 'complete'),
    task('demo_task_2', 'Stage barrier load test signed off', 'Safety', 'Otieno', 'complete'),
    task('demo_task_3', 'Second relief lane at front pit', 'Safety', 'Otieno', 'in_progress'),
    task('demo_task_4', 'Matatu drop-off marshals on Mombasa Rd', 'Transport', 'Kevin', 'blocked'),
  ];

  const supplier = (id: string, name: string, category: string, agreed: number, paid: number, status: EventSupplier['status']): EventSupplier => ({
    id, event_id: EVENT, name, category, agreed_amount: agreed, deposit_paid: paid, balance_due: agreed - paid, status,
    arrival_window: '14:00–16:00', created_at: now, updated_at: now,
  });
  const eventSuppliers: EventSupplier[] = [
    supplier('demo_sup_1', 'Sauti Sound & Light', 'Production', 1800000, 900000, 'on_site'),
    supplier('demo_sup_2', 'Ulinzi Guards Ltd (180 stewards)', 'Security', 1260000, 630000, 'on_site'),
    supplier('demo_sup_3', 'St John Ambulance', 'Medical', 240000, 240000, 'confirmed'),
    supplier('demo_sup_4', 'Mama Oliech Catering', 'Food & beverage', 0, 0, 'contracted'),
  ];

  const line = (id: string, category: string, description: string, planned: number, committed: number, paid: number, status: EventBudgetLine['status']): EventBudgetLine => ({
    id, event_id: EVENT, category, description, owner_name: 'Wanjiru', planned_amount: planned, committed_amount: committed, paid_amount: paid, status, created_at: now, updated_at: now,
  });
  const eventBudgetLines: EventBudgetLine[] = [
    line('demo_bud_1', 'Production', 'Sound, lights, stage', 2000000, 1800000, 900000, 'committed'),
    line('demo_bud_2', 'Safety', 'Stewards, barriers, medical', 1600000, 1500000, 870000, 'committed'),
    line('demo_bud_3', 'Artists', 'Headliner and support fees', 4500000, 4500000, 2250000, 'committed'),
  ];

  const eventPayments: EventPayment[] = [
    { id: 'demo_pay_1', event_id: EVENT, supplier_id: 'demo_sup_1', payee_name: 'Sauti Sound & Light', description: 'Balance on completion', amount: 900000, due_at: hoursFromNow(28), status: 'due', created_at: now, updated_at: now },
  ];

  const check = (id: string, area: string, title: string, owner: string, status: EventReadinessCheck['status']): EventReadinessCheck => ({
    id, event_id: EVENT, area, title, owner_name: owner, status, created_at: now, updated_at: now,
  });
  const readinessChecks: EventReadinessCheck[] = [
    check('demo_ready_1', 'Safety', 'All emergency exits unlocked and staffed', 'Otieno', 'ready'),
    check('demo_ready_2', 'Medical', 'Two ambulances on standby', 'Dr. Amina', 'ready'),
    check('demo_ready_3', 'Gates', 'Scanner devices charged and signed in', 'Otieno', 'ready'),
    check('demo_ready_4', 'Transport', 'Drop-off marshals confirmed', 'Kevin', 'blocked'),
  ];

  return {
    organization,
    users,
    currentUser: users[0],
    venues: [venue],
    events: [event],
    activeEventId: EVENT,
    tickets,
    densityReadings,
    incidents,
    alerts,
    wallets: { [DEMO_ADMIN_ID]: wallet } as Record<string, CashlessWallet>,
    transactions,
    eventTasks,
    eventSuppliers,
    eventBudgetLines,
    eventPayments,
    readinessChecks,
    scansPerMinuteByGate: {
      [zones[0].id]: { in: 46, out: 3 },
      [zones[1].id]: { in: 58, out: 5 },
      [zones[2].id]: { in: 31, out: 2 },
      [zones[3].id]: { in: 12, out: 1 },
    } as Record<string, { in: number; out: number }>,
  };
}
