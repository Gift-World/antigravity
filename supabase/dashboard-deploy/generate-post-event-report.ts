// Single-file build for the Supabase dashboard editor (generated from
// supabase/functions/generate-post-event-report + _shared/http.ts). Edit the originals, not this.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// ---- shared helpers ----
// Shared helpers for Antigravity edge functions.

const allowedOrigin = Deno.env.get("APP_ORIGIN") ?? "*";

export const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Reads Supabase's new JSON key dictionaries (SUPABASE_PUBLISHABLE_KEYS /
 * SUPABASE_SECRET_KEYS), falling back to the legacy JWT keys. */
function projectKey(jsonVar: string, legacyVar: string): string {
  const raw = Deno.env.get(jsonVar);
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      const key = keys.default ?? Object.values(keys)[0];
      if (key) return key;
    } catch (_) {
      // not JSON: fall through to the legacy key
    }
  }
  const legacy = Deno.env.get(legacyVar);
  if (!legacy) throw new Error(`Missing ${jsonVar} / ${legacyVar}`);
  return legacy;
}

/** A client that acts AS the caller, so row level security decides what they can do. */
export async function callerClient(req: Request): Promise<{ client: SupabaseClient; authUserId: string } | Response> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ success: false, error: "Sign in required" }, 401);
  const client = createClient(Deno.env.get("SUPABASE_URL")!, projectKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return json({ success: false, error: "Sign in required" }, 401);
  return { client, authUserId: data.user.id };
}

/** Service-role client. Only for trusted server work (payment callbacks). */
export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, projectKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

/** Constant-time string comparison for shared secrets. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
// ---- function ----
// supabase/functions/generate-post-event-report/index.ts
// Aggregates full event safety telemetry, gate scan curves, incident response times, and revenue

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Runs as the caller: row level security limits the report to events
    // they are staff on.
    const caller = await callerClient(req);
    if (caller instanceof Response) return caller;
    const supabaseClient = caller.client;

    const { eventId } = await req.json();
    if (!eventId) {
      return new Response(JSON.stringify({ error: "eventId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Fetch Event Details
    const { data: event } = await supabaseClient
      .from("events")
      .select("*, venue:venues(*)")
      .eq("id", eventId)
      .single();

    const { data: allowed } = await supabaseClient.rpc("can_view_event", { p_event: eventId });
    if (!event || !allowed) {
      return new Response(JSON.stringify({ error: "Not allowed to view this event's report" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Fetch Aggregated Metrics
    const { count: totalScans } = await supabaseClient
      .from("gate_scans")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("direction", "in");

    const { data: incidents } = await supabaseClient
      .from("incidents")
      .select("*")
      .eq("event_id", eventId);

    const { data: alerts } = await supabaseClient
      .from("alerts")
      .select("*")
      .eq("event_id", eventId);

    const { data: densityReadings } = await supabaseClient
      .from("zone_density_readings")
      .select("*")
      .eq("event_id", eventId)
      .order("density_per_sqm", { ascending: false })
      .limit(10);

    const peakDensity = densityReadings?.[0]?.density_per_sqm || 0;

    const report = {
      event_id: eventId,
      title: event?.title,
      generated_at: new Date().toISOString(),
      venue: event?.venue?.name,
      metrics: {
        total_attendance: event?.current_attendance || totalScans || 0,
        max_capacity: event?.max_capacity || 0,
        capacity_utilization: `${(((event?.current_attendance || 0) / (event?.max_capacity || 1)) * 100).toFixed(1)}%`,
        peak_density_sqm: peakDensity,
        total_incidents: incidents?.length || 0,
        resolved_incidents: incidents?.filter((i: any) => i.status === "resolved").length || 0,
        total_alerts_issued: alerts?.length || 0,
        critical_alerts: alerts?.filter((a: any) => a.severity === "critical").length || 0,
      },
      incident_summary: incidents,
      recent_alerts: alerts,
    };

    return new Response(
      JSON.stringify({ success: true, report }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
