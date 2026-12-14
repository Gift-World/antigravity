// supabase/functions/mpesa-stk-push/index.ts
// Starts a Lipa Na M-Pesa Online (STK push) payment for a ticket or a
// cashless wallet top-up. The amount always comes from the database, never
// from the browser. Settlement happens in process-mpesa-callback.
//
// Secrets (supabase secrets set ...):
//   MPESA_ENV               sandbox | production
//   MPESA_CONSUMER_KEY      Daraja app consumer key
//   MPESA_CONSUMER_SECRET   Daraja app consumer secret
//   MPESA_SHORTCODE         Paybill / till (sandbox: 174379)
//   MPESA_PASSKEY           Lipa Na M-Pesa Online passkey
//   MPESA_CALLBACK_TOKEN    long random string; also appended to the callback URL
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callerClient, corsHeaders, json, serviceClient } from "../_shared/http.ts";

const MIN_TOPUP = 10;
const MAX_TOPUP = 70000;

function darajaBase(): string {
  return Deno.env.get("MPESA_ENV") === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

/** 07xx / 01xx / +254 / 254 → 2547XXXXXXXX, or null. */
export function normaliseMsisdn(input: string): string | null {
  const digits = String(input).replace(/\D/g, "");
  let n = digits;
  if (n.startsWith("0") && n.length === 10) n = "254" + n.slice(1);
  else if (n.length === 9) n = "254" + n;
  return /^254[17]\d{8}$/.test(n) ? n : null;
}

function timestamp(): string {
  // Daraja wants YYYYMMDDHHmmss in East Africa Time.
  const eat = new Date(Date.now() + 3 * 3600 * 1000);
  return eat.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
}

async function darajaToken(): Promise<string> {
  const key = Deno.env.get("MPESA_CONSUMER_KEY");
  const secret = Deno.env.get("MPESA_CONSUMER_SECRET");
  if (!key || !secret) throw new Error("M-Pesa is not configured");
  const res = await fetch(`${darajaBase()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${btoa(`${key}:${secret}`)}` },
  });
  if (!res.ok) throw new Error(`Daraja auth failed (${res.status})`);
  return (await res.json()).access_token;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const caller = await callerClient(req);
    if (caller instanceof Response) return caller;

    const { eventId, purpose, tier, amount: requestedAmount, phone } = await req.json();
    const msisdn = normaliseMsisdn(phone ?? "");
    if (!eventId || !msisdn || !["ticket", "wallet_topup"].includes(purpose)) {
      return json({ success: false, error: "Enter a valid Safaricom number (07xx or 01xx)." }, 400);
    }

    const admin = serviceClient();
    const { data: profile } = await admin.from("users").select("id").eq("auth_user_id", caller.authUserId).maybeSingle();
    if (!profile) return json({ success: false, error: "Profile not found" }, 403);

    let amount: number;
    let description: string;
    if (purpose === "ticket") {
      const { data: quote } = await admin.rpc("ticket_tier_quote", { p_event_id: eventId, p_tier: tier }).maybeSingle();
      if (!quote) return json({ success: false, error: "This ticket is not on sale." }, 400);
      if ((quote as any).remaining <= 0) return json({ success: false, error: "Sold out." }, 409);
      amount = Math.ceil(Number((quote as any).price));
      if (amount <= 0) return json({ success: false, error: "Free tier: claim it without M-Pesa." }, 400);
      description = `Ticket ${String(tier).slice(0, 12)}`;
    } else {
      amount = Math.ceil(Number(requestedAmount));
      if (!Number.isFinite(amount) || amount < MIN_TOPUP || amount > MAX_TOPUP) {
        return json({ success: false, error: `Top up between KES ${MIN_TOPUP} and KES ${MAX_TOPUP}.` }, 400);
      }
      const { data: ev } = await admin.from("events").select("id").eq("id", eventId).in("status", ["published", "live"]).maybeSingle();
      if (!ev) return json({ success: false, error: "Event is not open." }, 400);
      description = "Wallet top-up";
    }

    const shortcode = Deno.env.get("MPESA_SHORTCODE")!;
    const passkey = Deno.env.get("MPESA_PASSKEY")!;
    const callbackToken = Deno.env.get("MPESA_CALLBACK_TOKEN")!;
    if (!shortcode || !passkey || !callbackToken) throw new Error("M-Pesa is not configured");

    const ts = timestamp();
    const callbackUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/process-mpesa-callback?token=${encodeURIComponent(callbackToken)}`;
    const token = await darajaToken();
    const stkRes = await fetch(`${darajaBase()}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: btoa(`${shortcode}${passkey}${ts}`),
        Timestamp: ts,
        TransactionType: "CustomerPayBillOnline",
        Amount: amount,
        PartyA: msisdn,
        PartyB: shortcode,
        PhoneNumber: msisdn,
        CallBackURL: callbackUrl,
        AccountReference: "ANTIGRAVITY",
        TransactionDesc: description,
      }),
    });
    const stk = await stkRes.json();
    if (!stkRes.ok || stk.ResponseCode !== "0") {
      return json({ success: false, error: stk.errorMessage || stk.ResponseDescription || "M-Pesa request failed" }, 502);
    }

    const { data: intent, error } = await admin.from("payment_intents").insert({
      user_id: profile.id,
      event_id: eventId,
      purpose,
      tier: purpose === "ticket" ? tier : null,
      amount,
      phone: msisdn,
      checkout_request_id: stk.CheckoutRequestID,
      merchant_request_id: stk.MerchantRequestID,
    }).select("id, checkout_request_id, amount, status").single();
    if (error) throw error;

    return json({ success: true, intent, customerMessage: stk.CustomerMessage });
  } catch (err) {
    return json({ success: false, error: (err as Error).message }, 500);
  }
});
