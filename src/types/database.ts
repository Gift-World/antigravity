export type UserRole = 
  | 'super_admin' 
  | 'org_admin' 
  | 'event_manager' 
  | 'security' 
  | 'medical' 
  | 'vendor' 
  | 'attendee';

export type ZoneType = 
  | 'entry_gate' 
  | 'exit_gate' 
  | 'floor_section' 
  | 'vip' 
  | 'stage' 
  | 'vendor_area' 
  | 'medical_post' 
  | 'parking';

export type EventStatus = 
  | 'draft' 
  | 'published' 
  | 'live' 
  | 'ended' 
  | 'cancelled';

export type TicketStatus = 
  | 'valid' 
  | 'scanned' 
  | 'transferred' 
  | 'refunded' 
  | 'revoked';

export type RiskLevel = 
  | 'safe' 
  | 'elevated' 
  | 'warning' 
  | 'critical';

export type IncidentType = 
  | 'crush_risk' 
  | 'stampede' 
  | 'phone_theft' 
  | 'medical' 
  | 'fight' 
  | 'gate_breach' 
  | 'capacity_exceeded' 
  | 'weather' 
  | 'other';

export type IncidentSeverity = 
  | 'low' 
  | 'medium' 
  | 'high' 
  | 'critical';

export type IncidentStatus = 
  | 'open' 
  | 'acknowledged' 
  | 'responding' 
  | 'resolved' 
  | 'escalated';

export type AlertType = 
  | 'density_warning' 
  | 'density_critical' 
  | 'capacity_threshold' 
  | 'capacity_locked' 
  | 'sos' 
  | 'theft_detected' 
  | 'gate_directive' 
  | 'weather' 
  | 'custom';

export type AlertSeverity = 
  | 'info' 
  | 'warning' 
  | 'critical';

export type TargetAudience = 
  | 'organizer' 
  | 'security' 
  | 'medical' 
  | 'attendees'
  | 'attendees_zone' 
  | 'attendees_all' 
  | 'all';

export type GuardianDeviceStatus = 
  | 'active' 
  | 'stolen' 
  | 'recovered' 
  | 'deactivated';

export interface Organization {
  id: string;
  name: string;
  email: string;
  phone?: string;
  logo_url?: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  /** The Supabase Auth identity, when this is a signed-in production profile. */
  auth_user_id?: string | null;
  organization_id?: string;
  full_name: string;
  email: string;
  phone?: string;
  role: UserRole;
  avatar_url?: string;
  created_at: string;
}

export interface Venue {
  id: string;
  organization_id?: string;
  name: string;
  address?: string;
  city: string;
  latitude?: number;
  longitude?: number;
  total_capacity: number;
  venue_map_url?: string;
  created_at: string;
  zones?: VenueZone[];
}

export interface VenueZone {
  id: string;
  venue_id: string;
  name: string;
  zone_type: ZoneType;
  capacity: number;
  /** Usable standing area. When unset, density assumes capacity / 2 m². */
  area_sqm?: number | null;
  polygon_coords?: [number, number][];
  sort_order: number;
}

export interface TicketTier {
  name: string;
  price: number;
  quantity: number;
  sold: number;
}

export interface SafetyConfig {
  density_warning: number;
  density_critical: number;
  capacity_slow_at: number;
  capacity_stop_at: number;
}

export interface Event {
  id: string;
  organization_id: string;
  venue_id: string;
  title: string;
  description?: string;
  event_date: string;
  doors_open: string;
  event_start: string;
  event_end?: string;
  max_capacity: number;
  current_attendance: number;
  status: EventStatus;
  cover_image_url?: string;
  ticket_tiers: TicketTier[];
  safety_config: SafetyConfig;
  created_at: string;
  updated_at: string;
  venue?: Venue;
}

export type EventTaskStatus = 'not_started' | 'in_progress' | 'blocked' | 'complete';
export type SupplierStatus = 'shortlisted' | 'contracted' | 'confirmed' | 'on_site' | 'cancelled';

export interface EventTask {
  id: string;
  event_id: string;
  title: string;
  workstream: string;
  owner_name: string;
  due_at?: string | null;
  status: EventTaskStatus;
  proof_url?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventSupplier {
  id: string;
  event_id: string;
  name: string;
  category: string;
  contact_name?: string | null;
  contact_phone?: string | null;
  agreed_amount?: number | null;
  deposit_paid?: number | null;
  balance_due?: number | null;
  status: SupplierStatus;
  arrival_window?: string | null;
  created_at: string;
  updated_at: string;
}

export type BudgetLineStatus = 'draft' | 'approved' | 'committed' | 'paid';
export type PaymentStatus = 'planned' | 'awaiting_approval' | 'due' | 'held' | 'paid' | 'overdue';

export interface EventBudgetLine {
  id: string;
  event_id: string;
  category: string;
  description: string;
  owner_name: string;
  planned_amount: number;
  committed_amount: number;
  paid_amount: number;
  status: BudgetLineStatus;
  created_at: string;
  updated_at: string;
}

export interface EventPayment {
  id: string;
  event_id: string;
  supplier_id?: string | null;
  payee_name: string;
  description: string;
  amount: number;
  due_at?: string | null;
  paid_at?: string | null;
  status: PaymentStatus;
  created_at: string;
  updated_at: string;
}

/** A person's scoped workspace inside one event. This is deliberately separate
 * from their organisation-level user role: a production lead can work on one
 * concert without receiving access to every event in the organisation. */
export type EventWorkspace =
  | 'owner'
  | 'event_control'
  | 'finance'
  | 'production'
  | 'safety'
  | 'gate_ops'
  | 'supplier'
  | 'guest_experience';

export type EventMembershipStatus = 'active' | 'invited' | 'suspended';

export interface EventMembership {
  id: string;
  event_id: string;
  user_id: string;
  workspace: EventWorkspace;
  status: EventMembershipStatus;
  scope_label?: string | null;
  invited_by?: string | null;
  last_active_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccessAuditLog {
  id: string;
  event_id?: string | null;
  actor_id?: string | null;
  action: string;
  target_name?: string | null;
  detail?: string | null;
  created_at: string;
}

export interface EventAccessInvite {
  id: string;
  event_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  workspace: EventWorkspace;
  scope_label?: string | null;
  status: 'invited' | 'revoked' | 'accepted';
  invited_by?: string | null;
  created_at: string;
}

export type ReadinessCheckStatus = 'not_started' | 'pending' | 'ready' | 'blocked';
export type CommandDecisionStatus = 'draft' | 'issued' | 'acknowledged' | 'completed';
export type CommandDecisionPriority = 'routine' | 'important' | 'critical';
export type EventIntegrationKind = 'ticketing' | 'gate_scanning' | 'payments' | 'messaging';
export type EventIntegrationStatus = 'not_connected' | 'connected' | 'attention';

/** A launch-critical, evidence-backed condition. An event may only be cleared
 * when its owner can see every blocking condition and its accountable owner. */
export interface EventReadinessCheck {
  id: string;
  event_id: string;
  area: string;
  title: string;
  owner_name: string;
  status: ReadinessCheckStatus;
  evidence_note?: string | null;
  due_at?: string | null;
  acknowledged_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** A time-stamped command issued from event control, separate from an alert.
 * This gives an owner an auditable answer to: who decided what, and who acted? */
export interface EventCommandDecision {
  id: string;
  event_id: string;
  title: string;
  directive: string;
  owner_name: string;
  audience: string;
  priority: CommandDecisionPriority;
  status: CommandDecisionStatus;
  issued_by?: string | null;
  acknowledged_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** A live source feeding Event HQ. Provider data is deliberately labelled so
 * an organiser knows whether a number is connected or manually reconciled. */
export interface EventIntegration {
  id: string;
  event_id: string;
  provider: string;
  kind: EventIntegrationKind;
  status: EventIntegrationStatus;
  last_synced_at?: string | null;
  metric_label?: string | null;
  metric_value?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: string;
  event_id: string;
  attendee_id?: string;
  tier: string;
  price: number;
  currency: string;
  qr_code_hash: string;
  device_fingerprint?: string;
  status: TicketStatus;
  purchased_at: string;
  scanned_at?: string | null;
  scanned_by?: string | null;
  gate_id?: string | null;
  mpesa_transaction_id?: string;
  event?: Event;
  attendee?: User;
}

export interface ZoneDensityReading {
  id: string;
  event_id: string;
  zone_id: string;
  timestamp: string;
  estimated_count: number;
  density_per_sqm: number;
  risk_level: RiskLevel;
  source: 'scan_count' | 'ble_mesh' | 'manual' | 'camera';
  zone?: VenueZone;
}

export interface Incident {
  id: string;
  event_id: string;
  zone_id?: string | null;
  incident_type: IncidentType;
  severity: IncidentSeverity;
  title: string;
  description?: string;
  reported_by?: string | null;
  assigned_to?: string | null;
  status: IncidentStatus;
  latitude?: number;
  longitude?: number;
  metadata?: Record<string, any>;
  created_at: string;
  resolved_at?: string | null;
  zone?: VenueZone;
  reporter?: User;
  assignee?: User;
}

export interface Alert {
  id: string;
  event_id: string;
  alert_type: AlertType;
  zone_id?: string | null;
  message: string;
  severity: AlertSeverity;
  target_audience: TargetAudience;
  auto_generated: boolean;
  acknowledged_by?: string | null;
  acknowledged_at?: string | null;
  created_at: string;
  zone?: VenueZone;
}

export interface GateScan {
  id: string;
  event_id: string;
  gate_id: string;
  ticket_id: string;
  scanned_by?: string | null;
  direction: 'in' | 'out';
  scanned_at: string;
  gate?: VenueZone;
  ticket?: Ticket;
}

export interface GuardianDevice {
  id: string;
  user_id: string;
  event_id: string;
  device_name?: string;
  device_fingerprint: string;
  ble_identifier?: string;
  paired_wristband_id?: string;
  guardian_mode_active: boolean;
  last_known_lat?: number;
  last_known_lng?: number;
  last_ping?: string;
  status: GuardianDeviceStatus;
  activated_at: string;
}

export interface CashlessWallet {
  id: string;
  user_id: string;
  event_id: string;
  balance: number;
  currency: string;
  mpesa_phone?: string;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  wallet_id: string;
  event_id: string;
  amount: number;
  transaction_type: 'topup' | 'purchase' | 'refund';
  vendor_zone_id?: string | null;
  description?: string;
  mpesa_reference?: string;
  created_at: string;
}

export interface WaitlistEntry {
  id: string;
  full_name: string;
  email: string;
  company?: string;
  event_size?: string;
  message?: string;
  created_at: string;
}

export interface StaffShift {
  id: string;
  event_id: string;
  user_id: string;
  started_at: string;
  ended_at?: string | null;
  rate_per_hour: number;
  status: 'open' | 'closed' | 'paid';
  payout_id?: string | null;
  created_at: string;
}

export interface Payout {
  id: string;
  event_id: string;
  kind: 'organiser' | 'supplier' | 'staff';
  payee_name: string;
  phone?: string | null;
  amount: number;
  reference_id?: string | null;
  status: 'requested' | 'sent' | 'failed' | 'cancelled';
  mpesa_receipt?: string | null;
  requested_by?: string | null;
  created_at: string;
  sent_at?: string | null;
}
