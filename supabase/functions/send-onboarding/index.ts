// send-onboarding — aangeroepen door pg_cron-job 9 ("send-onboarding-daily", 09:00 UTC).
// Stuurt nieuwe gebruikers op dag 2 en dag 3 een onboarding-mail.
// Alleen pg_cron mag deze functie aanroepen: zie ../_shared/cron-auth.ts.
// De tijdcontrole hieronder blijft als vangnet staan, mocht de job vaker draaien.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { rejectUnlessCron } from "../_shared/cron-auth.ts";
import { unsubscribeLink } from "../_shared/unsubscribe.ts";
import { button, footnote, heading, layout, link, muted, sendMail, text } from "../_shared/mail.ts";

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
      await sendMail({
        to: user.email,
        subject: "Getting started: a daily idea",
        headers: unsub.headers,
        html: layout({
          preheader: "A small step to get started.",
          body: heading("One small idea, every morning.") +
            muted("Every morning we can send you one small, concrete idea. Something you can actually do today: not vague advice, but a real action.") +
            text("To turn it on, go to <strong>Settings</strong> and switch on the daily email. That's it.") +
            button("Go to Settings"),
          footer: footnote(`You're receiving this because you signed up. ${link("goddessalert.com", "https://goddessalert.com")}`) +
            unsub.footerHtml,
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
      await sendMail({
        to: user.email,
        subject: "Getting started: important dates",
        headers: unsub.headers,
        html: layout({
          preheader: "A small step to get started.",
          body: heading("Her birthday. Your anniversary. Never forget again.") +
            muted("We remind you well before important moments, so you have time to make it count. Not a last-minute panic. A real moment.") +
            text("Add her birthday and your anniversary in the app if you haven't already. Takes 30 seconds. She'll notice.") +
            button("Open the app"),
          footer: footnote(`You're receiving this because you signed up. ${link("goddessalert.com", "https://goddessalert.com")}`) +
            unsub.footerHtml,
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