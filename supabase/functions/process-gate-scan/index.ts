// supabase/functions/process-gate-scan/index.ts
// Thin wrapper over the scan_ticket() database function. The database checks
// the QR signature, that the caller is staff for this event, capacity and
// single use, atomically. This function never uses the service role.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callerClient, corsHeaders, json } from "../_shared/http.ts";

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
