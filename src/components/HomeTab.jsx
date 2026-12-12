import { useState, useEffect } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import FirstAidKit from "./FirstAidKit";
import Icon from "./Icon";
import GrowthNote from "./GrowthNote";
import ReactionPrompt from "./ReactionPrompt";
import WeeklyTheme from "./WeeklyTheme";

function daysUntil(dateStr) {
  const today = new Date();
  const target = new Date(dateStr + "T00:00:00");
  target.setFullYear(today.getFullYear());
  if (target.getMonth() === today.getMonth() && target.getDate() === today.getDate()) return 0;
  if (target < today) target.setFullYear(today.getFullYear() + 1);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function HomeTab({
  score,
  setScore,
  weeklyRating,
  setWeeklyRating,
  gestureDone,
  setGestureDone,
  showRatingThanks,
  setShowRatingThanks,
  gestureRating,
  setGestureRating,
  tips,
  tipIndex,
  setTipIndex,
  events,
  rateTip,
  setScoreVersion,
  isPremium,
  showFirstAidKit,
  setShowFirstAidKit,
  onOpenProfile,
  week,
  setWeek,
  reminders = [],
  tipSchedule = { ideaToday: true, nextIdeaDate: null },
  onPlan,
  onOpenTodo,
}) {
  const currentTip = tips.length > 0 ? tips[tipIndex % tips.length] : null;
  // "Set a reminder": is deze tip of dit weekthema al als open To-do ingepland?
  const plannedTip = currentTip ? reminders.find((r) => r.tip_id === currentTip.id && !r.done) : null;
  const plannedWeek = week ? reminders.filter((r) => r.weekly_progress_id === week.id && !r.done).length : 0;
  const fmtPlanned = (r) => new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" }) + ", " + String(r.time).slice(0, 5);
  const nextIdeaDay = tipSchedule.nextIdeaDate ? new Date(tipSchedule.nextIdeaDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long" }) : null;

  const [daysSinceSignup, setDaysSinceSignup] = useState(null);
  const [assessmentDone, setAssessmentDone] = useState(true);
  const [showNudgeModal, setShowNudgeModal] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

const [timeUntilMidnight, setTimeUntilMidnight] = useState({ hrs: "00", min: "00", sec: "00" });

useEffect(() => {
  function calcTimeUntilMidnight() {
    const now = new Date();
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const diff = midnight - now;
    const hrs = String(Math.floor(diff / (1000 * 60 * 60))).padStart(2, "0");
    const min = String(Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, "0");
    const sec = String(Math.floor((diff % (1000 * 60)) / 1000)).padStart(2, "0");
    setTimeUntilMidnight({ hrs, min, sec });
  }
  calcTimeUntilMidnight();
  const interval = setInterval(calcTimeUntilMidnight, 1000);
  return () => clearInterval(interval);
}, []);

useEffect(() => {
    async function loadNudgeData() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Dagen sinds registratie
        const { data: userData } = await supabase
          .from("users")
          .select("created_at")
          .eq("id", user.id)
          .maybeSingle();

        if (userData?.created_at) {
          const created = new Date(userData.created_at);
          const now = new Date();
          const days = Math.floor((now - created) / (1000 * 60 * 60 * 24));
          setDaysSinceSignup(days);

          // Dag 5 modal — alleen tonen als nog niet gedismissed
          if (days >= 5 && days < 7) {
            setShowNudgeModal(true);
          }
        }

        // Assessment status
        const { data: prefs } = await supabase
          .from("user_preferences")
          .select("assessment_completed_at, onboarding_skipped_assessment")
          .eq("user_id", user.id)
          .maybeSingle();

        setAssessmentDone(!!prefs?.assessment_completed_at);

      } catch (err) {
        console.error("loadNudgeData error:", err);
      }
    }
    loadNudgeData();
  }, []);

  const showDay2Banner = daysSinceSignup === 2 && !assessmentDone;
  const showDay6Message = daysSinceSignup >= 6 && !assessmentDone;

  return (
    <div style={{ padding: "8px 24px" }}>

      {/* ── Weekthema ── */}
      <WeeklyTheme week={week} setWeek={setWeek} plannedCount={plannedWeek} onPlan={onPlan} onOpenTodo={onOpenTodo} />

      {/* ── Dag 2 banner — assessment nudge ── */}
      {showDay2Banner && (
        <div style={{ background: T.accentSoft, border: `1px solid ${T.accent}44`, borderRadius: 14, padding: "14px 16px", marginBottom: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, color: T.accent, fontWeight: "bold", marginBottom: 3 }}>Know yourself first</div>
            <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.5 }}>Take a 2-min assessment to get tips tailored to your relationship.</div>
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{ background: T.accent, color: T.onAccent, border: "none", borderRadius: 20, padding: "7px 14px", fontWeight: "bold", fontSize: 12, cursor: "pointer", fontFamily: T.font, whiteSpace: "nowrap" }}
          >
            Start →
          </button>
        </div>
      )}

      {/* ── Dag 6 — trial koppeling boodschap ── */}
      {showDay6Message && (
        <div style={{ background: T.accentSoft, border: `1px solid ${T.premium}44`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
          <div style={{ fontSize: 13, color: T.premium, fontWeight: "bold", marginBottom: 3 }}>Your trial ends soon</div>
          <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.6 }}>
            Complete your assessment now — your results will be waiting if you upgrade to premium.
          </div>
        </div>
      )}

      {/* ── Weekly Check-in ── */}
      <div style={css.sectionTitle}>Weekly Check-in</div>
      <div style={weeklyRating ? css.cardAccent : css.card}>
        <div style={{ fontSize: 14, color: T.accent, marginBottom: 10 }}>"How attentive were you this week?"</div>
        {!weeklyRating ? (
          <div style={{ display: "flex", gap: 8 }}>
            {[
              { label: "Not really", val: "poor", score: 1 },
              { label: "Somewhat", val: "ok", score: 2 },
              { label: "Mostly", val: "good", score: 3 },
              { label: "Fully", val: "great", score: 4 },
            ].map((opt) => (
              <button key={opt.val} onClick={async () => {
                setWeeklyRating(opt.val);
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                  await supabase.from("health_scores").insert({ user_id: user.id, score: opt.score });
                  await new Promise((resolve) => setTimeout(resolve, 500));
                  if (setScoreVersion) setScoreVersion((v) => v + 1);
                }
              }} style={{ flex: 1, minHeight: 48, background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "10px 4px", color: T.text, cursor: "pointer", fontFamily: T.font, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{opt.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 15, color: T.text }}>
                {weeklyRating === "poor" && "You rated: Not really"}
                {weeklyRating === "ok" && "You rated: Somewhat"}
                {weeklyRating === "good" && "You rated: Mostly"}
                {weeklyRating === "great" && "You rated: Fully"}
              </div>
              <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>
                {weeklyRating === "poor" && "Honest answer. That's where it starts. Today's tip is a good first step."}
                {weeklyRating === "ok" && "A start. One more small thing this week makes a difference."}
                {weeklyRating === "good" && "Good week. Keep doing what worked."}
                {weeklyRating === "great" && "Great week. Enjoy it, and keep it up."}
              </div>
            </div>
            <button onClick={() => setWeeklyRating(null)} style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: 20, padding: "5px 12px", color: T.muted, fontSize: 11, cursor: "pointer", fontFamily: T.font }}>Redo</button>
          </div>
        )}
      </div>

      {/* ── Gisteren: hoe reageerde ze? (hooguit één vraag per dag) ── */}
      <ReactionPrompt events={events} />

      {/* ── Today's Gesture ── */}
      <div style={{ ...css.sectionTitle, marginTop: 16 }}>Today's Gesture</div>

      {!tipSchedule.ideaToday && !gestureDone && !showRatingThanks && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 18px", marginBottom: 10, fontSize: 14, color: T.muted, lineHeight: 1.6 }}>
          No extra idea today{nextIdeaDay ? `. The next one comes on ${nextIdeaDay}` : ""}. Your focus for this week is above.
        </div>
      )}

      {tipSchedule.ideaToday && !gestureDone && !showRatingThanks && tipIndex === 0 && currentTip && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 18px", marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.7, textTransform: "uppercase", color: T.signalText, display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: T.signal }} />Idea for today</div>
            <div style={{ fontSize: 10, color: T.muted, letterSpacing: 1 }}>#{tipIndex + 1}</div>
          </div>
          <div style={{ fontSize: 17, fontWeight: 500, color: T.text, lineHeight: 1.45 }}>{currentTip.content}</div>
{currentTip.category_tag && (
  <div style={{ display: "flex", gap: 8, alignItems: "flex-start", background: T.bg, borderRadius: 10, padding: "10px 12px", fontSize: 13, lineHeight: 1.4, color: T.muted, marginTop: 12 }}>
    <Icon name="info" size={16} style={{ marginTop: 1 }} />
    <span>Why this idea? It builds your {currentTip.category_tag.charAt(0).toUpperCase() + currentTip.category_tag.slice(1)}.</span>
  </div>
)}
          {!plannedTip && <button style={{ marginTop: 14, width: "100%", height: 48, background: T.accent, color: T.onAccent, border: "none", borderRadius: 12, fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: T.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={() => setGestureDone(true)}><Icon name="check" size={20} />Done</button>}
          {plannedTip ? (
            <button onClick={onOpenTodo} style={{ marginTop: 10, width: "100%", height: 44, background: T.accentSoft, color: T.accent, border: "none", borderRadius: 12, fontWeight: 500, fontSize: 14, cursor: "pointer", fontFamily: T.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="calendar" size={18} />Reminder set: {fmtPlanned(plannedTip)}<Icon name="chevron" size={16} /></button>
          ) : (
            <button onClick={() => onPlan(currentTip.content, { tipId: currentTip.id })} style={{ marginTop: 10, width: "100%", height: 44, background: T.card, color: T.text, border: `1px solid ${T.border}`, borderRadius: 12, fontWeight: 500, fontSize: 14, cursor: "pointer", fontFamily: T.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="bell" size={18} />Set a reminder</button>
          )}
        </div>
      )}

      {gestureDone && !showRatingThanks && currentTip && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 18px", marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.7, textTransform: "uppercase", color: T.muted, marginBottom: 8 }}>Idea for today</div>
          <div style={{ fontSize: 14, color: T.muted, lineHeight: 1.7, textDecoration: "line-through" }}>{currentTip.content}</div>
          <GrowthNote categoryTag={currentTip.category_tag} onOpenProfile={onOpenProfile} />
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: T.accentSoft, borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ fontSize: 13, color: T.muted }}>Was this tip useful?</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => rateTip("up")} style={{ background: T.accentSoft, border: `1px solid ${T.border}`, borderRadius: 20, padding: "6px 14px", cursor: "pointer", color: T.text, display: "flex", alignItems: "center" }} aria-label="Useful"><Icon name="thumbUp" size={18} /></button>
                <button onClick={() => rateTip("down")} style={{ background: T.accentSoft, border: `1px solid ${T.border}`, borderRadius: 20, padding: "6px 14px", cursor: "pointer", color: T.text, display: "flex", alignItems: "center" }} aria-label="Not useful"><Icon name="thumbDown" size={18} /></button>
              </div>
            </div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 8, textAlign: "center" }}>Your feedback helps us improve the tips</div>
          </div>
        </div>
      )}

      {showRatingThanks && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "28px 18px", marginBottom: 10, textAlign: "center" }}>
          <div style={{ marginBottom: 8, display: "flex", justifyContent: "center" }}><Icon name={gestureRating === "up" ? "check" : "doc"} size={32} color={T.accent} /></div>
          <div style={{ fontSize: 14, color: gestureRating === "up" ? T.green : T.muted }}>{gestureRating === "up" ? "Thanks. More like this coming." : "Noted. We'll send fewer like this."}</div>
        </div>
      )}

      {tipSchedule.ideaToday && !gestureDone && !showRatingThanks && tipIndex > 0 && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "28px 18px", marginBottom: 10, textAlign: "center" }}>
          <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="clock" size={36} color={T.accent} /></div>
          <div style={{ fontSize: 15, color: T.accent, marginBottom: 6 }}>You're all caught up</div>
          <div style={{ fontSize: 13, color: T.muted, marginBottom: 16 }}>Your next tip arrives in</div>
          <div style={{ display: "inline-flex", gap: 8, alignItems: "center", background: T.accentSoft, border: `1px solid ${T.accent}44`, borderRadius: 12, padding: "12px 20px" }}>
         {[{ val: timeUntilMidnight.hrs, label: "hrs" }, { val: ":", label: null }, { val: timeUntilMidnight.min, label: "min" }, { val: ":", label: null }, { val: timeUntilMidnight.sec, label: "sec" }].map((seg, i) =>
              seg.label === null
                ? <div key={i} style={{ fontSize: 22, color: T.accent, fontWeight: "bold", paddingBottom: 14 }}>:</div>
                : <div key={i} style={{ textAlign: "center" }}><div style={{ fontSize: 26, fontWeight: "bold", color: T.accent, fontFamily: T.font, fontVariantNumeric: "tabular-nums" }}>{seg.val}</div><div style={{ fontSize: 9, color: T.muted, textTransform: "uppercase", letterSpacing: 1 }}>{seg.label}</div></div>
            )}
          </div>
          <div style={{ fontSize: 11, color: T.muted, marginTop: 14 }}>Small, consistent attention builds something that lasts.</div>
        </div>
      )}

      {/* ── Coming up events ── */}
      {events.filter((e) => daysUntil(e.date) <= 14).slice(0, 1).map((ev) => (
        <div key={ev.id} style={{ ...css.cardAccent, marginTop: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: T.muted, letterSpacing: 0.7, textTransform: "uppercase", marginBottom: 8 }}>Coming up</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: T.bg, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}><Icon name="calendar" size={20} /></div>
              <div>
                <div style={{ fontSize: 15, fontWeight: "bold" }}>{ev.name}</div>
                <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>Coming up. A little planning now saves a scramble later.</div>
              </div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: "bold", color: daysUntil(ev.date) <= 3 ? T.red : T.accent }}>{daysUntil(ev.date) === 0 ? <Icon name="party" size={26} /> : daysUntil(ev.date)}</div>
              <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: 1 }}>{daysUntil(ev.date) === 0 ? "TODAY!" : "days"}</div>
            </div>
          </div>
        </div>
      ))}

      {/* ── Dag 5 modal ── */}
      {showNudgeModal && !nudgeDismissed && (
        <div style={css.modal} onClick={() => setNudgeDismissed(true)}>
          <div style={css.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="mirror" size={40} color={T.accent} /></div>
              <div style={{ fontSize: 18, color: T.accent, fontWeight: "bold", marginBottom: 8 }}>
                You've been using GoddessAlert for 5 days
              </div>
              <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.7 }}>
                Men who complete the self assessment get tips that actually fit their relationship. It takes 2 minutes and makes every tip more relevant.
              </div>
            </div>
            <button
              style={css.btn}
              onClick={() => {
                setNudgeDismissed(true);
                setShowNudgeModal(false);
                window.location.reload();
              }}
            >
              Start assessment →
            </button>
            <button
              style={{ ...css.btnGhost, marginTop: 10 }}
              onClick={async () => {
                setNudgeDismissed(true);
                setShowNudgeModal(false);
                try {
                  const { data: { user } } = await supabase.auth.getUser();
                  if (!user) return;
                  const { data: existing } = await supabase
                    .from("user_preferences")
                    .select("user_id")
                    .eq("user_id", user.id)
                    .maybeSingle();
                  if (existing) {
                    await supabase.from("user_preferences")
                      .update({ onboarding_skipped_assessment: true })
                      .eq("user_id", user.id);
                  } else {
                    await supabase.from("user_preferences")
                      .insert({ user_id: user.id, onboarding_skipped_assessment: true });
                  }
                } catch (err) {
                  console.error("nudge skip error:", err);
                }
              }}
            >
              Maybe later
            </button>
          </div>
        </div>
      )}

   {/* ── First Aid Kit ── */}
      <FirstAidKit showFirstAidKit={showFirstAidKit} setShowFirstAidKit={setShowFirstAidKit} />

    </div>
  );
}
