// Afmeldlinks voor mails (gedeeld door send-reminders, send-onboarding en de functie unsubscribe).
//
// Elke optionele mail krijgt een ondertekende link: één klik meldt af, zonder inloggen.
// De handtekening (HMAC-SHA256 met secret UNSUBSCRIBE_SECRET) voorkomt dat iemand een
// ander afmeldt door alleen een user-id in te vullen. Daarnaast de headers List-Unsubscribe
// en List-Unsubscribe-Post (RFC 8058), zodat mailprogramma's een afmeldknop tonen.
//
// Soorten en wat afmelden doet (alleen user_preferences, nooit iets verwijderen):
// - email:      wekelijkse check-in en weeksamenvatting  → notify_email = false
// - tips:       dagelijkse tipmail                        → notify_tip_email = false
// - onboarding: onboardingmails dag 2 en 3                → onboarding_email_day = 3 (klaar)
// To-do- en gebeurtenis-reminders hebben geen afmeldlink: die maakt de gebruiker zelf aan
// en verwijdert hij in de app.

export type UnsubscribeKind = "email" | "tips" | "onboarding";

export const UNSUBSCRIBE_UPDATES: Record<UnsubscribeKind, Record<string, unknown>> = {
  email: { notify_email: false },
  tips: { notify_tip_email: false },
  onboarding: { onboarding_email_day: 3 },
};

const LABELS: Record<UnsubscribeKind, string> = {
  email: "Stop the weekly emails",
  tips: "Stop the daily tip email",
  onboarding: "Stop these getting-started emails",
};

const encoder = new TextEncoder();

async function signature(userId: string, kind: string): Promise<string> {
  const secret = Deno.env.get("UNSUBSCRIBE_SECRET");
  if (!secret || secret.length < 32) throw new Error("UNSUBSCRIBE_SECRET ontbreekt");
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`unsubscribe:${userId}:${kind}`));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isUnsubscribeKind(kind: string | null): kind is UnsubscribeKind {
  return kind === "email" || kind === "tips" || kind === "onboarding";
}

export async function verifyUnsubscribe(userId: string, kind: UnsubscribeKind, sig: string): Promise<boolean> {
  const expected = await signature(userId, kind);
  if (sig.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

// Faalt nooit: lukt ondertekenen niet (bijv. secret ontbreekt), dan een verwijzing naar de
// instellingen in de app en een logregel, zodat één fout niet de hele verzendrun stopt.
export async function unsubscribeLink(userId: string, kind: UnsubscribeKind) {
  let url = "https://app.goddessalert.com";
  let headers: Record<string, string> = {};
  try {
    const params = new URLSearchParams({ u: userId, k: kind, s: await signature(userId, kind) });
    url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/unsubscribe?${params}`;
    // Voor het Resend-veld `headers`.
    headers = { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  } catch (err) {
    console.error("unsubscribeLink: geen afmeldlink gemaakt", String(err));
  }
  return {
    url,
    headers,
    footerHtml: `<p style="margin:12px 0 0;font-size:12px;line-height:1.6;"><a href="${url}" style="color:#8A93A3;">${LABELS[kind]}</a></p>`,
  };
}
