// Single-file build for the Supabase dashboard editor (generated from
// supabase/functions/process-gate-scan + _shared/http.ts). Edit the originals, not this.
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
// supabase/functions/process-gate-scan/index.ts
// Thin wrapper over the scan_ticket() database function. The database checks
// the QR signature, that the caller is staff for this event, capacity and
// single use, atomically. This function never uses the service role.

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const caller = await callerClient(req);
    if (caller instanceof Response) return caller;

    const { ticketId, qrHash, gateId, direction = "in" } = await req.json();
    if (!ticketId || !qrHash || !gateId) return json({ success: false, reason: "missing_parameters" }, 400);

    const { data, error } = await caller.client.rpc("scan_ticket", {
      p_ticket_id: ticketId,
      p_signature: qrHash,
      p_gate_id: gateId,
      p_direction: direction,
    });
    if (error) return json({ success: false, reason: "error", message: error.message }, 400);
    return json(data, data?.success ? 200 : 409);
  } catch (err) {
    return json({ success: false, error: (err as Error).message }, 500);
  }
});
