// Eén plek voor de Supabase-client met volledige rechten (slaat RLS over), voor alle Edge Functions.
//
// Sinds 2026-12 de nieuwe geheime sleutel (sb_secret_…) in plaats van de oude service_role-JWT:
// de oude sleutels werken volgens Supabase tot eind 2026 en worden daarna uitgeschakeld
// (zie CLAUDE.md, "Sleutelwissel"). Supabase zet de sleutels zelf in de omgeving als JSON-object
// per naam (SUPABASE_SECRET_KEYS); wij gebruiken de sleutel "default". Niemand hoeft hem te
// kopiëren of te zien.
//
// Bewust geen terugval op SUPABASE_SERVICE_ROLE_KEY: dan zou een functie ongemerkt de oude
// sleutel blijven gebruiken en pas stukgaan op het moment dat die wordt uitgeschakeld.
//
// Let op: deze client nooit gebruiken om te bepalen WIE de aanroeper is. Daarvoor
// getSessionUser (user-auth.ts) of rejectUnlessCron (cron-auth.ts).

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

function secretKey(): string {
  let key: unknown;
  try {
    key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")["default"];
  } catch {
    key = undefined;
  }
  if (typeof key !== "string" || !key.startsWith("sb_secret_")) {
    throw new Error("admin-client: geheime sleutel 'default' ontbreekt in SUPABASE_SECRET_KEYS");
  }
  return key;
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
