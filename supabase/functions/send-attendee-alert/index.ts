// supabase/functions/send-attendee-alert/index.ts
// Broadcasts an alert to attendees in a zone or the whole venue. Runs as the
// caller: row level security only lets event operators raise alerts.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callerClient, corsHeaders, json } from "../_shared/http.ts";

const SEVERITIES = ["info", "warning", "critical"];
const AUDIENCES = ["organizer", "security", "medical", "attendees_zone", "attendees_all", "all"];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const caller = await callerClient(req);
    if (caller instanceof Response) return caller;

    const { eventId, zoneId, message, severity = "warning", targetAudience = "attendees_zone" } = await req.json();
    if (!eventId || typeof message !== "string" || !message.trim()) {
      return json({ error: "eventId and message are required" }, 400);
    }
    if (!SEVERITIES.includes(severity) || !AUDIENCES.includes(targetAudience) || message.length > 500) {
      return json({ error: "invalid alert" }, 400);
    }

    const { data: alert, error } = await caller.client
      .from("alerts")
      .insert({
        event_id: eventId,
        zone_id: zoneId || null,
        alert_type: "custom",
        message: message.trim(),
        severity,
        target_audience: targetAudience,
        auto_generated: false,
      })
      .select()
      .single();
    if (error) return json({ success: false, error: "Not allowed to alert this event" }, 403);

    return json({ success: true, alert, dispatched_to: targetAudience });
  } catch (err) {
    return json({ success: false, error: (err as Error).message }, 500);
  }
});
