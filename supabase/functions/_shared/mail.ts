// Gedeelde mailopmaak en verzending (Resend) voor alle Edge Functions.
//
// Discretie (besluit founder 2026-12-05): een mail mag op een vergrendelscherm of in een
// meldingsvoorbeeld niet verraden waar hij over gaat.
// - Afzendernaam "GA" voor alle gewone mails; "GoddessAlert" alleen bij betaalmails
//   (daar moet duidelijk zijn van welk bedrijf ze komen, en de naam staat al op het afschrift).
// - Onderwerpregels neutraal: nooit de appnaam, de naam van de partner, een gebeurtenis of
//   eigen tekst van de gebruiker. Die staan alleen ín de mail.
// - Elke mail heeft een neutrale, verborgen preheader: mailprogramma's tonen anders de eerste
//   regel van de inhoud als voorbeeldtekst.
// - De woordmerknaam staat onderaan, niet bovenaan (om dezelfde reden).
//
// Opmaak volgt de nieuwe stijl: wit op lichtgrijs, navy, Inter met systeemlettertypen als
// terugval (de meeste mailprogramma's laden geen webfonts), geen emoji, geen pilknoppen.

export const FROM_DISCREET = "GA <hello@goddessalert.com>";
export const FROM_BILLING = "GoddessAlert <hello@goddessalert.com>";
export const APP_URL = "https://app.goddessalert.com";

const C = {
  bg: "#EEF1F5",
  card: "#FFFFFF",
  border: "#D9DEE7",
  navy: "#0F1E3A",
  blue: "#2B4C7E",
  muted: "#5B6577",
  faint: "#8A93A3",
  soft: "#F4F6F9",
};
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

// Altijd gebruiken voor tekst die van een gebruiker of uit de database komt.
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ── Bouwstenen (geven HTML terug; tekst die je meegeeft wordt NIET ge-escaped) ──
export const heading = (html: string) =>
  `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:${C.navy};">${html}</h1>`;
export const text = (html: string) =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${C.navy};">${html}</p>`;
export const muted = (html: string) =>
  `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${C.muted};">${html}</p>`;
export const label = (html: string) =>
  `<p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">${html}</p>`;
export const box = (html: string) =>
  `<div style="background:${C.soft};border-radius:12px;padding:16px 20px;margin:0 0 20px;font-size:15px;line-height:1.6;color:${C.navy};">${html}</div>`;
export const row = (left: string, right: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:${C.navy};"><tr><td style="padding:4px 0;color:${C.muted};">${left}</td><td style="padding:4px 0;text-align:right;font-weight:600;">${right}</td></tr></table>`;
export const button = (labelText: string, url = APP_URL) =>
  `<a href="${url}" style="display:inline-block;background:${C.navy};color:#FFFFFF;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:600;font-size:15px;margin:8px 0 4px;">${labelText}</a>`;
export const link = (labelText: string, url: string) =>
  `<a href="${url}" style="color:${C.blue};">${labelText}</a>`;

// Kleine regel onder de knop, bijv. afmeldlink of "Questions? …".
export const footnote = (html: string) =>
  `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:${C.faint};">${html}</p>`;

export function layout(opts: { preheader: string; body: string; footer?: string }): string {
  // De opvulling na de preheader voorkomt dat het mailprogramma daarna alsnog
  // tekst uit de inhoud in het voorbeeld zet.
  const pad = "&#8204;&nbsp;".repeat(80);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(opts.preheader)}${pad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};font-family:${FONT};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:16px;padding:32px 28px;font-family:${FONT};">
${opts.body}
${opts.footer ?? ""}
</td></tr>
<tr><td style="padding:16px 8px 0;font-family:${FONT};font-size:12px;color:${C.faint};text-align:center;">GoddessAlert</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

// Verstuurt via Resend. Gooit nooit: geeft false terug en logt de fout, zodat één mislukte
// mail niet een hele verzendrun (bijv. send-reminders) stopt.
export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  from?: string;
  headers?: Record<string, string>;
}): Promise<boolean> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + Deno.env.get("RESEND_API_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: opts.from ?? FROM_DISCREET,
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        ...(opts.headers && Object.keys(opts.headers).length ? { headers: opts.headers } : {}),
      }),
    });
    if (!res.ok) {
      console.error("sendMail: Resend gaf", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.error("sendMail: verzenden mislukt", String(err));
    return false;
  }
}
