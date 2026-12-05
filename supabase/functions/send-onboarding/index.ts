// send-onboarding — aangeroepen door pg_cron-job 9 ("send-onboarding-daily", 09:00 UTC).
// Stuurt nieuwe gebruikers op dag 2 en dag 3 een onboarding-mail.
// Alleen pg_cron mag deze functie aanroepen: zie ../_shared/cron-auth.ts.
// De tijdcontrole hieronder blijft als vangnet staan, mocht de job vaker draaien.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { rejectUnlessCron } from "../_shared/cron-auth.ts";
import { unsubscribeLink } from "../_shared/unsubscribe.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  const denied = await rejectUnlessCron(req);
  if (denied) return denied;

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  const now = new Date();
  const utcTime = now.toISOString().slice(11, 16);

  if (utcTime !== "09:00") {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 });
  }

  const { data: allUsers } = await supabase.auth.admin.listUsers();
  if (!allUsers?.users) return new Response(JSON.stringify({ error: "no users" }), { status: 500 });

  let sentDay2 = 0;
  let sentDay3 = 0;

  for (const user of allUsers.users) {
    if (!user.email) continue;

    const createdAt = new Date(user.created_at);
    const daysSince = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));

    const { data: pref } = await supabase
      .from("user_preferences")
      .select("onboarding_email_day")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!pref) continue;

    const lastSent = pref.onboarding_email_day || 0;

    // ── DAG 2 EMAIL ─────────────────────────────────────────
    if (daysSince >= 1 && lastSent < 2) {
      const unsub = await unsubscribeLink(user.id, "onboarding");
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "GoddessAlert <hello@goddessalert.com>",
          to: [user.email],
          headers: unsub.headers,
          subject: "One small thing that makes a big difference — GoddessAlert",
          html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
            <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
            <div style="font-size:20px;color:#f0ece0;margin-bottom:24px;">Your daily tip — straight to your inbox.</div>
            <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:24px;">
              Every morning, GoddessAlert can send you one small, concrete tip. Something you can actually do today — not a vague piece of advice, but a real action.
            </div>
            <div style="font-size:14px;color:#f0ece0;line-height:1.8;margin-bottom:32px;">
              To turn it on, go to <strong style="color:#e8c97e;">Settings → Daily tip email</strong> and switch it on. That's it.
            </div>
            <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Go to Settings →</a>
            <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">
              You're receiving this because you signed up for GoddessAlert.<br>
              <a href="https://goddessalert.com" style="color:#e8c97e;">goddessalert.com</a>
            </div>
          ${unsub.footerHtml}</div>`,
        }),
      });

      await supabase
        .from("user_preferences")
        .update({ onboarding_email_day: 2 })
        .eq("user_id", user.id);

      sentDay2++;
    }

    // ── DAG 3 EMAIL ─────────────────────────────────────────
    else if (daysSince >= 2 && lastSent < 3) {
      const unsub = await unsubscribeLink(user.id, "onboarding");
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "GoddessAlert <hello@goddessalert.com>",
          to: [user.email],
          headers: unsub.headers,
          subject: "Does she know you remembered? — GoddessAlert",
          html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
            <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
            <div style="font-size:20px;color:#f0ece0;margin-bottom:24px;">Her birthday. Your anniversary. Never forget again.</div>
            <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:24px;">
              GoddessAlert reminds you well before important moments — so you have time to make it count. Not a last-minute panic. A real moment.
            </div>
            <div style="font-size:14px;color:#f0ece0;line-height:1.8;margin-bottom:32px;">
              Go to <strong style="color:#e8c97e;">Events</strong> and add her birthday and your anniversary if you haven't already. Takes 30 seconds. She'll notice.
            </div>
            <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Go to Events →</a>
            <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">
              You're receiving this because you signed up for GoddessAlert.<br>
              <a href="https://goddessalert.com" style="color:#e8c97e;">goddessalert.com</a>
            </div>
          ${unsub.footerHtml}</div>`,
        }),
      });

      await supabase
        .from("user_preferences")
        .update({ onboarding_email_day: 3 })
        .eq("user_id", user.id);

      sentDay3++;
    }
  }

  return new Response(
    JSON.stringify({ sentDay2, sentDay3 }),
    { status: 200 }
  );
});