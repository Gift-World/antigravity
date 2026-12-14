// supabase/functions/calculate-zone-density/index.ts
// RETIRED. This function used to invent a "75% full" count for zones with no
// data and wrote it with the service role. Density now comes only from real
// inputs through the record_zone_headcount() and gate_flow() database
// functions. Redeploy this stub to overwrite any old deployed version.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders, json } from "../_shared/http.ts";

serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return json({ success: false, error: "Retired: use the record_zone_headcount / gate_flow database functions." }, 410);
});
