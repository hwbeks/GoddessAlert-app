import { useState, useEffect, useRef } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import TheCode from "./TheCode";
import Icon from "./Icon";
import { CATEGORIES, standingOf } from "../categories";
import { REACTIONS, localDate } from "../reactions";

// Groeigebied in de signaalkleur: een actiepunt, geen oordeel (daarom geen rood).
const STANDING_COLOR = { growth: T.signal, strength: T.green, steady: T.blue };
const STANDING_TEXT = { growth: T.signalText, strength: T.green, steady: T.blue };

export default function HealthTab({
  healthScore,
  scoreColor: scoreColorProp,
  scoreZone,
  name,
  streak,
  longestStreak,
  scorePercentages,
  gestureDone,
  showRatingThanks,
  showTheCode,
  setShowTheCode,
  isPremium,
  onUpgrade,
  focusProfile,
  onProfileFocused,
}) {
  const [assessment, setAssessment] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const profileRef = useRef(null);

  // Vanaf Home ("See your attentiveness profile"): na het laden naar het profiel scrollen.
  useEffect(() => {
    if (!focusProfile || !loaded) return;
    profileRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    onProfileFocused?.();
  }, [focusProfile, loaded, onProfileFocused]);
  const [partnerReactions, setPartnerReactions] = useState(null);

  // ✅ useEffect bij mount — getUser() is hier toegestaan
  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Assessment profiel
      const { data: assessmentData } = await supabase
        .from("assessments")
        .select("attentiveness, gestures, presence, awareness, priority, appreciation, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (assessmentData) setAssessment(assessmentData);
      setLoaded(true);

      // Haar reacties (tips, To-do's en gebeurtenissen) van de laatste 30 dagen; zie src/reactions.js.
      const { data: reactions } = await supabase
        .from("partner_reactions")
        .select("reaction")
        .eq("user_id", user.id)
        .gte("occurred_on", localDate(30));

      if (reactions && reactions.length > 0) {
        const count = (v) => reactions.filter((r) => r.reaction === v).length;
        setPartnerReactions({ 3: count(3), 2: count(2), 1: count(1), 0: count(0), total: reactions.length });
      }
    }

    loadData();
  }, []);

  return (
    <div style={{ padding: "8px 24px" }}>
      <div style={css.sectionTitle}>Attention score</div>
      <div style={isPremium ? css.cardNavy : css.card}>
        {isPremium ? (
          <div style={{ padding: "4px 0" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                <span style={{ fontSize: 56, fontWeight: 700, letterSpacing: -1.5, lineHeight: 1 }}>{healthScore}</span>
                <span style={{ fontSize: 16, color: T.navySoft }}>/ 100</span>
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, background: T.card, color: T.accent, padding: "4px 10px", borderRadius: 6 }}>
                {scoreZone || "Getting there"}
              </span>
            </div>
            <div style={{ fontSize: 15, color: T.onAccent, marginTop: 14, lineHeight: 1.45 }}>
              {healthScore >= 85
                ? `${name} feels the difference. Keep going.`
                : healthScore >= 70
                ? `${name} feels seen. Stay consistent.`
                : healthScore >= 50
                ? "Getting there — small actions add up."
                : "Quiet week. Today is a good day to pick it up again."}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "28px 20px" }}>
            <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="lock" size={44} color={T.accent} /></div>
            <div style={{ fontSize: 15, color: T.text, marginBottom: 8 }}>
              Your attention score is waiting.
            </div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 20, lineHeight: 1.6 }}>
              Upgrade to Premium to track your score, see your progress, and understand where to improve.
            </div>
            <button
              onClick={onUpgrade}
              style={{ ...css.btn, width: "auto", padding: "10px 28px", fontSize: 13 }}
            >
              Upgrade to see your score →
            </button>
          </div>
        )}
      </div>

      {isPremium && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "0 4px", margin: "4px 0 14px", fontSize: 13, lineHeight: 1.5, color: T.muted }}>
          <Icon name="info" size={16} style={{ marginTop: 2 }} />
          <span>This score counts what you do here. The real progress happens with her, not on this screen.</span>
        </div>
      )}

      <div style={{ ...css.card, marginBottom: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, display: "flex", alignItems: "center", gap: 6 }}><Icon name="flame" size={16} color={T.blue} />Current streak</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>Longest streak: {longestStreak} {longestStreak === 1 ? "day" : "days"}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 28, fontWeight: "bold", color: streak >= 7 ? T.green : T.accent }}>{streak}</div>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: 1 }}>{streak === 1 ? "day" : "days"}</div>
          </div>
        </div>
      </div>

      {isPremium && [
        { label: "Reminders completed", pct: scorePercentages.reminders, color: T.green },
        { label: "Gestures done this week", pct: gestureDone || showRatingThanks ? 100 : scorePercentages.gestures, color: T.accent },
        { label: "Weekly check-ins", pct: scorePercentages.checkins, color: T.premium },
      ].map((item, i) => (
        <div key={i} style={{ ...css.card, marginBottom: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontSize: 13 }}>{item.label}</div>
            <div style={{ fontSize: 13, color: item.color, fontWeight: "bold" }}>{item.pct}%</div>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: T.border, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${item.pct}%`, background: item.color, borderRadius: 3 }} />
          </div>
        </div>
      ))}

      {/* ── ASSESSMENT PROFIEL (free + premium) ── */}
      {assessment && (
        <div ref={profileRef} style={{ marginTop: 24, scrollMarginTop: 16 }}>
          <div style={css.sectionTitle}>Your Attentiveness Profile</div>
          <div style={css.card}>
            {[...CATEGORIES]
              .sort((a, b) => (assessment[a.key] || 0) - (assessment[b.key] || 0))
              .map((cat) => {
                const value = assessment[cat.key] || 0;
                const kind = standingOf(assessment, cat.key)?.kind || "steady";
                const color = STANDING_COLOR[kind];
                return (
                  <div key={cat.key} style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <div style={{ fontSize: 13, color: T.text }}>
                        <Icon name={cat.icon} size={16} color={T.blue} style={{ marginRight: 6, marginTop: -2 }} />{cat.label}
                      </div>
                      <div style={{ fontSize: 13, color: STANDING_TEXT[kind], fontWeight: "bold" }}>
                        {kind === "growth" && <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", marginRight: 8 }}>Growth area</span>}
                        {value}/5
                      </div>
                    </div>
                    <div style={{ height: 6, background: T.border, borderRadius: 3 }}>
                      <div style={{
                        height: 6,
                        width: `${(value / 5) * 100}%`,
                        background: color,
                        borderRadius: 3,
                        transition: "width 0.4s",
                      }} />
                    </div>
                  </div>
                );
              })}
            <div style={{ fontSize: 11, color: T.muted, marginTop: 12 }}>
              Based on your assessment of {new Date(assessment.created_at).toLocaleDateString("en-GB", {
                day: "numeric", month: "long", year: "numeric"
              })}
            </div>
          </div>
        </div>
      )}

      {!assessment && (
        <div ref={profileRef} style={{ marginTop: 24, scrollMarginTop: 16 }}>
          <div style={css.sectionTitle}>Your Attentiveness Profile</div>
          <div style={{ ...css.card, textAlign: "center" }}>
            <div style={{ marginBottom: 8, display: "flex", justifyContent: "center" }}><Icon name="mirror" size={28} color={T.accent} /></div>
            <div style={{ fontSize: 14, color: T.muted, lineHeight: 1.6 }}>
              Take the self assessment to see your personal attentiveness profile.
            </div>
          </div>
        </div>
      )}

      {/* ── PARTNER REACTIES (premium only) ── */}
      {/* Haar reacties: zijn eigen spiegel, neutraal weergegeven en buiten de score. */}
      {isPremium && (
        <div style={{ marginTop: 24 }}>
          <div style={css.sectionTitle}>Her Reactions — Last 30 Days</div>
          <div style={css.card}>
            {partnerReactions ? REACTIONS.filter(({ value }) => value !== 0 || partnerReactions[0] > 0).map(({ value, label }, i, list) => (
              <div key={value} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: i < list.length - 1 ? 10 : 0 }}>
                <div style={{ fontSize: 14, color: T.text }}>{label}</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{partnerReactions[value]}x</div>
              </div>
            )) : (
              <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.6, textAlign: "center" }}>
                After a tip, a to-do or a date, the app asks how she reacted. Your answers show up here.
              </div>
            )}
            <div style={{ fontSize: 11, color: T.faint, marginTop: 12 }}>Only you see this. It doesn't change your score.</div>
          </div>
        </div>
      )}

      <TheCode showTheCode={showTheCode} setShowTheCode={setShowTheCode} />
    </div>
  );
}
