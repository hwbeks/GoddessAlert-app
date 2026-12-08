// send-reminders — elke minuut aangeroepen door pg_cron-job 8 ("send-reminders-every-minute").
// De verzendlogica vergelijkt op de minuut, dus die minuutplanning is nodig.
// Alleen pg_cron mag deze functie aanroepen: zie ../_shared/cron-auth.ts.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient } from "../_shared/admin-client.ts";
import { rejectUnlessCron } from "../_shared/cron-auth.ts";
import { unsubscribeLink } from "../_shared/unsubscribe.ts";
import { APP_URL, box, button, escapeHtml, footnote, heading, label, layout, link, muted, row, sendMail, text } from "../_shared/mail.ts";


serve(async (req) => {
  const denied = await rejectUnlessCron(req);
  if (denied) return denied;

  const supabase = adminClient();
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

    // Discreet: de eigen tekst van de reminder staat alleen in de mail, niet in het onderwerp.
    await sendMail({
      to: email,
      subject: "Reminder for today",
      html: layout({
        preheader: "Something you wanted to remember today.",
        body: label("Reminder") + heading(escapeHtml(reminder.title)) +
          muted("You asked to be reminded of this today.") + button("Open the app"),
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

    // Discreet: naam van de gebeurtenis alleen in de mail, niet in onderwerp of voorbeeldtekst.
    const name = escapeHtml(event.name);
    if (reminderType === "advance") {
      subject = `A date coming up in ${event.days_before} days`;
      html = layout({
        preheader: "Plenty of time to plan something.",
        body: label(`In ${event.days_before} days · ${eventDateFormatted}`) + heading(name) +
          text("Plenty of time to plan something thoughtful. A gift, a gesture, an experience together: your choice.") +
          muted("The point isn't perfection. The point is that you saw it coming.") + button("Open the app"),
      });
    } else if (reminderType === "day_before") {
      subject = "A date coming up tomorrow";
      html = layout({
        preheader: "A quick check before tomorrow.",
        body: label(`Tomorrow · ${eventDateFormatted}`) + heading(`Tomorrow is ${name}.`) +
          text("A quick check:") +
          box("Is the gift ready?<br>Have you planned the day?<br>Is there a card, a note, a flower?") +
          muted("If something is still missing, there's still time. Tonight is the last evening to make tomorrow what you want it to be.") +
          button("Open the app"),
      });
    } else if (reminderType === "day_of") {
      subject = "A date today";
      html = layout({
        preheader: "Today is the day.",
        body: label(`Today · ${eventDateFormatted}`) + heading(`Today is ${name}.`) +
          text("Be the first to wish her. Look at her like you mean it.") +
          text("Even a small gesture, if it's genuine, lands deeper than a big one that isn't.") +
          muted("She will remember how today felt. Not the gift. The way you showed up.") +
          button("Open the app"),
      });
    }

    await sendMail({ to: userEmail, subject, html });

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
  const DAY_NAMES: Record<string, string> = {
    sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday",
  };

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

    // notify_day staat als "mon" (app) maar soms als "monday" (oude standaardwaarde):
    // vergelijk daarom op de eerste drie letters.
    if (String(pref.notify_day || "").trim().toLowerCase().slice(0, 3) !== localDay) continue;
    if (pref.notify_time !== localTime) continue;

    const { data: userData } = await supabase.auth.admin.getUserById(pref.user_id);
    const email = userData?.user?.email;
    if (!email) continue;

    const unsub = await unsubscribeLink(pref.user_id, "email");
    await sendMail({
      to: email,
      subject: "Your weekly check-in",
      headers: unsub.headers,
      html: layout({
        preheader: "A minute to look back on your week.",
        body: heading("Time for your weekly check-in.") +
          muted("How have you been showing up this week? It takes a minute.") + button("Open the app"),
        footer: footnote(`You get this every ${DAY_NAMES[localDay]} at ${escapeHtml(pref.notify_time)}. ${link("Change this in Settings", APP_URL)}`) +
          unsub.footerHtml,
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
      .select("tip_id, rating, seen_at")
      .eq("user_id", pref.user_id);

    const seenIds = new Set((seenData || []).map((s) => s.tip_id));
    // Duim omlaag: uit seen_tips én tip_ratings (daar staat de beoordeling altijd goed).
    const { data: downRatings } = await supabase
      .from("tip_ratings")
      .select("tip_id")
      .eq("user_id", pref.user_id)
      .eq("rating", "down");
    const downIds = new Set([
      ...(seenData || []).filter((s) => s.rating === "down").map((s) => s.tip_id),
      ...(downRatings || []).map((r) => r.tip_id),
    ]);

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

    // Alles al gezien: de tip die het langst geleden is gezien (nooit een duim omlaag).
    // Bewust niets wissen: seen_tips is ook de geschiedenis van de gebruiker. (Vroeger werd
    // hier gewist, maar door een fout in het filter bleven regels zonder beoordeling staan.)
    if (!tip) {
      const lastSeen = new Map<string, number>(
        (seenData || []).map((s: any) => [s.tip_id, s.seen_at ? Date.parse(s.seen_at) : 0] as [string, number]),
      );
      const { data: activeTips } = await supabase
        .from("tips")
        .select("*")
        .eq("status", "active");

      const oldestFirst = (activeTips || [])
        .filter((t) => !downIds.has(t.id))
        .sort((a, b) => (lastSeen.get(a.id) ?? 0) - (lastSeen.get(b.id) ?? 0));

      tip = oldestFirst[0] ?? null;
    }

    if (!tip) continue;

    const { data: userData } = await supabase.auth.admin.getUserById(pref.user_id);
    const email = userData?.user?.email;
    if (!email) continue;

    const unsub = await unsubscribeLink(pref.user_id, "tips");
    await sendMail({
      to: email,
      subject: "Today's idea",
      headers: unsub.headers,
      html: layout({
        preheader: "One small thing for today.",
        body: label("Today's idea") + box(escapeHtml(tip.content)) +
          (!isPremium ? muted(`Premium tailors these ideas to the areas you find hardest. ${link("Upgrade", APP_URL)}`) : "") +
          button("Open the app"),
        footer: unsub.footerHtml,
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
    // Tijdstip altijd bijwerken, ook bij een herhaalde tip. rating niet meesturen, zodat een
    // bestaande beoordeling blijft staan (vroeger: ignoreDuplicates, dus nooit bijgewerkt).
    await supabase.from("seen_tips").upsert(
      { user_id: pref.user_id, tip_id: tip.id, seen_at: now.toISOString() },
      { onConflict: "user_id,tip_id" }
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

    // Wat de gebruiker deed (afgeronde en beoordeelde tips), niet wat er gemaild is.
    const { data: doneTips } = await supabase
      .from("tip_ratings")
      .select("id")
      .eq("user_id", pref.user_id)
      .gte("created_at", sevenDaysAgoISO);

    const tipsDone = doneTips?.length || 0;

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

    const unsub = await unsubscribeLink(pref.user_id, "email");
    const plural = (n: number, word: string) => `${n} ${word}${n !== 1 ? "s" : ""}`;
    await sendMail({
      to: email,
      subject: "Your week in review",
      headers: unsub.headers,
      html: layout({
        preheader: "A short look back on your week.",
        body: heading("Your week") +
          box(
            row("Reminders completed", String(completedReminders)) +
            row("Tips completed", String(tipsDone)) +
            row("Current streak", plural(streak, "day")),
          ) +
          (challengingArea ? muted(`Your most challenging area is <strong>${challengingArea}</strong>. This week's tips were focused on that.`) : "") +
          text("Keep showing up.") + button("Open the app"),
        footer: unsub.footerHtml,
      }),
    });

    sentSummaries++;
  }

  return new Response(
    JSON.stringify({ sentReminders, sentEvents, sentNudges, sentTipEmails, sentSummaries }),
    { status: 200 }
  );
});
