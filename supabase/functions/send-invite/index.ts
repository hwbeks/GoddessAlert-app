// ⚠️ NIET LIVE — op 2026-12-05 uit Supabase verwijderd. Niet in deze vorm opnieuw deployen.
//
// Deze versie was misbruikbaar (onbeperkt mails naar willekeurige adressen met de publieke
// anon key; de rate limit in het geheugen werkte niet) en werkte tegelijk niet voor de
// landingspagina (die stuurt geen sleutel mee → 401). De functie moet terugkomen, maar
// opnieuw opgezet volgens de eisen in CLAUDE.md → "send-invite: eisen voor de nieuwe versie".
// Deze code blijft staan als referentie (teksten, gender-varianten).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Content-Type": "application/json",
};

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 3600000 });
    return true;
  }
  if (entry.count >= 3) return false;
  entry.count++;
  return true;
}

function getTemplate(gender: string): { subject: string; html: string } {
  if (gender === "vrouw" || gender === "woman") {
    return {
      subject: "Someone in your life thought of you",
      html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
        <div style="font-size:26px;color:#d4a853;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
        <div style="font-size:13px;color:#7a7060;margin-bottom:32px;letter-spacing:1px;text-transform:uppercase;">A message for you</div>
        <div style="font-size:16px;color:#f0ece0;line-height:1.8;margin-bottom:24px;">
          Someone who cares about you sent this your way - no name, no explanation.
        </div>
        <div style="font-size:15px;color:#ede8de;line-height:1.8;margin-bottom:24px;">
          GoddessAlert helps men show up better in their relationships. Not through grand gestures, but through daily attention and awareness.
        </div>
        <div style="font-size:15px;color:#d4a853;font-style:italic;margin-bottom:32px;">
          She didn't leave her name. But she thought of you.
        </div>
        <a href="https://goddessalert.com" style="display:inline-block;background:#d4a853;color:#0a0a0a;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">See GoddessAlert</a>
        <div style="margin-top:40px;padding-top:24px;border-top:1px solid #252525;font-size:11px;color:#555;">
          We don't know who sent this. We don't store this email address.
        </div>
      </div>`
    };
  }

  if (gender === "man") {
    return {
      subject: "Someone thought this was worth your time",
      html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
        <div style="font-size:26px;color:#d4a853;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
        <div style="font-size:13px;color:#7a7060;margin-bottom:32px;letter-spacing:1px;text-transform:uppercase;">A nudge from someone</div>
        <div style="font-size:16px;color:#f0ece0;line-height:1.8;margin-bottom:24px;">
          Someone who knows you sent this your way. No name, no explanation.
        </div>
        <div style="font-size:15px;color:#ede8de;line-height:1.8;margin-bottom:24px;">
          GoddessAlert is an app for men who want to show up better in their relationship. No grand gestures. Just daily attention - the things that actually matter.
        </div>
        <div style="font-size:15px;color:#d4a853;font-style:italic;margin-bottom:32px;">
          Worth two minutes of your time.
        </div>
        <a href="https://goddessalert.com" style="display:inline-block;background:#d4a853;color:#0a0a0a;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">See GoddessAlert</a>
        <div style="margin-top:40px;padding-top:24px;border-top:1px solid #252525;font-size:11px;color:#555;">
          We don't know who sent this. We don't store this email address.
        </div>
      </div>`
    };
  }

  // Anonymous - neutral template
  return {
    subject: "Someone thought this might be for you",
    html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
      <div style="font-size:26px;color:#d4a853;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
      <div style="font-size:13px;color:#7a7060;margin-bottom:32px;letter-spacing:1px;text-transform:uppercase;">Someone thought of you</div>
      <div style="font-size:16px;color:#f0ece0;line-height:1.8;margin-bottom:24px;">
        Someone in your life sent this your way.
      </div>
      <div style="font-size:15px;color:#ede8de;line-height:1.8;margin-bottom:24px;">
        GoddessAlert helps men show up better in their relationships. Daily tips, smart reminders and a relationship score - so the small things don't get forgotten.
      </div>
      <div style="font-size:15px;color:#d4a853;font-style:italic;margin-bottom:32px;">
        Might be worth a look.
      </div>
      <a href="https://goddessalert.com" style="display:inline-block;background:#d4a853;color:#0a0a0a;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">See GoddessAlert</a>
      <div style="margin-top:40px;padding-top:24px;border-top:1px solid #252525;font-size:11px;color:#555;">
        We don't know who sent this. We don't store this email address.
      </div>
    </div>`
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const ip = req.headers.get("x-forwarded-for") || "unknown";
  if (!checkRateLimit(ip)) {
    return new Response(
      JSON.stringify({ error: "Too many invites. Please try again later." }),
      { status: 429, headers: corsHeaders }
    );
  }

  let email: string;
  let gender: string;

  try {
    const body = await req.json();
    email = body?.email;
    gender = body?.gender || "anoniem";
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request." }), { status: 400, headers: corsHeaders });
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return new Response(JSON.stringify({ error: "Invalid email address." }), { status: 400, headers: corsHeaders });
  }

  const template = getTemplate(gender);

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "GoddessAlert <hello@goddessalert.com>",
      to: [email],
      subject: template.subject,
      html: template.html,
    }),
  });
  // Notificatie naar jezelf — na regel 137, vóór regel 139
try {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "GoddessAlert <hello@goddessalert.com>",
      to: ["hello@goddessalert.com"],
      subject: "📨 Nieuwe invite verstuurd — GoddessAlert",
      html: `<div style="font-family:Georgia,serif;background:#0d0d0d;color:#f0ece0;max-width:480px;margin:0 auto;padding:32px;border-radius:16px;">
        <div style="font-size:24px;color:#e8c97e;margin-bottom:24px;">Nieuwe invite</div>
        <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;">
          <div style="font-size:14px;color:#888070;margin-bottom:8px;">Tijdstip</div>
          <div style="font-size:16px;color:#f0ece0;">${new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" })}</div>
        </div>
        <div style="margin-top:16px;font-size:12px;color:#555;">Geen persoonlijke gegevens opgeslagen — privacy by design.</div>
      </div>`,
    }),
  });
} catch (_) {
  // Notificatie fout mag de invite niet blokkeren
}

  if (!res.ok) {
    return new Response(JSON.stringify({ error: "Failed to send." }), { status: 500, headers: corsHeaders });
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
});