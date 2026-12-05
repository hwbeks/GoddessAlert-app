// unsubscribe — afmelden via de ondertekende link onderaan een mail (zie ../_shared/unsubscribe.ts).
//
// verify_jwt = false (config.toml): de link werkt zonder inloggen; de HMAC-handtekening is de
// controle. GET (klik op de link) en POST (RFC 8058 one-click vanuit het mailprogramma) doen
// hetzelfde. Bewuste keuze: ook een GET meldt direct af. Een linkscanner kan daardoor iemand
// onbedoeld afmelden; dat is de veilige kant op (minder mail) en in de app terug te zetten.
// Antwoord is platte tekst: Supabase serveert geen HTML vanaf het standaarddomein.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isUnsubscribeKind, UNSUBSCRIBE_UPDATES, verifyUnsubscribe } from "../_shared/unsubscribe.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(body: string, status: number): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

serve(async (req) => {
  if (req.method !== "GET" && req.method !== "POST") return text("Method not allowed.", 405);

  const params = new URL(req.url).searchParams;
  const userId = params.get("u") || "";
  const kind = params.get("k");
  const sig = params.get("s") || "";

  if (!UUID.test(userId) || !isUnsubscribeKind(kind) || !(await verifyUnsubscribe(userId, kind, sig))) {
    return text("This link is not valid. You can change your email settings in the GoddessAlert app.", 400);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error } = await supabase.from("user_preferences").update(UNSUBSCRIBE_UPDATES[kind]).eq("user_id", userId);
  if (error) {
    console.error("unsubscribe: update mislukt", error.message);
    return text("Something went wrong. Please try again later.", 500);
  }

  return text("Done. You won't receive these emails anymore.\n\nChanged your mind? You can turn them back on under Settings in the GoddessAlert app.", 200);
});
