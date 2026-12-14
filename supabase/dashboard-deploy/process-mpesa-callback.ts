// Single-file build for the Supabase dashboard editor (generated from
// supabase/functions/process-mpesa-callback + _shared/http.ts). Edit the originals, not this.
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
// supabase/functions/process-mpesa-callback/index.ts
// Receives Safaricom's STK push result and settles it through
// complete_payment_intent(): one receipt mints exactly one ticket or one wallet
// credit. Requests without the shared callback token are rejected, so nobody
// can post a fake "payment succeeded" message.
//
// Deploy with JWT verification OFF (Safaricom does not send a Supabase JWT):
//   supabase functions deploy process-mpesa-callback --no-verify-jwt

// Safaricom's documented callback source IPs. Set MPESA_ENFORCE_IPS=true in
// production to also require one of these (the token check always applies).
const SAFARICOM_IPS = new Set([
  "196.201.214.200", "196.201.214.206", "196.201.213.114", "196.201.214.207",
  "196.201.214.208", "196.201.213.44", "196.201.212.127", "196.201.212.138",
  "196.201.212.129", "196.201.212.136", "196.201.212.74", "196.201.212.69",
]);

serve(async (req) => {
  // Safaricom expects a 200 with ResultCode 0 once we've accepted the message.
  const accept = (desc: string) => json({ ResultCode: 0, ResultDesc: desc });
  const reject = (desc: string, status = 401) => json({ ResultCode: 1, ResultDesc: desc }, status);

  if (req.method !== "POST") return reject("Method not allowed", 405);

  const expected = Deno.env.get("MPESA_CALLBACK_TOKEN") ?? "";
  const given = new URL(req.url).searchParams.get("token") ?? "";
  if (!expected || !safeEqual(given, expected)) return reject("Unauthorised");

  if (Deno.env.get("MPESA_ENFORCE_IPS") === "true") {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    if (!SAFARICOM_IPS.has(ip)) return reject("Unauthorised source");
  }

  try {
    const body = await req.json();
    const cb = body?.Body?.stkCallback;
    if (!cb?.CheckoutRequestID) return reject("Invalid callback payload", 400);

    const items: { Name: string; Value?: unknown }[] = cb.CallbackMetadata?.Item ?? [];
    const pick = (name: string) => items.find((i) => i.Name === name)?.Value;

    const { data, error } = await serviceClient().rpc("complete_payment_intent", {
      p_checkout_id: cb.CheckoutRequestID,
      p_success: cb.ResultCode === 0,
      p_receipt: (pick("MpesaReceiptNumber") as string) ?? null,
      p_amount: pick("Amount") != null ? Number(pick("Amount")) : null,
      p_phone: pick("PhoneNumber") != null ? String(pick("PhoneNumber")) : null,
      p_result_desc: String(cb.ResultDesc ?? ""),
    });
    if (error) {
      console.error("settlement error", error.message);
      return reject("Settlement failed, retry", 500);
    }
    console.log("mpesa settled", cb.CheckoutRequestID, JSON.stringify(data));
    return accept("Accepted");
  } catch (err) {
    console.error("callback error", (err as Error).message);
    return reject("Server error", 500);
  }
});
