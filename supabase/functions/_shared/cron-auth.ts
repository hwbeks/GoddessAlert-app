// Toegangscontrole voor functies die alleen door pg_cron mogen worden aangeroepen.
//
// De pg_cron-jobs sturen "Authorization: Bearer <sleutel>" mee, waarbij de sleutel
// uit Supabase Vault komt (naam: cron_secret). De functies kennen alleen de
// SHA-256-hash van die sleutel (Edge Function-secret CRON_SECRET_SHA256), zodat de
// sleutel zelf alleen in Vault staat.
//
// Gebruik in een functie:
//   import { rejectUnlessCron } from "../_shared/cron-auth.ts";
//   serve(async (req) => {
//     const denied = await rejectUnlessCron(req);
//     if (denied) return denied;
//     ...
//   });
//
// Zo'n functie moet met verify_jwt = false draaien (zie supabase/config.toml):
// de job stuurt geen Supabase-JWT, maar deze sleutel.
//
// Nieuwe sleutel maken: zie supabase/schema/README.md → "Cron-sleutel vervangen".

const EXPECTED_SHA256 = (Deno.env.get("CRON_SECRET_SHA256") || "").toLowerCase();

// Vergelijkt twee strings zonder dat de duur verraadt hoeveel tekens overeenkomen.
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isCronRequest(req: Request): Promise<boolean> {
  // Ontbreekt de hash, dan weigeren: liever geen mail dan een open functie.
  if (EXPECTED_SHA256.length !== 64) return false;
  const match = (req.headers.get("Authorization") || "").match(/^Bearer\s+(\S+)$/);
  if (!match) return false;
  return timingSafeEqual(await sha256Hex(match[1]), EXPECTED_SHA256);
}

// Geeft een 401-antwoord terug als de aanroep niet van pg_cron komt, anders null.
export async function rejectUnlessCron(req: Request): Promise<Response | null> {
  if (await isCronRequest(req)) return null;
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}
