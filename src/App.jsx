import { supabase } from "./supabase";
import TheCode from "./components/TheCode";
import EventsTab from "./components/EventsTab";
import LoginScreen from "./components/LoginScreen";
import { localDate, nudgeFor, saveReaction } from "./reactions";
import SettingsTab from "./components/SettingsTab";
import RemindersTab from "./components/RemindersTab";
import HealthTab from "./components/HealthTab";
import HomeTab from "./components/HomeTab";
import SelfAssessmentScreen from "./components/SelfAssessmentScreen";
import ErrorBoundary from "./components/ErrorBoundary";
import Icon from "./components/Icon";
import PlanItSheet from "./components/PlanItSheet";
import WhatsNew from "./components/WhatsNew";
import FrequencyChoice from "./components/FrequencyChoice";
import { loadWeek, stepCount, updateWeek } from "./weekly";
import { stripePromise, PRICES } from "./stripe";
import { useState, useEffect, useCallback } from "react";
import { T, css } from "./theme";

function daysUntil(dateStr) {
  const today = new Date();
  const target = new Date(dateStr + "T00:00:00");
  target.setFullYear(today.getFullYear());
  if (target.getMonth() === today.getMonth() && target.getDate() === today.getDate()) return 0;
  if (target < today) target.setFullYear(today.getFullYear() + 1);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function daysUntilDate(isoDate) {
  return Math.max(0, Math.ceil((new Date(isoDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)));
}

// Inloggen: zie components/LoginScreen.jsx (e-mailcode).

// ─── ONBOARDING ────────────────────────────────────────────

function OnboardingScreen({ onDone, currentUser }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState({ herName: "", herBirthday: "", anniversary: "", alertDays: 7, weeklyEmail: false, tipFrequency: "three_weekly" });
  const [saving, setSaving] = useState(false);

  async function saveAndContinue() {
    if (saving) return; // voorkomt dubbel opslaan en meerdere welkomstmails bij herhaald tikken
    setSaving(true);
    let user = currentUser;
    if (!user) {
    const { data: { user: freshUser } } = await supabase.auth.getUser();
    user = freshUser;
    }
    if (user) {
      const { data: existingUser } = await supabase.from("users").select("id").eq("id", user.id).maybeSingle();
      if (existingUser) {
        await supabase.from("users").update({ email: user.email }).eq("id", user.id);
      } else {
        await supabase.from("users").insert({ id: user.id, email: user.email });
      }

      const { data: existingPartner } = await supabase.from("partners").select("user_id").eq("user_id", user.id).maybeSingle();
      const partnerName = data.herName.charAt(0).toUpperCase() + data.herName.slice(1);
      if (existingPartner) {
        await supabase.from("partners").update({ name: partnerName, birthday: data.herBirthday || null }).eq("user_id", user.id);
      } else {
        await supabase.from("partners").insert({ user_id: user.id, name: partnerName, birthday: data.herBirthday || null });
      }

      if (data.herBirthday) {
        const { data: existingBday } = await supabase.from("events").select("id").eq("user_id", user.id).eq("category", "birthday").maybeSingle();
        if (existingBday) {
          await supabase.from("events").update({ name: `${partnerName}'s Birthday`, date: data.herBirthday, days_before: data.alertDays }).eq("id", existingBday.id);
        } else {
          await supabase.from("events").insert({ user_id: user.id, name: `${partnerName}'s Birthday`, date: data.herBirthday, days_before: data.alertDays, emoji: "🎂", category: "birthday" });
        }
      }

      if (data.anniversary) {
        const { data: existingAnniv } = await supabase.from("events").select("id").eq("user_id", user.id).eq("category", "anniversary").maybeSingle();
        if (existingAnniv) {
          await supabase.from("events").update({ name: "Anniversary", date: data.anniversary, days_before: data.alertDays }).eq("id", existingAnniv.id);
        } else {
          await supabase.from("events").insert({ user_id: user.id, name: "Anniversary", date: data.anniversary, days_before: data.alertDays, emoji: "💍", category: "anniversary" });
        }
      }

      // Weekmails zijn opt-in: alleen aan als de gebruiker daar in de onboarding voor kiest.
      await supabase.from("user_preferences").upsert(
        { user_id: user.id, notify_email: data.weeklyEmail, tip_frequency: data.tipFrequency, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );

      const { data: existingSub } = await supabase
        .from("subscriptions")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!existingSub) {
        await supabase.from("subscriptions").insert({
          user_id: user.id,
          status: "free",
          plan: "free",
          updated_at: new Date().toISOString(),
        });
      }
    }
    // Niet wachten op de welkomstmail: de gebruiker hoeft niet op Resend te wachten.
    supabase.functions.invoke("send-welcome").catch(() => {});

    setSaving(false);
    onDone(data);
  }

  const steps = [
    { icon: "wave", title: "Let's set things up", subtitle: "Takes about 60 seconds. She'll never know.", field: (<><div style={{ fontSize: 14, color: T.text, lineHeight: 1.6, background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 14px", marginBottom: 16 }}>You're not perfect. Nobody is. You're here, so you want to work on it. The app helps; the real work happens with her.</div><label style={css.label}>What's her name?</label><input style={css.input} placeholder="e.g. Emma" value={data.herName} onChange={(e) => setData((d) => ({ ...d, herName: e.target.value }))} /></>), canNext: data.herName.length > 0 },
    { icon: "cake", title: `When is ${data.herName || "her"} birthday?`, subtitle: "We'll remind you well before it sneaks up on you.", field: (<><label style={css.label}>Her birthday</label><input style={css.input} type="date" value={data.herBirthday} onChange={(e) => setData((d) => ({ ...d, herBirthday: e.target.value }))} /></>), canNext: data.herBirthday.length > 0 },
    { icon: "ring", title: "Your anniversary?", subtitle: "The date she definitely remembers. Make sure you do too.", field: (<><label style={css.label}>Anniversary date</label><input style={css.input} type="date" value={data.anniversary} onChange={(e) => setData((d) => ({ ...d, anniversary: e.target.value }))} /><button style={{ ...css.btnGhost, marginBottom: 12 }} onClick={() => setStep((s) => s + 1)}>Skip for now</button></>), canNext: true },
    { icon: "clock", title: "How early should we warn you?", subtitle: "You can change this per event later.", field: (<><label style={css.label}>Alert me this many days before</label><div style={{ display: "flex", gap: 10, marginBottom: 12 }}>{[3, 7, 14, 30].map((d) => (<button key={d} onClick={() => setData((x) => ({ ...x, alertDays: d }))} style={{ flex: 1, background: data.alertDays === d ? T.accent : T.accentSoft, color: data.alertDays === d ? T.onAccent : T.text, border: `1px solid ${data.alertDays === d ? T.accent : T.border}`, borderRadius: 12, padding: "14px 4px", fontSize: 14, fontWeight: "bold", cursor: "pointer", fontFamily: T.font }}>{d}d</button>))}</div></>), canNext: true },
    { icon: "bulb", title: "How often an extra idea?", subtitle: "Every week you get one focus to work on. Next to that: small ideas, as often as you like.", field: (<FrequencyChoice value={data.tipFrequency} onChange={(v) => setData((x) => ({ ...x, tipFrequency: v }))} />), canNext: true },
    { icon: "mail", title: "A weekly email?", subtitle: "A short check-in and a look back on your week. Off unless you turn it on.", field: (<>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
        {[{ value: false, label: "No emails", hint: "Everything stays in the app." }, { value: true, label: "Yes, once a week", hint: "You can turn it off at any time." }].map((o) => {
          const on = data.weeklyEmail === o.value;
          return (
            <button key={String(o.value)} onClick={() => setData((x) => ({ ...x, weeklyEmail: o.value }))} aria-pressed={on} style={{ textAlign: "left", background: on ? T.accentSoft : T.card, border: `1px solid ${on ? T.accent : T.border}`, borderRadius: 12, padding: "14px 16px", cursor: "pointer", fontFamily: T.font, color: T.text }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{o.label}</div>
              <div style={{ fontSize: 13, color: T.muted, marginTop: 2 }}>{o.hint}</div>
            </button>
          );
        })}
      </div>
      <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.6, marginBottom: 12 }}>Emails come from "GA" with a neutral subject line. The sender address does include goddessalert.com.</div>
    </>), canNext: true },
  ];

  const current = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div style={{ ...css.page, justifyContent: "center" }}>
      <div style={{ display: "flex", gap: 6, justifyContent: "center", marginBottom: 40 }}>
        {steps.map((_, i) => (<div key={i} style={{ width: i === step ? 24 : 8, height: 8, borderRadius: 4, background: i <= step ? T.accent : T.border, transition: "all 0.3s ease" }} />))}
      </div>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ marginBottom: 16, display: "flex", justifyContent: "center" }}><Icon name={current.icon} size={44} color={T.accent} /></div>
        <div style={{ fontSize: 22, fontWeight: "bold", color: T.text, marginBottom: 8 }}>{current.title}</div>
        <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.6 }}>{current.subtitle}</div>
      </div>
      {current.field}
      <button disabled={saving} style={{ ...css.btn, opacity: current.canNext && !saving ? 1 : 0.4, cursor: saving ? "wait" : "pointer" }} onClick={() => current.canNext && !saving && (isLast ? saveAndContinue() : setStep((s) => s + 1))}>
        {saving ? "Saving..." : isLast ? "Let's go →" : "Continue →"}
      </button>
    </div>
  );
}

// ─── SUBSCRIPTION BANNER ───────────────────────────────────

function SubscriptionBanner({ subscription, onUpgrade }) {
  const upgradeButtons = (
    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
      <button onClick={() => onUpgrade("monthly")} style={{ flex: 1, background: T.accent, color: T.onAccent, border: "none", borderRadius: 20, padding: "8px 14px", fontWeight: "bold", fontSize: 12, cursor: "pointer", fontFamily: T.font }}>€4.99/month</button>
      <button onClick={() => onUpgrade("yearly")} style={{ flex: 1, background: "transparent", color: T.accent, border: `1px solid ${T.accent}`, borderRadius: 20, padding: "8px 14px", fontWeight: "bold", fontSize: 12, cursor: "pointer", fontFamily: T.font }}>€29.99/year</button>
    </div>
  );

  if (!subscription) {
    return (
      <div style={{ padding: "0 24px 8px" }}>
        <div style={{ background: T.accentSoft, border: `1px solid ${T.premium}`, borderRadius: 16, padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: "bold", color: T.premium }}>Premium Trial Active</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>7 days remaining{upgradeButtons}</div>
          </div>
          <div style={{ background: T.premium, color: T.onAccent, fontSize: 10, fontWeight: "bold", padding: "4px 10px", borderRadius: 20, letterSpacing: 1, textTransform: "uppercase" }}>7-day trial</div>
        </div>
      </div>
    );
  }

  const { status, trial_end, current_period_end } = subscription;
  if (status === "active" && !trial_end) return null;

  if (status === "trialing" && trial_end) {
    const daysLeft = daysUntilDate(trial_end);
    return (
      <div style={{ padding: "0 24px 8px" }}>
        <div style={{ background: T.accentSoft, border: `1px solid ${T.premium}`, borderRadius: 16, padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: "bold", color: T.premium }}>Premium Trial Active</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{daysLeft === 0 ? "Last day of your trial" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} remaining`}{upgradeButtons}</div>
          </div>
          <div style={{ background: T.premium, color: T.onAccent, fontSize: 10, fontWeight: "bold", padding: "4px 10px", borderRadius: 20, letterSpacing: 1, textTransform: "uppercase" }}>trial</div>
        </div>
      </div>
    );
  }

  if (status === "past_due") {
    return (
      <div style={{ padding: "0 24px 8px" }}>
        <div style={{ background: "#FDECEA", border: `1px solid ${T.red}`, borderRadius: 16, padding: "14px 18px" }}>
          <div style={{ fontSize: 13, fontWeight: "bold", color: T.red, marginBottom: 4 }}><Icon name="alert" size={16} style={{ marginRight: 6, marginTop: -2 }} />Payment failed</div>
          <div style={{ fontSize: 11, color: T.muted, lineHeight: 1.6 }}>Your payment could not be processed. Please update your payment details to keep your access.</div>
        </div>
      </div>
    );
  }

  if (status === "canceled" && current_period_end) {
    const daysLeft = daysUntilDate(current_period_end);
    if (daysLeft > 0) {
      return (
        <div style={{ padding: "0 24px 8px" }}>
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "14px 18px" }}>
            <div style={{ fontSize: 13, color: T.muted }}>Your subscription has been cancelled. You still have access for <span style={{ color: T.text }}>{daysLeft} day{daysLeft === 1 ? "" : "s"}</span>.</div>
          </div>
        </div>
      );
    }
  }

  return null;
}

// ─── NO ACCESS ─────────────────────────────────────────────

function NoAccessScreen({ onUpgrade }) {
  return (
    <div style={{ ...css.page, justifyContent: "center", textAlign: "center" }}>
      <div style={{ marginBottom: 24, display: "flex", justifyContent: "center" }}><Icon name="lock" size={44} color={T.accent} /></div>
      <div style={{ fontSize: 22, color: T.accent, marginBottom: 12 }}>Your trial has expired</div>
      <div style={{ fontSize: 14, color: T.muted, lineHeight: 1.8, marginBottom: 32 }}>Upgrade to Premium to keep using your ideas, reminders, and attention score.</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
        <button onClick={() => onUpgrade("monthly")} style={css.btn}>€4.99 per month</button>
        <button onClick={() => onUpgrade("yearly")} style={{ ...css.btn, background: "transparent", color: T.accent, border: `1px solid ${T.accent}` }}>€29.99 per year — best value</button>
      </div>
    </div>
  );
}

// ─── MAIN APP ──────────────────────────────────────────────

function MainApp({ partnerData }) {
  const name = partnerData?.herName ? partnerData.herName.charAt(0).toUpperCase() + partnerData.herName.slice(1) : "her";

  const [tab, setTab] = useState("home");
  const [focusProfile, setFocusProfile] = useState(false); // Home → Progress, direct naar het profiel
  const clearFocusProfile = useCallback(() => setFocusProfile(false), []);
  const [currentUser, setCurrentUser] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false);
  const [score, setScore] = useState(50);
  const [scoreLoaded, setScoreLoaded] = useState(false);
  const [scoreVersion, setScoreVersion] = useState(0);
  const [streak, setStreak] = useState(1);
  const [longestStreak, setLongestStreak] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScoreModal, setShowScoreModal] = useState(false);
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [showTheCode, setShowTheCode] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [newEvent, setNewEvent] = useState({ name: "", date: "", daysBefore: 7 });
  const [newReminder, setNewReminder] = useState({ title: "", date: "", time: "", repeat: "never" });
  const [events, setEvents] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [gestureDone, setGestureDone] = useState(false);
  const [gestureRating, setGestureRating] = useState(null);
  const [tipIndex, setTipIndex] = useState(0);
  const [showRatingThanks, setShowRatingThanks] = useState(false);
  const [weeklyRating, setWeeklyRating] = useState(null);
  const [scorePercentages, setScorePercentages] = useState({ reminders: 0, gestures: 0, checkins: 0 });
  const [notifyEmail, setNotifyEmail] = useState(false);
  const [notifyPush, setNotifyPush] = useState(false);
  const [notifyDay, setNotifyDay] = useState("mon");
  const [notifyTime, setNotifyTime] = useState("09:00");
  const [notifyTipEmail, setNotifyTipEmail] = useState(false);
  const [prefSaved, setPrefSaved] = useState(false);
  const [tips, setTips] = useState([]);
  const [pendingReactionId, setPendingReactionId] = useState(null);
  // Weekthema, frequentie van extra ideeën en "Plan it" (zie src/weekly.js).
  const [week, setWeek] = useState(null);
  const [tipSchedule, setTipSchedule] = useState({ ideaToday: true, nextIdeaDate: null });
  const [tipFrequency, setTipFrequency] = useState(undefined); // undefined = laden, null = nog niet gekozen
  const [planIt, setPlanIt] = useState(null); // { title, heading?, tipId?, weeklyProgressId? }
  const [nudgeMessage, setNudgeMessage] = useState(null);
  const [showFirstAidKit, setShowFirstAidKit] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setCurrentUser(session?.user || null);
    });

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUser(session?.user || null);
    });

    return () => authSub.unsubscribe();
  }, []);

  useEffect(() => {
    async function loadSubscription() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setSubscriptionLoaded(true); return; }
      const { data } = await supabase.from("subscriptions").select("*").eq("user_id", user.id).maybeSingle();
      setSubscription(data || null);
      setSubscriptionLoaded(true);
    }
    loadSubscription();
  }, []);

  useEffect(() => {
    async function loadEvents() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from("events").select("*").eq("user_id", user.id);
        if (data) {
          const sorted = [...data].sort((a, b) => daysUntil(a.date) - daysUntil(b.date));
          setEvents(sorted);
        }
      }
    }
    loadEvents();
  }, []);

  useEffect(() => {
    async function calculateScore() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const sevenDaysAgoISO = sevenDaysAgo.toISOString();
      const sevenDaysAgoDate = sevenDaysAgo.toISOString().split("T")[0];
      const today = new Date().toISOString().split("T")[0];

      const { data: latestAssessment } = await supabase
        .from("assessments")
        .select("attentiveness, gestures, presence, awareness, priority, appreciation")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      let baseScore = 30;

      if (latestAssessment) {
        const vals = [
          latestAssessment.attentiveness,
          latestAssessment.gestures,
          latestAssessment.presence,
          latestAssessment.awareness,
          latestAssessment.priority,
          latestAssessment.appreciation,
        ].filter(Boolean);
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        if (avg <= 2.0) baseScore = 38;
        else if (avg <= 3.0) baseScore = 44;
        else if (avg <= 4.0) baseScore = 50;
        else baseScore = 54;
      }

      let score = baseScore;

      const { data: streakData } = await supabase
        .from("streaks")
        .select("current_streak, last_active_date")
        .eq("user_id", user.id)
        .maybeSingle();

      const currentStreak = streakData?.current_streak || 0;
      const lastActiveDate = streakData?.last_active_date || null;

      if (currentStreak >= 30) score += 14;
      else if (currentStreak >= 14) score += 9;
      else if (currentStreak >= 7) score += 5;
      else if (currentStreak >= 3) score += 2;

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split("T")[0];

      if (lastActiveDate && lastActiveDate !== today && lastActiveDate !== yesterdayStr) {
        score -= 4;
      }

      const { data: checkins } = await supabase
        .from("health_scores")
        .select("score, recorded_at")
        .eq("user_id", user.id)
        .gte("recorded_at", sevenDaysAgoISO)
        .order("recorded_at", { ascending: false })
        .limit(1);

      if (checkins && checkins.length > 0) {
        const c = checkins[0];
        if (c.score >= 4) score += 6;
        else if (c.score === 3) score += 3;
        else if (c.score <= 2) score -= 2;
      } else {
        score -= 3;
      }

      const { data: remindersData } = await supabase
        .from("reminders")
        .select("done, date")
        .eq("user_id", user.id)
        .gte("date", sevenDaysAgoDate);

      if (remindersData && remindersData.length > 0) {
        // Haar reactie telt bewust niet mee (besluit founder 2026-12-12): de score meet wat hij doet,
        // de reacties zijn zijn eigen spiegel op Progress.
        let reminderPoints = 0;
        for (const r of remindersData) {
          if (r.done) reminderPoints += 2;
          else reminderPoints -= 1;
        }
        score += Math.min(8, Math.max(-6, reminderPoints));
      }

      const hasCheckin = checkins && checkins.length > 0;
      if (score > 75 && (currentStreak < 7 || !hasCheckin)) {
        score = Math.min(score, 75);
      }

      if (score > 88 && currentStreak < 30) {
        score = Math.min(score, 88);
      }

      score = Math.max(10, Math.min(95, score));

      setScore(score);
      setScoreLoaded(true);
    }

    calculateScore();
  }, [scoreVersion]);

  useEffect(() => {
    async function loadReminders() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from("reminders").select("*").eq("user_id", user.id).order("date", { ascending: true });
        if (data) setReminders(data);
      }
    }
    loadReminders();
  }, []);

  useEffect(() => {
    async function loadTips() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase.functions.invoke("get-tips", {
        body: { userId: user.id },
      });

      if (error || !data?.tips) return;

      setTips(data.tips);
      if (data.seenToday) setTipIndex(1);
      setTipSchedule({ ideaToday: data.ideaToday !== false, nextIdeaDate: data.nextIdeaDate || null });
      // Na get-tips: die maakt de week zo nodig al aan.
      setWeek(await loadWeek());
    }

    loadTips();
  }, []);

  useEffect(() => {
    async function loadPreferences() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle();
      if (data) {
        setNotifyEmail(data.notify_email ?? false);
        setNotifyPush(data.notify_push ?? false);
        setNotifyDay(data.notify_day ?? "mon");
        setNotifyTime(data.notify_time ?? "09:00");
        setNotifyTipEmail(data.notify_tip_email ?? false);
      }
      // Kolom ontbreekt (migratie nog niet uitgevoerd): geen intro tonen.
      setTipFrequency(data && !("tip_frequency" in data) ? "daily" : data?.tip_frequency ?? null);
    }
    loadPreferences();
  }, []);

  useEffect(() => {
    async function loadWeeklyRating() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const { data } = await supabase.from("health_scores").select("score").eq("user_id", user.id).gte("recorded_at", sevenDaysAgo.toISOString()).order("recorded_at", { ascending: false }).limit(1);
      if (data && data.length > 0) {
        const s = data[0].score;
        setWeeklyRating(s >= 4 ? "great" : s === 3 ? "good" : s === 2 ? "ok" : "poor");
      }
    }
    loadWeeklyRating();
  }, []);

  useEffect(() => {
    async function calculatePercentages() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const sevenDaysAgoDate = sevenDaysAgo.toISOString().split("T")[0];
      const sevenDaysAgoISO = sevenDaysAgo.toISOString();
      const { data: allReminders } = await supabase.from("reminders").select("done").eq("user_id", user.id).gte("date", sevenDaysAgoDate);
      const totalReminders = allReminders?.length || 0;
      const doneReminders = allReminders?.filter((r) => r.done).length || 0;
      const remindersPct = totalReminders === 0 ? 0 : Math.round((doneReminders / totalReminders) * 100);
      const { data: seenThisWeek } = await supabase.from("seen_tips").select("id").eq("user_id", user.id).gte("seen_at", sevenDaysAgoISO);
      const gesturesPct = Math.min(100, Math.round(((seenThisWeek?.length || 0) / 7) * 100));
      const { data: checkins } = await supabase.from("health_scores").select("id").eq("user_id", user.id).gte("recorded_at", sevenDaysAgoISO);
      const checkinsPct = checkins && checkins.length > 0 ? 100 : 0;
      setScorePercentages({ reminders: remindersPct, gestures: gesturesPct, checkins: checkinsPct });
    }
    calculatePercentages();
  }, []);

  useEffect(() => {
    async function updateStreak() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const today = new Date().toISOString().split("T")[0];
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split("T")[0];
      const { data: existing } = await supabase.from("streaks").select("*").eq("user_id", user.id).maybeSingle();
      if (!existing) {
        await supabase.from("streaks").insert({ user_id: user.id, current_streak: 1, longest_streak: 1, last_active_date: today });
        setStreak(1); setLongestStreak(1);
        return;
      }
      if (existing.last_active_date === today) {
        setStreak(existing.current_streak);
        setLongestStreak(existing.longest_streak);
        return;
      }
      if (existing.last_active_date === yesterdayStr) {
        const newStreak = existing.current_streak + 1;
        const newLongest = Math.max(newStreak, existing.longest_streak);
        await supabase.from("streaks").update({ current_streak: newStreak, longest_streak: newLongest, last_active_date: today, updated_at: new Date().toISOString() }).eq("user_id", user.id);
        setStreak(newStreak); setLongestStreak(newLongest);
      } else {
        await supabase.from("streaks").update({ current_streak: 1, last_active_date: today, updated_at: new Date().toISOString() }).eq("user_id", user.id);
        setStreak(1); setLongestStreak(existing.longest_streak);
      }
    }
    updateStreak();
  }, []);

  const currentTip = tips.length > 0 ? tips[tipIndex % tips.length] : null;

  function hasAccess() {
    if (!subscriptionLoaded) return true;
    if (!subscription) return true;
    const { status, trial_end, current_period_end } = subscription;
    if (status === "free") return true;
    if (status === "trialing" && trial_end && new Date(trial_end) > new Date()) return true;
    if (status === "active") return true;
    if (status === "past_due") return true;
    if (status === "canceled" && current_period_end && new Date(current_period_end) > new Date()) return true;
    return false;
  }

  function isPremium() {
    if (!subscriptionLoaded) return true;
    if (!subscription) return false;
    const { status, trial_end, current_period_end } = subscription;
    if (status === "free") return false;
    if (status === "trialing" && trial_end && new Date(trial_end) > new Date()) return true;
    if (status === "active") return true;
    if (status === "past_due") return true;
    if (status === "canceled" && current_period_end && new Date(current_period_end) > new Date()) return true;
    return false;
  }

  async function handleUpgrade(plan) {
    const userEmail = currentUser?.email || "";
    const priceId = plan === "yearly" ? "price_1TLThd5ueCdcfjYzCRQL6Cx8" : "price_1TLTfg5ueCdcfjYzJjllByzI";
    const { data, error } = await supabase.functions.invoke("bright-worker", { body: { action: "create-checkout", priceId, email: userEmail, successUrl: window.location.origin + "?upgraded=true", cancelUrl: window.location.origin } });
    if (data?.url) window.location.href = data.url;
    else console.error("Stripe error:", JSON.stringify(error), JSON.stringify(data));
  }

  async function rateTip(rating) {
    setGestureRating(rating); setShowRatingThanks(true);
    if (currentTip) {
      const user = currentUser;
      if (user) {
        // Ook bij een tip die al eens eerder is beoordeeld of gezien: beoordeling en tijdstip
        // bijwerken (onConflict). created_at in tip_ratings = moment van afronden; get-tips en
        // het weekoverzicht tellen daarop.
        const now = new Date().toISOString();
        await supabase.from("tip_ratings").upsert({ user_id: user.id, tip_id: currentTip.id, rating, created_at: now }, { onConflict: "user_id,tip_id" });
        await supabase.from("seen_tips").upsert({ user_id: user.id, tip_id: currentTip.id, rating: rating === "up" ? "up" : "down", seen_at: now }, { onConflict: "user_id,tip_id" });
      }
    }
    setTimeout(() => { setShowRatingThanks(false); setGestureRating(null); setGestureDone(false); setTipIndex((i) => i + 1); }, 1800);
  }

  async function handleDeleteAccount() {
    setDeleteLoading(true); setDeleteError("");
    try {
      const user = currentUser;
      if (!user) throw new Error("Not logged in");
      const uid = user.id;
      await supabase.from("tip_ratings").delete().eq("user_id", uid);
      await supabase.from("health_scores").delete().eq("user_id", uid);
      await supabase.from("reminders").delete().eq("user_id", uid);
      await supabase.from("events").delete().eq("user_id", uid);
      await supabase.from("partners").delete().eq("user_id", uid);
      await supabase.from("subscriptions").delete().eq("user_id", uid);
      await supabase.from("seen_tips").delete().eq("user_id", uid);
      await supabase.from("streaks").delete().eq("user_id", uid);
      await supabase.from("user_preferences").delete().eq("user_id", uid);
      await supabase.from("users").delete().eq("id", uid);
      await supabase.functions.invoke("bright-worker", { body: { action: "delete-account", userId: uid } });
      await supabase.auth.signOut();
      window.location.href = "https://goddessalert.com";
    } catch (err) {
      setDeleteError("Something went wrong. Please contact hello@goddessalert.com.");
      setDeleteLoading(false);
    }
  }

  async function addEvent() {
    if (!newEvent.name || !newEvent.date) return;
    try {
      const user = currentUser;
      if (!user) return;
      const { error } = await supabase.from("events").insert({
        user_id: user.id, name: newEvent.name, date: newEvent.date,
        days_before: newEvent.daysBefore || 7, emoji: "📅", repeat_yearly: true
      });
      if (error) { console.error("Event insert error:", error); return; }
      const { data: fresh } = await supabase.from("events").select("*").eq("user_id", user.id);
      if (fresh) setEvents([...fresh].sort((a, b) => daysUntil(a.date) - daysUntil(b.date)));
    } catch (err) {
      console.error("addEvent error:", err);
    }
    setNewEvent({ name: "", date: "", daysBefore: 7 });
    setShowAddModal(false);
  }

  async function addReminder() {
    if (!newReminder.title || !newReminder.date || !newReminder.time) return;
    try {
      const user = currentUser;
      if (!user) return;
      const { error } = await supabase.from("reminders").insert({
        user_id: user.id, title: newReminder.title, date: newReminder.date,
        time: newReminder.time, repeat: newReminder.repeat, done: false
      });
      if (error) { console.error("Reminder insert error:", error); return; }
      const { data: fresh } = await supabase.from("reminders").select("*").eq("user_id", user.id).order("date", { ascending: true });
      if (fresh) setReminders(fresh);
    } catch (err) {
      console.error("addReminder error:", err);
    }
    setNewReminder({ title: "", date: "", time: "", repeat: "never" });
    setShowAddReminder(false);
  }

  async function toggleReminder(id) {
    const newDone = !reminders.find((x) => x.id === id)?.done;
    setReminders((r) => r.map((x) => (x.id === id ? { ...x, done: newDone, completed_at: newDone ? new Date().toISOString() : null } : x)));
    await supabase.from("reminders")
      .update({ done: newDone, completed_at: newDone ? new Date().toISOString() : null })
      .eq("id", id);
    if (newDone) setPendingReactionId(id);
    else setPendingReactionId(null);

    // Ingeplande tip: afvinken = gedaan (telt als afgeronde tip, net als Done op Home).
    const r = reminders.find((x) => x.id === id);
    if (newDone && r?.tip_id && currentUser) {
      await supabase.from("tip_ratings").upsert({ user_id: currentUser.id, tip_id: r.tip_id, rating: "up", created_at: new Date().toISOString() }, { onConflict: "user_id,tip_id", ignoreDuplicates: true });
    }
    // Ingepland weekthema: afvinken = een stap (challenge) of afgerond (reflectief); terugzetten = eraf.
    if (r?.weekly_progress_id && week?.id === r.weekly_progress_id) {
      if (week.theme.kind === "challenge") setWeek(await stepCount(week, newDone ? 1 : -1));
      else if (newDone && !week.completed_at) setWeek(await updateWeek(week, { completed_at: new Date().toISOString() }));
    }
  }

  async function refreshReminders() {
    if (!currentUser) return;
    const { data: fresh } = await supabase.from("reminders").select("*").eq("user_id", currentUser.id).order("date", { ascending: true });
    if (fresh) setReminders(fresh);
  }

  async function saveTipFrequency(value) {
    setTipFrequency(value);
    if (!currentUser) return;
    await supabase.from("user_preferences").upsert({ user_id: currentUser.id, tip_frequency: value, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  }

  // Reactie bij een afgevinkte To-do (zie src/reactions.js). De dag is de dag van afvinken.
  async function saveReminderReaction(id, reaction) {
    setPendingReactionId(null);
    await saveReaction({ source: "reminder", sourceId: id, occurredOn: localDate(0), reaction });
    const message = await nudgeFor(reaction);
    if (message) {
      setNudgeMessage(message);
      setTimeout(() => setNudgeMessage(null), 6000);
    }
  }

  const healthScore = score;
  const scoreColor = healthScore >= 85 ? T.green : healthScore >= 70 ? T.accent : healthScore >= 50 ? T.accent : T.red;
  const scoreZone = healthScore >= 85 ? "Exceptional" : healthScore >= 70 ? "On track" : healthScore >= 50 ? "Getting there" : "Room to grow";

  if (subscriptionLoaded && !hasAccess()) return <NoAccessScreen onUpgrade={handleUpgrade} />;

  return (
    <div style={{ width: "100%", maxWidth: 420, paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ padding: "32px 24px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: T.accent, letterSpacing: -0.3 }}>GoddessAlert</div>
          <div style={{ fontSize: 11, color: T.muted, letterSpacing: 2, textTransform: "uppercase", marginTop: 2 }}>for attentive men</div>
          {streak > 1 && (
            <div style={{ fontSize: 11, color: T.accent, marginTop: 4 }}>
              <Icon name="flame" size={14} style={{ marginRight: 4, marginTop: -2 }} />{streak} {streak === 1 ? "day" : "days"} in a row
            </div>
          )}
        </div>
        {isPremium() ? (
          <div onClick={() => setShowScoreModal(true)} style={{ width: 56, height: 56, borderRadius: "50%", border: `3px solid ${scoreColor}`, background: T.accentSoft, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <div style={{ fontSize: 18, fontWeight: "bold", color: scoreColor, lineHeight: 1 }}>{healthScore}</div>
            <div style={{ fontSize: 8, color: T.muted, letterSpacing: 1, textTransform: "uppercase" }}>score</div>
          </div>
        ) : (
          <div style={{ width: 56, height: 56, borderRadius: "50%", border: `3px solid ${T.border}`, background: T.accentSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="lock" size={22} color={T.muted} />
          </div>
        )}
      </div>

      <SubscriptionBanner subscription={subscription} onUpgrade={handleUpgrade} />

     {tab === "home" && (
  <ErrorBoundary>
    <HomeTab
      score={score}
      setScore={setScore}
      weeklyRating={weeklyRating}
      setWeeklyRating={setWeeklyRating}
      gestureDone={gestureDone}
      setGestureDone={setGestureDone}
      showRatingThanks={showRatingThanks}
      setShowRatingThanks={setShowRatingThanks}
      gestureRating={gestureRating}
      setGestureRating={setGestureRating}
      tips={tips}
      tipIndex={tipIndex}
      setTipIndex={setTipIndex}
      events={events}
      rateTip={rateTip}
      setScoreVersion={setScoreVersion}
      isPremium={isPremium()}
      showFirstAidKit={showFirstAidKit}
      setShowFirstAidKit={setShowFirstAidKit}
      onOpenProfile={() => { setFocusProfile(true); setTab("score"); }}
      week={week}
      setWeek={setWeek}
      reminders={reminders}
      tipSchedule={tipSchedule}
      onPlan={(title, extra = {}) => setPlanIt({ title, ...extra })}
      onOpenTodo={() => setTab("reminders")}
    />
  </ErrorBoundary>
)}

      {tab === "events" && (
        <ErrorBoundary>
          <EventsTab
            events={events}
            setEvents={setEvents}
            isPremium={isPremium()}
            onUpgrade={() => handleUpgrade("monthly")}
          />
        </ErrorBoundary>
      )}

      {tab === "reminders" && (
        <ErrorBoundary>
          <RemindersTab
            reminders={reminders}
            setReminders={setReminders}
            toggleReminder={toggleReminder}
            saveReaction={saveReminderReaction}
            skipReaction={() => setPendingReactionId(null)}
            pendingReactionId={pendingReactionId}
            nudgeMessage={nudgeMessage}
            isPremium={isPremium()}
            onUpgrade={() => handleUpgrade("monthly")}
          />
        </ErrorBoundary>
      )}

      {tab === "settings" && (
        <ErrorBoundary>
          <SettingsTab
            notifyEmail={notifyEmail}
            setNotifyEmail={setNotifyEmail}
            notifyPush={notifyPush}
            setNotifyPush={setNotifyPush}
            notifyDay={notifyDay}
            setNotifyDay={setNotifyDay}
            notifyTime={notifyTime}
            setNotifyTime={setNotifyTime}
            notifyTipEmail={notifyTipEmail}
            setNotifyTipEmail={setNotifyTipEmail}
            tipFrequency={tipFrequency || "daily"}
            setTipFrequency={saveTipFrequency}
            showTheCode={showTheCode}
            setShowTheCode={setShowTheCode}
            isPremium={isPremium()}
            onUpgrade={() => handleUpgrade("monthly")}
            currentUser={currentUser}
          />
        </ErrorBoundary>
      )}

      {tab === "score" && (
        <ErrorBoundary>
          <HealthTab
            healthScore={healthScore}
            scoreColor={scoreColor}
            scoreZone={scoreZone}
            name={name}
            streak={streak}
            longestStreak={longestStreak}
            scorePercentages={scorePercentages}
            gestureDone={gestureDone}
            showRatingThanks={showRatingThanks}
            showTheCode={showTheCode}
            setShowTheCode={setShowTheCode}
            isPremium={isPremium()}
            onUpgrade={() => handleUpgrade("monthly")}
            focusProfile={focusProfile}
            onProfileFocused={clearFocusProfile}
          />
        </ErrorBoundary>
      )}

      {/* Bottom Nav */}
      <div style={css.nav}>
        {[{ id: "home", icon: "home", label: "Home" }, { id: "events", icon: "calendar", label: "Dates" }, { id: "reminders", icon: "checklist", label: "To-do" }, { id: "score", icon: "chart", label: "Progress" }, { id: "settings", icon: "settings", label: "Settings" }].map((n) => (
          <button key={n.id} onClick={() => setTab(n.id)} aria-current={tab === n.id ? "page" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, cursor: "pointer", background: "none", border: "none", padding: "2px 6px", minWidth: 56, fontFamily: T.font, color: tab === n.id ? T.accent : T.faint }}>
            <Icon name={n.icon} size={22} />
            <div style={{ fontSize: 11, fontWeight: tab === n.id ? 600 : 500 }}>{n.label}</div>
          </button>
        ))}
      </div>

      {nudgeMessage && (
        <div style={{ position: "fixed", bottom: 140, left: "50%", transform: "translateX(-50%)", background: T.card, border: `1px solid ${T.accent}`, borderRadius: 16, padding: "14px 20px", fontSize: 13, color: T.accent, textAlign: "center", zIndex: 300, maxWidth: 320, boxShadow: "0 4px 24px rgba(15, 30, 58, 0.18)" }}>
          {nudgeMessage}
        </div>
      )}

      {showAddModal && (
        <div style={css.modal} onClick={() => setShowAddModal(false)}>
          <div style={css.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 20, fontWeight: "bold", color: T.accent, marginBottom: 6 }}>Add Event</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 18 }}>What do you want to remember?</div>
            <input style={css.input} placeholder="Event name (e.g. Her work promotion)" value={newEvent.name} onChange={(e) => setNewEvent((n) => ({ ...n, name: e.target.value }))} />
            <input style={css.input} type="date" value={newEvent.date} onChange={(e) => setNewEvent((n) => ({ ...n, date: e.target.value }))} />
            <div style={{ fontSize: 12, color: T.muted, marginBottom: 8 }}>Alert me X days before:</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>{[3, 7, 14, 30].map((d) => (<button key={d} onClick={() => setNewEvent((n) => ({ ...n, daysBefore: d }))} style={{ flex: 1, background: newEvent.daysBefore === d ? T.accent : T.accentSoft, color: newEvent.daysBefore === d ? T.onAccent : T.text, border: `1px solid ${newEvent.daysBefore === d ? T.accent : T.border}`, borderRadius: 10, padding: "10px 4px", fontSize: 13, fontWeight: "bold", cursor: "pointer", fontFamily: T.font }}>{d}d</button>))}</div>
            <button style={css.btn} onClick={addEvent}>Save Event</button>
            <button style={{ ...css.btnGhost, marginTop: 10 }} onClick={() => setShowAddModal(false)}>Cancel</button>
          </div>
        </div>
      )}

      {planIt && (
        <PlanItSheet
          title={planIt.title}
          heading={planIt.heading}
          slots={planIt.slots}
          maxSlots={planIt.maxSlots}
          tipId={planIt.tipId}
          weeklyProgressId={planIt.weeklyProgressId}
          onClose={() => setPlanIt(null)}
          onSaved={async () => { setPlanIt(null); await refreshReminders(); }}
        />
      )}
      {tipFrequency === null && <WhatsNew onDone={saveTipFrequency} />}

      {showAddReminder && (
        <div style={{ ...css.modal, alignItems: "flex-end", overflowY: "auto" }} onClick={() => setShowAddReminder(false)}>
          <div style={{ ...css.modalBox, maxHeight: "90vh", overflowY: "auto", width: "100%", maxWidth: 420, boxSizing: "border-box" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 20, fontWeight: "bold", color: T.accent, marginBottom: 6 }}>New Reminder</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 18 }}>Something you want to do for her, or for the two of you.</div>
            <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>What do you want to do?</label>
            <input style={css.input} placeholder="e.g. Take out the rubbish" value={newReminder.title} onChange={(e) => setNewReminder((r) => ({ ...r, title: e.target.value }))} />
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}><label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Date</label><input style={{ ...css.input, marginBottom: 12 }} type="date" value={newReminder.date} onChange={(e) => setNewReminder((r) => ({ ...r, date: e.target.value }))} /></div>
              <div style={{ flex: 1 }}><label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Time</label><input style={{ ...css.input, marginBottom: 12 }} type="time" value={newReminder.time} onChange={(e) => setNewReminder((r) => ({ ...r, time: e.target.value }))} /></div>
            </div>
            <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8, display: "block" }}>Repeat</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>{["never", "daily", "weekly", "monthly"].map((opt) => (<button key={opt} onClick={() => setNewReminder((r) => ({ ...r, repeat: opt }))} style={{ flex: 1, background: newReminder.repeat === opt ? T.accent : T.accentSoft, color: newReminder.repeat === opt ? T.onAccent : T.text, border: `1px solid ${newReminder.repeat === opt ? T.accent : T.border}`, borderRadius: 10, padding: "9px 4px", fontSize: 11, fontWeight: "bold", cursor: "pointer", fontFamily: T.font, textTransform: "capitalize" }}>{opt}</button>))}</div>
            <button style={{ ...css.btn, opacity: newReminder.title && newReminder.date && newReminder.time ? 1 : 0.4 }} onClick={addReminder}>Save Reminder</button>
            <button style={{ ...css.btnGhost, marginTop: 10 }} onClick={() => setShowAddReminder(false)}>Cancel</button>
          </div>
        </div>
      )}

      {showScoreModal && (
        <div style={css.modal} onClick={() => setShowScoreModal(false)}>
          <div style={css.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 20, fontWeight: "bold", color: scoreColor, marginBottom: 4 }}>Your attention score: {healthScore}</div>
            <div style={{ fontSize: 12, color: scoreColor, marginBottom: 12, letterSpacing: 1, textTransform: "uppercase" }}>{scoreZone}</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 16, lineHeight: 1.6 }}>Your score rises when you complete reminders, act consistently, and check in weekly. It drops when you go quiet.</div>
            <div style={{ fontSize: 14, color: T.text, lineHeight: 1.7 }}>
              {healthScore >= 85 ? "Consistent. That's what makes the difference." : healthScore >= 70 ? "You're on track. Stay consistent." : healthScore >= 50 ? "Building momentum. Small actions add up." : "Quiet week. Today is a good day to pick it up again."}
            </div>
            <button style={{ ...css.btn, marginTop: 20 }} onClick={() => setShowScoreModal(false)}>Got it</button>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div style={css.modal} onClick={() => !deleteLoading && setShowDeleteModal(false)}>
          <div style={css.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="trash" size={36} color={T.red} /></div>
              <div style={{ fontSize: 20, fontWeight: "bold", color: T.red, marginBottom: 8 }}>Delete my account</div>
              <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.7 }}>This will permanently delete all your data — events, reminders, check-ins, and your account. This cannot be undone.</div>
            </div>
            {deleteError && <div style={{ fontSize: 13, color: T.red, textAlign: "center", marginBottom: 12, padding: "10px", background: T.red + "15", borderRadius: 8 }}>{deleteError}</div>}
            <button style={{ ...css.btnDanger, opacity: deleteLoading ? 0.6 : 1, marginBottom: 10 }} onClick={handleDeleteAccount} disabled={deleteLoading}>{deleteLoading ? "Deleting..." : "Yes, delete everything"}</button>
            <button style={css.btnGhost} onClick={() => !deleteLoading && setShowDeleteModal(false)} disabled={deleteLoading}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── ROOT ───────────────────────────────────────────────────

export default function GoddessAlert() {
  const [screen, setScreen] = useState("login");
  const [partnerData, setPartnerData] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    async function handleSession(session) {
      if (session) {
        setCurrentUser(session.user);
        const { data: partner } = await supabase.from("partners").select("*").eq("user_id", session.user.id).maybeSingle();
        if (!partner) {
          setScreen("onboarding");
        } else {
          const { data: prefs } = await supabase
            .from("user_preferences")
            .select("assessment_completed_at, onboarding_skipped_assessment")
            .eq("user_id", session.user.id)
            .maybeSingle();
          const assessmentDone = prefs?.assessment_completed_at || prefs?.onboarding_skipped_assessment;
          setScreen(assessmentDone ? "app" : "assessment");
        }
        if (partner) setPartnerData({ herName: partner.name, herBirthday: partner.birthday });
      } else {
        setCurrentUser(null);
        setScreen("login");
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <div style={css.app}>
      {screen === "login" && <LoginScreen />}
      {screen === "onboarding" && <OnboardingScreen onDone={(data) => { setPartnerData(data); setNotifyEmail(data.weeklyEmail); setScreen("assessment"); }} currentUser={currentUser} />}
      {screen === "assessment" && (
        <SelfAssessmentScreen
          onDone={() => setScreen("app")}
          onSkip={() => setScreen("app")}
        />
      )}
      {screen === "app" && <MainApp partnerData={partnerData} />}
    </div>
  );
}
