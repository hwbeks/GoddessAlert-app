// send-reminders — elke minuut aangeroepen door pg_cron-job 8 ("send-reminders-every-minute").
// De verzendlogica vergelijkt op de minuut, dus die minuutplanning is nodig.
// Alleen pg_cron mag deze functie aanroepen: zie ../_shared/cron-auth.ts.
//
// Efficiëntie (2026-12-10): elke minuut worden alleen de rijen opgehaald die nu aan de beurt
// kunnen zijn (datumvenster + kandidaat-tijden, zie helpers.ts), gebeurtenissen één keer per
// uur, en de dagelijkse tip en de weeksamenvatting alleen om 06:00 UTC, met alle gegevens per
// tabel in één query. De mails zelf en het moment van versturen zijn ongewijzigd, behalve dat
// gebeurtenis-reminders op het hele uur gaan (bij tijdzones met een half uur: om 00:30 lokaal).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient } from "../_shared/admin-client.ts";
import { rejectUnlessCron } from "../_shared/cron-auth.ts";
import { unsubscribeLink } from "../_shared/unsubscribe.ts";
import { isIdeaDay } from "../_shared/frequency.ts";
import { APP_URL, box, button, escapeHtml, footnote, heading, label, layout, link, muted, row, sendMail, text } from "../_shared/mail.ts";
import {
  candidateTimes, emailLookup, groupBy, latestAssessments, localClock, selectIn, streaksFor, timezonesFor, utcDate,
} from "./helpers.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
type Clock = ReturnType<typeof localClock>;

const DAILY_UTC = "06:00"; // dagelijkse tip en (op maandag) de weeksamenvatting

serve(async (req) => {
  const denied = await rejectUnlessCron(req);
  if (denied) return denied;

  const db = adminClient();
  const now = new Date();
  const clock = localClock(now);
  const utcTime = now.toISOString().slice(11, 16);

  const sentReminders = await todoReminders(db, now, clock);
  const sentEvents = now.getUTCMinutes() === 0 ? await eventReminders(db, clock) : 0;
  const sentNudges = await weeklyNudges(db, now, clock);
  const sentTipEmails = utcTime === DAILY_UTC ? await dailyTips(db, now, clock) : 0;
  const sentSummaries = utcTime === DAILY_UTC ? await weeklySummaries(db, now, clock) : 0;

  return new Response(
    JSON.stringify({ sentReminders, sentEvents, sentNudges, sentTipEmails, sentSummaries }),
    { status: 200 },
  );
});

// ── 1. TO-DO REMINDERS ──────────────────────────────────────
// Alleen open reminders van gisteren t/m morgen (UTC) met een tijd die nu ergens kan gelden.
async function todoReminders(db: Db, now: Date, clock: Clock): Promise<number> {
  const { data: reminders } = await db
    .from("reminders")
    .select("id, user_id, title, date, time, users(email)")
    .eq("done", false)
    .gte("date", utcDate(now, -1))
    .lte("date", utcDate(now, 1))
    .in("time", candidateTimes(now, true));
  if (!reminders?.length) return 0;

  const tz = await timezonesFor(db, [...new Set<string>(reminders.map((r: Db) => r.user_id))]);
  let sent = 0;

  for (const reminder of reminders) {
    const local = clock(tz.get(reminder.user_id));
    if (reminder.date !== local.date) continue;
    if (String(reminder.time).slice(0, 5) !== local.time) continue;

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

    await db.from("reminders").update({ done: true }).eq("id", reminder.id);
    sent++;
  }
  return sent;
}

// ── 2. EVENT REMINDERS ──────────────────────────────────────
// Eén keer per uur (UTC-minuut 0). Per gebeurtenis en per soort wordt hooguit één mail per
// jaar verstuurd (de *_sent_date-velden), dus vaker draaien zou niets toevoegen.
async function eventReminders(db: Db, clock: Clock): Promise<number> {
  const { data: events } = await db
    .from("events")
    .select("id, user_id, name, date, days_before, reminder_advance_sent_date, reminder_day_before_sent_date, reminder_day_of_sent_date, users(email)");
  if (!events?.length) return 0;

  // Tijdzone van álle eigenaars (voorheen alleen van gebruikers met een open to-do).
  const userIds = [...new Set<string>(events.map((e: Db) => e.user_id))];
  const tz = await timezonesFor(db, userIds);
  const emailOf = await emailLookup(db, userIds);
  let sent = 0;

  for (const event of events) {
    const localDateStr = clock(tz.get(event.user_id)).date;
    const today = new Date(localDateStr);
    const currentYear = today.getFullYear();

    const nextOccurrence = new Date(event.date + "T00:00:00");
    nextOccurrence.setFullYear(currentYear);
    if (nextOccurrence < today) nextOccurrence.setFullYear(currentYear + 1);

    const daysUntil = Math.round((nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    const isAdvanceMoment = daysUntil === event.days_before && event.days_before > 1;
    const isDayBeforeMoment = daysUntil === 1;
    const isDayOfMoment = daysUntil === 0;
    if (!isAdvanceMoment && !isDayBeforeMoment && !isDayOfMoment) continue;

    const needsSendingThisYear = (sentDate: string | null) =>
      !sentDate || new Date(sentDate).getFullYear() < currentYear;

    let reminderType: "advance" | "day_before" | "day_of" | null = null;
    let updateField: string | null = null;
    if (isAdvanceMoment && needsSendingThisYear(event.reminder_advance_sent_date)) {
      reminderType = "advance"; updateField = "reminder_advance_sent_date";
    } else if (isDayBeforeMoment && needsSendingThisYear(event.reminder_day_before_sent_date)) {
      reminderType = "day_before"; updateField = "reminder_day_before_sent_date";
    } else if (isDayOfMoment && needsSendingThisYear(event.reminder_day_of_sent_date)) {
      reminderType = "day_of"; updateField = "reminder_day_of_sent_date";
    }
    if (!reminderType || !updateField) continue;

    const userEmail = event.users?.email || await emailOf(event.user_id);
    if (!userEmail) continue;

    const eventDateFormatted = nextOccurrence.toLocaleDateString("en-GB", { day: "numeric", month: "long" });

    // Discreet: naam van de gebeurtenis alleen in de mail, niet in onderwerp of voorbeeldtekst.
    const name = escapeHtml(event.name);
    let subject = "";
    let html = "";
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
    } else {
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
    await db.from("events").update({ [updateField]: localDateStr }).eq("id", event.id);
    sent++;
  }
  return sent;
}

// ── 3. WEEKLY CHECK-IN NUDGE ────────────────────────────────
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_NAMES: Record<string, string> = {
  sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday",
};

// Alleen gebruikers met de weekmail aan én een tijdstip dat nu ergens kan gelden.
async function weeklyNudges(db: Db, now: Date, clock: Clock): Promise<number> {
  const { data: prefs } = await db
    .from("user_preferences")
    .select("user_id, notify_day, notify_time, timezone")
    .eq("notify_email", true)
    .in("notify_time", candidateTimes(now));
  if (!prefs?.length) return 0;

  const due = prefs.filter((pref: Db) => {
    const local = clock(pref.timezone);
    // notify_day staat als "mon" (app) maar soms als "monday" (oude standaardwaarde):
    // vergelijk daarom op de eerste drie letters.
    return String(pref.notify_day || "").trim().toLowerCase().slice(0, 3) === DAYS[local.dayIndex] &&
      pref.notify_time === local.time;
  });
  if (!due.length) return 0;

  const emailOf = await emailLookup(db, due.map((p: Db) => p.user_id));
  let sent = 0;

  for (const pref of due) {
    const localDay = DAYS[clock(pref.timezone).dayIndex];
    const email = await emailOf(pref.user_id);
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
    sent++;
  }
  return sent;
}

// ── 4. DAGELIJKSE TIP EMAIL (06:00 UTC) ──────────────────────
const AREAS = ["attentiveness", "gestures", "presence", "awareness", "priority", "appreciation"];
const AREA_LABELS: Record<string, string> = {
  attentiveness: "Attentiveness", gestures: "Gestures", presence: "Presence",
  awareness: "Awareness", priority: "Priority", appreciation: "Appreciation",
};

function weakestArea(assessment: Db): string {
  return AREAS
    .map((area) => ({ area, score: assessment[area] || 3 }))
    .sort((a, b) => a.score - b.score)[0].area;
}

const pick = <T>(list: T[]): T | null => list.length ? list[Math.floor(Math.random() * list.length)] : null;

// 2026-12-13: weekthema's. Op maandag (lokaal) "This week's focus": het thema van de week, met
// het idee van vandaag als het een ideeëndag is. Andere dagen alleen een idee op de dagen van de
// gekozen frequentie (user_preferences.tip_frequency, _shared/frequency.ts); ideeën uit het gebied
// van de week gaan voor. Geen aparte aankondigingsmail (discretie).
async function dailyTips(db: Db, now: Date, clock: Clock): Promise<number> {
  const { data: prefs } = await db
    .from("user_preferences")
    .select("user_id, timezone, tip_frequency")
    .eq("notify_tip_email", true);
  if (!prefs?.length) return 0;
  const prefOf = new Map<string, Db>(prefs.map((p: Db) => [p.user_id, p]));
  const userIds: string[] = prefs.map((p: Db) => p.user_id);
  const { data: themeRows } = await db.from("weekly_themes").select("id, category_tag, title, task, target");
  const themes = new Map<string, Db>((themeRows ?? []).map((t: Db) => [t.id, t]));

  // Alles in één keer: tips, abonnementen, assessments, streaks, geziene en afgekeurde tips.
  const { data: activeTips } = await db.from("tips").select("id, content, category_tag, difficulty").eq("status", "active").eq("tip_type", "daily");
  const tips: Db[] = activeTips ?? [];
  const subs = new Map((await selectIn(db, "subscriptions", "user_id, status", "user_id", userIds)).map((s) => [s.user_id, s.status]));
  const assessments = await latestAssessments(db, userIds);
  const streaks = await streaksFor(db, userIds);
  const seenByUser = groupBy(await selectIn(db, "seen_tips", "user_id, tip_id, rating, seen_at", "user_id", userIds), (s) => s.user_id);
  const downByUser = groupBy(
    await selectIn(db, "tip_ratings", "user_id, tip_id", "user_id", userIds, (q) => q.eq("rating", "down")),
    (r) => r.user_id,
  );
  const emailOf = await emailLookup(db, userIds);
  const today = now.toISOString().split("T")[0];
  let sent = 0;

  for (const userId of userIds) {
    const local = clock(prefOf.get(userId)?.timezone);
    const monday = local.dayIndex === 1;
    const ideaDay = isIdeaDay(prefOf.get(userId)?.tip_frequency, local.date);
    if (!monday && !ideaDay) continue;
    // Thema van deze week (maakt de week aan; één aanroep per gebruiker, alleen om 06:00 UTC).
    const { data: week } = await db.rpc("ensure_week", { p_user: userId, p_today: local.date });
    const theme = week?.theme_id ? themes.get(week.theme_id) : null;

    const status = subs.get(userId);
    const isPremium = status === "active" || status === "trialing";
    const assessment = assessments.get(userId);
    const currentStreak = streaks.get(userId) || 0;
    const maxDifficulty = currentStreak >= 30 ? 3 : currentStreak >= 14 ? 2 : 1;

    const seenData = seenByUser.get(userId) ?? [];
    const seenIds = new Set(seenData.map((s) => s.tip_id));
    // Duim omlaag: uit seen_tips én tip_ratings (daar staat de beoordeling altijd goed).
    const downIds = new Set([
      ...seenData.filter((s) => s.rating === "down").map((s) => s.tip_id),
      ...(downByUser.get(userId) ?? []).map((r) => r.tip_id),
    ]);
    const fresh = (t: Db) => !seenIds.has(t.id) && !downIds.has(t.id);
    // Zelfde betekenis als .lte("difficulty", …) in SQL: een lege moeilijkheid valt erbuiten.
    const easyEnough = (t: Db) => t.difficulty != null && t.difficulty <= maxDifficulty;

    let tip: Db = null;
    if (theme) tip = pick(tips.filter((t) => t.category_tag === theme.category_tag && easyEnough(t) && fresh(t)));
    if (!tip && isPremium && assessment) {
      const area = weakestArea(assessment);
      tip = pick(tips.filter((t) => t.category_tag === area && easyEnough(t) && fresh(t)));
    }
    if (!tip) tip = pick(tips.filter((t) => easyEnough(t) && fresh(t)));
    if (!tip) tip = pick(tips.filter(fresh));
    // Alles al gezien: de tip die het langst geleden is gezien (nooit een duim omlaag).
    // Bewust niets wissen: seen_tips is ook de geschiedenis van de gebruiker.
    if (!tip) {
      const lastSeen = new Map<string, number>(
        seenData.map((s) => [s.tip_id, s.seen_at ? Date.parse(s.seen_at) : 0] as [string, number]),
      );
      tip = tips
        .filter((t) => !downIds.has(t.id))
        .sort((a, b) => (lastSeen.get(a.id) ?? 0) - (lastSeen.get(b.id) ?? 0))[0] ?? null;
    }
    if (!ideaDay) tip = null;
    const focus = monday && theme;
    if (!tip && !focus) continue;

    const email = await emailOf(userId);
    if (!email) continue;

    const unsub = await unsubscribeLink(userId, "tips");
    const focusHtml = focus
      ? label("This week") + box(escapeHtml(theme.task) + (theme.target ? ` (0/${theme.target})` : "")) +
        muted("Plan your moments in the app, so they don't slip by.")
      : "";
    const tipHtml = tip ? label("Today's idea") + box(escapeHtml(tip.content)) : "";
    await sendMail({
      to: email,
      subject: focus ? "This week's focus" : "Today's idea",
      headers: unsub.headers,
      html: layout({
        preheader: focus ? "One thing to work on this week." : "One small thing for today.",
        body: focusHtml + tipHtml +
          (!isPremium ? muted(`Premium tailors these ideas to the areas you find hardest. ${link("Upgrade", APP_URL)}`) : "") +
          button("Open the app"),
        footer: unsub.footerHtml,
      }),
    });
    sent++;
    if (!tip) continue;

    // Sla de dagelijkse tip op als referentie voor de app.
    await db.from("user_preferences").update({ daily_tip_id: tip.id, daily_tip_date: today }).eq("user_id", userId);
    // In seen_tips, zodat deze tip niet opnieuw gekozen wordt. Tijdstip altijd bijwerken; rating
    // niet meesturen, zodat een bestaande beoordeling blijft staan.
    await db.from("seen_tips").upsert(
      { user_id: userId, tip_id: tip.id, seen_at: now.toISOString() },
      { onConflict: "user_id,tip_id" },
    );
  }
  return sent;
}

// ── 5. WEKELIJKSE SAMENVATTING (maandag 06:00 UTC) ───────────
async function weeklySummaries(db: Db, now: Date, clock: Clock): Promise<number> {
  const { data: prefs } = await db
    .from("user_preferences")
    .select("user_id, timezone")
    .eq("notify_email", true);
  const due: string[] = (prefs ?? []).filter((p: Db) => clock(p.timezone).dayIndex === 1).map((p: Db) => p.user_id);
  if (!due.length) return 0;

  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sinceDate = sevenDaysAgo.toISOString().split("T")[0];
  const sinceISO = sevenDaysAgo.toISOString();

  const reminders = groupBy(
    await selectIn(db, "reminders", "user_id, done", "user_id", due, (q) => q.gte("date", sinceDate)),
    (r) => r.user_id,
  );
  // Wat de gebruiker deed (afgeronde en beoordeelde tips), niet wat er gemaild is.
  const tipsDone = groupBy(
    await selectIn(db, "tip_ratings", "user_id", "user_id", due, (q) => q.gte("created_at", sinceISO)),
    (r) => r.user_id,
  );
  const streaks = await streaksFor(db, due);
  const assessments = await latestAssessments(db, due);
  const emailOf = await emailLookup(db, due);
  const plural = (n: number, word: string) => `${n} ${word}${n !== 1 ? "s" : ""}`;
  let sent = 0;

  for (const userId of due) {
    const completedReminders = (reminders.get(userId) ?? []).filter((r) => r.done).length;
    const done = (tipsDone.get(userId) ?? []).length;
    const streak = streaks.get(userId) || 0;
    const assessment = assessments.get(userId);
    const challengingArea = assessment ? AREA_LABELS[weakestArea(assessment)] : null;

    const email = await emailOf(userId);
    if (!email) continue;

    const unsub = await unsubscribeLink(userId, "email");
    await sendMail({
      to: email,
      subject: "Your week in review",
      headers: unsub.headers,
      html: layout({
        preheader: "A short look back on your week.",
        body: heading("Your week") +
          box(
            row("Reminders completed", String(completedReminders)) +
            row("Tips completed", String(done)) +
            row("Current streak", plural(streak, "day")),
          ) +
          (challengingArea ? muted(`Your most challenging area is <strong>${challengingArea}</strong>. This week's tips were focused on that.`) : "") +
          text("Keep showing up.") + button("Open the app"),
        footer: unsub.footerHtml,
      }),
    });
    sent++;
  }
  return sent;
}
