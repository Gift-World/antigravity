// supabase/functions/process-mpesa-callback/index.ts
// Receives Safaricom's STK push result and settles it through
// complete_payment_intent(): one receipt mints exactly one ticket or one wallet
// credit. Requests without the shared callback token are rejected, so nobody
// can post a fake "payment succeeded" message.
//
// Deploy with JWT verification OFF (Safaricom does not send a Supabase JWT):
//   supabase functions deploy process-mpesa-callback --no-verify-jwt
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { json, safeEqual, serviceClient } from "../_shared/http.ts";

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
