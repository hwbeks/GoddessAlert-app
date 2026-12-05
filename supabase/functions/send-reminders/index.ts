// send-reminders — elke minuut aangeroepen door pg_cron-job 8 ("send-reminders-every-minute")
// in de database. De verzendlogica vergelijkt op de minuut, dus die minuutplanning is nodig.
//
// Toegangscontrole (sinds 2026-12-05): de job stuurt "Authorization: Bearer <sleutel>" mee,
// waarbij de sleutel uit Supabase Vault komt (naam: send_reminders_cron_secret).
// Deze functie kent alleen de SHA-256-hash van die sleutel (secret CRON_SECRET_SHA256)
// en weigert alles wat niet overeenkomt met 401. Ontbreekt de hash, dan weigert hij ook
// (liever geen mail dan een open functie). De verzendlogica hieronder is ongewijzigd.
//
// Een nieuwe sleutel maken: nieuwe Vault-secret (vault.update_secret), daarna de hash
// opnieuw berekenen en CRON_SECRET_SHA256 bijwerken.
//
// LET OP bij deployen: verify_jwt moet uit staan (de job stuurt geen Supabase-JWT,
// maar deze sleutel). Dat staat vast in supabase/config.toml.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET_SHA256 = (Deno.env.get("CRON_SECRET_SHA256") || "").toLowerCase();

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

async function isAuthorizedCron(req: Request): Promise<boolean> {
  if (CRON_SECRET_SHA256.length !== 64) return false;
  const header = req.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(\S+)$/);
  if (!match) return false;
  return timingSafeEqual(await sha256Hex(match[1]), CRON_SECRET_SHA256);
}

serve(async (req) => {
  if (!(await isAuthorizedCron(req))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  const now = new Date();

  // ── 1. TO-DO REMINDERS ──────────────────────────────────────
  const { data: reminders } = await supabase
    .from("reminders")
    .select("*, users(email), user_id")
    .eq("done", false);

  const userIds = [...new Set((reminders ?? []).map((r) => r.user_id))];

  const { data: preferences } = await supabase
    .from("user_preferences")
    .select("user_id, timezone, notify_email, notify_day, notify_time")
    .in("user_id", userIds.length > 0 ? userIds : ["none"]);

  const prefMap: Record<string, { timezone: string; notify_email: boolean; notify_day: string; notify_time: string }> = {};
  if (preferences) {
    for (const pref of preferences) {
      prefMap[pref.user_id] = {
        timezone: pref.timezone || "Europe/Amsterdam",
        notify_email: pref.notify_email,
        notify_day: pref.notify_day,
        notify_time: pref.notify_time,
      };
    }
  }

  let sentReminders = 0;

  for (const reminder of reminders ?? []) {
    const timezone = prefMap[reminder.user_id]?.timezone || "Europe/Amsterdam";
    const localDate = now.toLocaleDateString("en-CA", { timeZone: timezone });
    const localTime = now.toLocaleTimeString("nl-NL", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).slice(0, 5);

    if (reminder.date !== localDate) continue;
    if (reminder.time.slice(0, 5) !== localTime) continue;

    const email = reminder.users?.email;
    if (!email) continue;

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [email],
        subject: "GoddessAlert Reminder: " + reminder.title,
        html: `<div style="font-family:Georgia,serif;background:#0a0a0a;color:#ede8de;max-width:480px;margin:0 auto;padding:32px;border-radius:16px;">
  <h2 style="color:#e8c97e;">GoddessAlert</h2>
  <p style="font-size:16px;">Hey,</p>
  <p style="font-size:16px;">You reminded yourself: <strong>${reminder.title}</strong></p>
  <p style="color:#888070;font-size:13px;margin-top:24px;">
    <a href="https://app.goddessalert.com" style="color:#e8c97e;">Open GoddessAlert</a>
  </p>
</div>`,
      }),
    });

    await supabase.from("reminders").update({ done: true }).eq("id", reminder.id);
    sentReminders++;
  }

// ── 2. EVENT REMINDERS ──────────────────────────────────────
  const { data: events } = await supabase
    .from("events")
    .select("*, users(email), user_id");

  let sentEvents = 0;

  for (const event of events ?? []) {
    const timezone = prefMap[event.user_id]?.timezone || "Europe/Amsterdam";
    const localDateStr = now.toLocaleDateString("en-CA", { timeZone: timezone });
    const today = new Date(localDateStr);
    const currentYear = today.getFullYear();

    const eventDate = new Date(event.date + "T00:00:00");
    const thisYear = today.getFullYear();
    let nextOccurrence = new Date(eventDate);
    nextOccurrence.setFullYear(thisYear);

    if (nextOccurrence < today) {
      nextOccurrence.setFullYear(thisYear + 1);
    }

    const daysUntil = Math.round(
      (nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Check welk type reminder vandaag van toepassing is
    const isAdvanceMoment = daysUntil === event.days_before && event.days_before > 1;
    const isDayBeforeMoment = daysUntil === 1;
    const isDayOfMoment = daysUntil === 0;

    if (!isAdvanceMoment && !isDayBeforeMoment && !isDayOfMoment) continue;

    // Helper: is dit veld nog ongebruikt dit jaar?
    const needsSendingThisYear = (sentDate: string | null) => {
      if (!sentDate) return true;
      const sentYear = new Date(sentDate).getFullYear();
      return sentYear < currentYear;
    };

    // Bepaal welke template + welk veld te updaten
    let reminderType: "advance" | "day_before" | "day_of" | null = null;
    let updateField: string | null = null;

    if (isAdvanceMoment && needsSendingThisYear(event.reminder_advance_sent_date)) {
      reminderType = "advance";
      updateField = "reminder_advance_sent_date";
    } else if (isDayBeforeMoment && needsSendingThisYear(event.reminder_day_before_sent_date)) {
      reminderType = "day_before";
      updateField = "reminder_day_before_sent_date";
    } else if (isDayOfMoment && needsSendingThisYear(event.reminder_day_of_sent_date)) {
      reminderType = "day_of";
      updateField = "reminder_day_of_sent_date";
    }

    if (!reminderType || !updateField) continue;

    const userEmail = event.users?.email ||
      (await supabase.auth.admin.getUserById(event.user_id)).data?.user?.email;
    if (!userEmail) continue;

    const eventDateFormatted = nextOccurrence.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
    });

    // Bepaal subject en HTML per type
    let subject = "";
    let html = "";

    if (reminderType === "advance") {
      subject = `${event.emoji} ${event.name} in ${event.days_before} days — time to plan`;
      html = `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
        <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
        <div style="font-size:20px;color:#f0ece0;margin-bottom:16px;">${event.emoji} ${event.name}</div>
        <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:24px;">
          In <strong style="color:#e8c97e;">${event.days_before} days</strong> — ${eventDateFormatted}.
        </div>
        <div style="font-size:14px;color:#bbb5a5;line-height:1.8;margin-bottom:32px;">
          Plenty of time to plan something thoughtful.<br>
          A gift, a gesture, an experience together — your choice.<br><br>
          The point isn't perfection. The point is that you saw it coming.
        </div>
        <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
      </div>`;
    } else if (reminderType === "day_before") {
      subject = `${event.emoji} Tomorrow: ${event.name}`;
      html = `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;border-top:3px solid #d4a574;">
        <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
        <div style="font-size:20px;color:#f0ece0;margin-bottom:8px;">${event.emoji} Tomorrow is ${event.name}.</div>
        <div style="font-size:13px;color:#d4a574;letter-spacing:1px;text-transform:uppercase;margin-bottom:24px;">A quick check</div>
        <div style="font-size:15px;color:#bbb5a5;line-height:2;margin-bottom:24px;">
          <div>✓&nbsp;&nbsp;Is the gift ready?</div>
          <div>✓&nbsp;&nbsp;Have you planned the day?</div>
          <div>✓&nbsp;&nbsp;Is there a card, a note, a flower?</div>
        </div>
        <div style="font-size:14px;color:#bbb5a5;line-height:1.8;margin-bottom:32px;">
          If something is still missing, there's still time.<br>
          Tonight is the last evening to make tomorrow what you want it to be.
        </div>
        <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
      </div>`;
    } else if (reminderType === "day_of") {
      subject = `${event.emoji} Today is ${event.name}`;
      html = `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:48px 32px;border-radius:12px;">
        <div style="font-size:28px;color:#f5d690;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
        <div style="font-size:48px;text-align:center;margin:24px 0;">${event.emoji}</div>
        <div style="font-size:22px;color:#f5d690;text-align:center;font-style:italic;margin-bottom:32px;">Today is the day.</div>
        <div style="font-size:15px;color:#bbb5a5;line-height:1.9;margin-bottom:24px;">
          Be the first to wish her.<br>
          Look at her like you mean it.<br><br>
          Even a small gesture, if it's genuine, lands deeper than a big one that isn't.
        </div>
        <div style="font-size:15px;color:#f5d690;line-height:1.9;font-style:italic;margin-bottom:32px;">
          She will remember how today felt.<br>
          Not the gift. The way you showed up.
        </div>
        <a href="https://app.goddessalert.com" style="display:inline-block;background:#f5d690;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
      </div>`;
    }

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [userEmail],
        subject: subject,
        html: html,
      }),
    });

    await supabase
      .from("events")
      .update({ [updateField]: localDateStr })
      .eq("id", event.id);

    sentEvents++;
  }

  // ── 3. WEEKLY CHECK-IN NUDGE ────────────────────────────────
  const { data: allPrefs } = await supabase
    .from("user_preferences")
    .select("user_id, notify_email, notify_day, notify_time, timezone")
    .eq("notify_email", true);

  let sentNudges = 0;
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

  for (const pref of allPrefs ?? []) {
    const timezone = pref.timezone || "Europe/Amsterdam";

    const localDateStr = now.toLocaleDateString("en-CA", { timeZone: timezone });
    const localDayIndex = new Date(localDateStr).getDay();
    const localDay = days[localDayIndex];

    const localTime = now.toLocaleTimeString("nl-NL", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).slice(0, 5);

    if (pref.notify_day !== localDay) continue;
    if (pref.notify_time !== localTime) continue;

    const { data: userData } = await supabase.auth.admin.getUserById(pref.user_id);
    const email = userData?.user?.email;
    if (!email) continue;

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [email],
        subject: "Time to check in — GoddessAlert",
        html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
          <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
          <div style="font-size:20px;color:#f0ece0;margin-bottom:16px;">Time to check in.</div>
          <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">
            How have you been showing up this week? Take a moment to reflect and rate today's tip.
          </div>
          <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
          <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">
            You receive this nudge every ${pref.notify_day} at ${pref.notify_time}.
            <a href="https://app.goddessalert.com" style="color:#e8c97e;">Change settings</a>
          </div>
        </div>`,
      }),
    });

    sentNudges++;
  }

  // ── 4. DAGELIJKSE TIP EMAIL ─────────────────────────────────
  const { data: tipEmailUsers } = await supabase
    .from("user_preferences")
    .select("user_id, timezone, notify_tip_email")
    .eq("notify_tip_email", true);

  let sentTipEmails = 0;

  for (const pref of tipEmailUsers ?? []) {
    const timezone = pref.timezone || "Europe/Amsterdam";
    const utcTime = now.toISOString().slice(11, 16);

    if (utcTime !== "06:00") continue;

    const { data: sub } = await supabase
      .from("subscriptions")
      .select("status")
      .eq("user_id", pref.user_id)
      .maybeSingle();

    const isPremium = sub?.status === "active" || sub?.status === "trialing";

    const { data: assessment } = await supabase
      .from("assessments")
      .select("attentiveness, gestures, presence, awareness, priority, appreciation")
      .eq("user_id", pref.user_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // ── Streak → maxDifficulty ───────────────────────────────
    const { data: streakData } = await supabase
      .from("streaks")
      .select("current_streak")
      .eq("user_id", pref.user_id)
      .maybeSingle();

    const currentStreak = streakData?.current_streak || 0;
    const maxDifficulty = currentStreak >= 30 ? 3 : currentStreak >= 14 ? 2 : 1;

    let tip = null;

    // Haal álle seen_tips voor deze user op
    const { data: seenData } = await supabase
      .from("seen_tips")
      .select("tip_id, rating")
      .eq("user_id", pref.user_id);

    const seenIds = new Set((seenData || []).map((s) => s.tip_id));
    const downIds = new Set(
      (seenData || []).filter((s) => s.rating === "down").map((s) => s.tip_id)
    );

    if (isPremium && assessment) {
      const scores = [
        { category: "attentiveness", score: assessment.attentiveness || 3 },
        { category: "gestures", score: assessment.gestures || 3 },
        { category: "presence", score: assessment.presence || 3 },
        { category: "awareness", score: assessment.awareness || 3 },
        { category: "priority", score: assessment.priority || 3 },
        { category: "appreciation", score: assessment.appreciation || 3 },
      ].sort((a, b) => a.score - b.score);

      const weakestCategory = scores[0].category;

      const { data: categoryTips } = await supabase
        .from("tips")
        .select("*")
        .eq("status", "active")
        .eq("category_tag", weakestCategory)
        .lte("difficulty", maxDifficulty);

      const freshCategoryTips = (categoryTips || []).filter(
        (t) => !seenIds.has(t.id) && !downIds.has(t.id)
      );

      if (freshCategoryTips.length > 0) {
        tip = freshCategoryTips[Math.floor(Math.random() * freshCategoryTips.length)];
      }
    }

    if (!tip) {
      const { data: genericTips } = await supabase
        .from("tips")
        .select("*")
        .eq("status", "active")
        .lte("difficulty", maxDifficulty);

      const freshGenericTips = (genericTips || []).filter(
        (t) => !seenIds.has(t.id) && !downIds.has(t.id)
      );

      if (freshGenericTips.length > 0) {
        tip = freshGenericTips[Math.floor(Math.random() * freshGenericTips.length)];
      }
    }

    if (!tip) {
      const { data: fallbackTips } = await supabase
        .from("tips")
        .select("*")
        .eq("status", "active");

      const freshFallbackTips = (fallbackTips || []).filter(
        (t) => !seenIds.has(t.id) && !downIds.has(t.id)
      );

      if (freshFallbackTips.length > 0) {
        tip = freshFallbackTips[Math.floor(Math.random() * freshFallbackTips.length)];
      }
    }

    // Last resort: reset seen_tips (behoud down ratings) en pak elke tip
    if (!tip) {
      await supabase
        .from("seen_tips")
        .delete()
        .eq("user_id", pref.user_id)
        .not("rating", "eq", "down");

      const { data: resetTips } = await supabase
        .from("tips")
        .select("*")
        .eq("status", "active");

      const stillAvoidDown = (resetTips || []).filter((t) => !downIds.has(t.id));

      if (stillAvoidDown.length > 0) {
        tip = stillAvoidDown[Math.floor(Math.random() * stillAvoidDown.length)];
      }
    }

    if (!tip) continue;

    const { data: userData } = await supabase.auth.admin.getUserById(pref.user_id);
    const email = userData?.user?.email;
    if (!email) continue;

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [email],
        subject: "💡 Your tip for today — GoddessAlert",
        html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
          <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
          <div style="font-size:13px;color:#888070;margin-bottom:24px;letter-spacing:1px;text-transform:uppercase;">Your tip for today</div>
          <div style="font-size:18px;color:#f0ece0;line-height:1.7;margin-bottom:32px;">${tip.content}</div>
          ${!isPremium ? `<div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:16px;margin-bottom:24px;font-size:12px;color:#888070;">
            Upgrade to Premium for tips personalised to your most challenging areas.
            <a href="https://app.goddessalert.com" style="color:#e8c97e;display:block;margin-top:8px;">Upgrade →</a>
          </div>` : ""}
          <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
        </div>`,
      }),
    });

    sentTipEmails++;

        // Sla de dagelijkse tip op als referentie voor de app
    await supabase
      .from("user_preferences")
      .update({
        daily_tip_id: tip.id,
        daily_tip_date: now.toISOString().split("T")[0],
      })
      .eq("user_id", pref.user_id);

    // Schrijf naar seen_tips zodat deze tip niet opnieuw geselecteerd wordt
    await supabase.from("seen_tips").upsert(
      {
        user_id: pref.user_id,
        tip_id: tip.id,
        seen_at: now.toISOString(),
        rating: null,
      },
      { onConflict: "user_id,tip_id", ignoreDuplicates: true }
    );

    }

  // ── 5. WEKELIJKSE SAMENVATTING ──────────────────────────────
  const { data: summaryUsers } = await supabase
    .from("user_preferences")
    .select("user_id, timezone, notify_email")
    .eq("notify_email", true);

  let sentSummaries = 0;

  for (const pref of summaryUsers ?? []) {
    const timezone = pref.timezone || "Europe/Amsterdam";

    const localDateStr = now.toLocaleDateString("en-CA", { timeZone: timezone });
    const localDayIndex = new Date(localDateStr).getDay();
    const utcTime = now.toISOString().slice(11, 16);

    if (localDayIndex !== 1) continue;
    if (utcTime !== "06:00") continue;

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoDate = sevenDaysAgo.toISOString().split("T")[0];
    const sevenDaysAgoISO = sevenDaysAgo.toISOString();

    const { data: weekReminders } = await supabase
      .from("reminders")
      .select("done")
      .eq("user_id", pref.user_id)
      .gte("date", sevenDaysAgoDate);

    const completedReminders = weekReminders?.filter((r: any) => r.done).length || 0;

    const { data: seenTips } = await supabase
      .from("seen_tips")
      .select("id")
      .eq("user_id", pref.user_id)
      .gte("seen_at", sevenDaysAgoISO);

    const tipsRead = seenTips?.length || 0;

    const { data: streakData } = await supabase
      .from("streaks")
      .select("current_streak")
      .eq("user_id", pref.user_id)
      .maybeSingle();

    const streak = streakData?.current_streak || 0;

    const { data: assessment } = await supabase
      .from("assessments")
      .select("attentiveness, gestures, presence, awareness, priority, appreciation")
      .eq("user_id", pref.user_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let challengingArea = null;
    if (assessment) {
      const scores = [
        { label: "Attentiveness", score: assessment.attentiveness || 3 },
        { label: "Gestures", score: assessment.gestures || 3 },
        { label: "Presence", score: assessment.presence || 3 },
        { label: "Awareness", score: assessment.awareness || 3 },
        { label: "Priority", score: assessment.priority || 3 },
        { label: "Appreciation", score: assessment.appreciation || 3 },
      ].sort((a, b) => a.score - b.score);
      challengingArea = scores[0].label;
    }

    const { data: userData } = await supabase.auth.admin.getUserById(pref.user_id);
    const email = userData?.user?.email;
    if (!email) continue;

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [email],
        subject: "Your week in GoddessAlert — keep going",
        html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
          <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
          <div style="font-size:20px;color:#f0ece0;margin-bottom:24px;">This week you:</div>
          <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
            <div style="margin-bottom:12px;font-size:14px;">✅ Completed <strong style="color:#e8c97e;">${completedReminders}</strong> reminder${completedReminders !== 1 ? "s" : ""}</div>
            <div style="margin-bottom:12px;font-size:14px;">💡 Read <strong style="color:#e8c97e;">${tipsRead}</strong> tip${tipsRead !== 1 ? "s" : ""}</div>
            <div style="font-size:14px;">🔥 Current streak: <strong style="color:#e8c97e;">${streak} day${streak !== 1 ? "s" : ""}</strong></div>
          </div>
          ${challengingArea ? `<div style="font-size:13px;color:#888070;margin-bottom:24px;line-height:1.6;">
            Your most challenging area is <strong style="color:#f0ece0;">${challengingArea}</strong>. This week's tips were focused on that.
          </div>` : ""}
          <div style="font-size:15px;color:#e8c97e;font-style:italic;margin-bottom:32px;">Keep showing up.</div>
          <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
        </div>`,
      }),
    });

    sentSummaries++;
  }

  return new Response(
    JSON.stringify({ sentReminders, sentEvents, sentNudges, sentTipEmails, sentSummaries }),
    { status: 200 }
  );
});
