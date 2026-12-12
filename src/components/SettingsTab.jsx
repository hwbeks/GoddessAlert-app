import { useState, useEffect } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import TheCode from "./TheCode";
import SelfAssessmentScreen from "./SelfAssessmentScreen";
import Icon from "./Icon";
import FrequencyChoice from "./FrequencyChoice";

const REMEASURE_DAYS = 60;

export default function SettingsTab({
  notifyEmail, setNotifyEmail,
  notifyPush, setNotifyPush,
  notifyDay, setNotifyDay,
  notifyTime, setNotifyTime,
  notifyTipEmail, setNotifyTipEmail,
  tipFrequency, setTipFrequency,
  showTheCode, setShowTheCode,
  isPremium,
  onUpgrade,
  currentUser,
}) {
  const [prefSaved, setPrefSaved] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [partnerName, setPartnerName] = useState("");
  const [partnerBirthday, setPartnerBirthday] = useState("");
  const [partnerAnniversary, setPartnerAnniversary] = useState("");
  const [partnerSaved, setPartnerSaved] = useState(false);
  const [lastAssessment, setLastAssessment] = useState(null);
  const [showRemeasure, setShowRemeasure] = useState(false);
  const [remeasureResult, setRemeasureResult] = useState(null);

  useEffect(() => {
    async function loadPartnerData() {
      try {
        await new Promise(resolve => setTimeout(resolve, 300));
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data: partner } = await supabase.from("partners").select("name, birthday").eq("user_id", user.id).maybeSingle();
        if (partner) { setPartnerName(partner.name || ""); setPartnerBirthday(partner.birthday || ""); }
        const { data: anniversary } = await supabase.from("events").select("date").eq("user_id", user.id).eq("category", "anniversary").maybeSingle();
        if (anniversary) setPartnerAnniversary(anniversary.date || "");
      } catch (err) { console.error("loadPartnerData error:", err); }
    }
    loadPartnerData();
  }, []);

  useEffect(() => {
    async function loadAssessmentData() {
      try {
        let user = currentUser;
        if (!user) { const { data: { user: freshUser } } = await supabase.auth.getUser(); user = freshUser; }
        if (!user) return;
        const { data: pref } = await supabase.from("user_preferences").select("assessment_completed_at").eq("user_id", user.id).maybeSingle();
        if (!pref?.assessment_completed_at) return;
        const completedAt = new Date(pref.assessment_completed_at);
        const daysSince = Math.floor((new Date() - completedAt) / (1000 * 60 * 60 * 24));
        if (daysSince >= REMEASURE_DAYS) {
          const { data: assessments } = await supabase.from("assessments").select("*").eq("user_id", user.id).order("created_at", { ascending: true }).limit(1);
          if (assessments?.[0]) setLastAssessment(assessments[0]);
        }
      } catch (err) { console.error("loadAssessmentData error:", err); }
    }
    loadAssessmentData();
  }, [currentUser]);

  async function savePreferences() {
    let user = currentUser;
    if (!user) { const { data: { user: freshUser } } = await supabase.auth.getUser(); user = freshUser; }
    if (!user) return;
    const { data: existing } = await supabase.from("user_preferences").select("user_id").eq("user_id", user.id).maybeSingle();
    if (existing) {
      await supabase.from("user_preferences").update({ notify_email: notifyEmail, notify_push: notifyPush, notify_day: notifyDay, notify_time: notifyTime, notify_tip_email: notifyTipEmail, updated_at: new Date().toISOString() }).eq("user_id", user.id);
    } else {
      await supabase.from("user_preferences").insert({ user_id: user.id, notify_email: notifyEmail, notify_push: notifyPush, notify_day: notifyDay, notify_time: notifyTime, notify_tip_email: notifyTipEmail });
    }
    setPrefSaved(true);
    setTimeout(() => setPrefSaved(false), 2000);
  }

  async function savePartnerData() {
    try {
      const user = currentUser;
      if (!user) return;
      const { data: existingPartner } = await supabase.from("partners").select("user_id").eq("user_id", user.id).maybeSingle();
      if (existingPartner) {
        await supabase.from("partners").update({ name: partnerName, birthday: partnerBirthday || null }).eq("user_id", user.id);
      } else {
        await supabase.from("partners").insert({ user_id: user.id, name: partnerName, birthday: partnerBirthday || null });
      }
      const { data: existingAnniversary } = await supabase.from("events").select("id").eq("user_id", user.id).eq("category", "anniversary").maybeSingle();
      if (existingAnniversary) {
        await supabase.from("events").update({ date: partnerAnniversary, name: "Anniversary" }).eq("id", existingAnniversary.id);
      } else if (partnerAnniversary) {
        await supabase.from("events").insert({ user_id: user.id, name: "Anniversary", date: partnerAnniversary, days_before: 7, emoji: "💍", category: "anniversary", repeat_yearly: true });
      }
      const { data: existingBirthday } = await supabase.from("events").select("id").eq("user_id", user.id).eq("category", "birthday").maybeSingle();
      if (existingBirthday) {
        await supabase.from("events").update({ date: partnerBirthday || null, name: `${partnerName}'s Birthday` }).eq("id", existingBirthday.id);
      }
      setPartnerSaved(true);
      setTimeout(() => setPartnerSaved(false), 2000);
    } catch (err) { console.error("savePartnerData error:", err); }
  }

  function handleRemeasureComplete() {
    setRemeasureResult(true);
    setLastAssessment(null);
    setShowRemeasure(false);
  }

  async function resetAssessment() {
    let user = currentUser;
    if (!user) {
      const { data: { user: freshUser } } = await supabase.auth.getUser();
      user = freshUser;
    }
    if (!user) return;
    await supabase.from("user_preferences").upsert({
      user_id: user.id,
      assessment_completed_at: null,
      onboarding_skipped_assessment: false,
    }, { onConflict: "user_id" });
    window.location.reload();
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

  const daysSince = lastAssessment ? Math.floor((new Date() - new Date(lastAssessment.created_at)) / (1000 * 60 * 60 * 24)) : 60;
  const tipsReceived = Math.min(daysSince, 60);

  if (showRemeasure) {
    return <SelfAssessmentScreen onDone={handleRemeasureComplete} />;
  }

  return (
    <div style={{ padding: "8px 24px" }}>

      {/* --- Notifications --- */}
      <div style={css.sectionTitle}>How to notify me</div>
      <div style={css.card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 14, color: T.text, display: "flex", alignItems: "center", gap: 8 }}><Icon name="mail" size={18} color={T.blue} />Email reminders</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>Reliable — works on all devices</div>
          </div>
          <div onClick={() => setNotifyEmail((v) => !v)} style={{ width: 44, height: 24, borderRadius: 12, background: notifyEmail ? T.accent : T.border, position: "relative", cursor: "pointer", flexShrink: 0 }}>
            <div style={{ width: 18, height: 18, borderRadius: "50%", background: T.card, position: "absolute", top: 3, left: notifyEmail ? 23 : 3, transition: "left 0.2s" }} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 14, color: T.text, display: "flex", alignItems: "center", gap: 8 }}><Icon name="bulb" size={18} color={T.blue} />Ideas by email</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>On your idea days, plus the weekly focus on Monday</div>
          </div>
          <div onClick={() => setNotifyTipEmail((v) => !v)} style={{ width: 44, height: 24, borderRadius: 12, background: notifyTipEmail ? T.accent : T.border, position: "relative", cursor: "pointer", flexShrink: 0 }}>
            <div style={{ width: 18, height: 18, borderRadius: "50%", background: T.card, position: "absolute", top: 3, left: notifyTipEmail ? 23 : 3, transition: "left 0.2s" }} />
          </div>
        </div>
      </div>

      {notifyEmail && (
        <div style={{ ...css.card, background: T.accentSoft, border: `1px solid ${T.accent}33`, marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: T.accent, lineHeight: 1.6 }}>
            Reminders will be sent to the email you signed in with. Make sure to check your spam folder the first time.
          </div>
        </div>
      )}

      {/* --- Frequentie van extra ideeën (direct opgeslagen) --- */}
      <div style={{ ...css.sectionTitle, marginTop: 16 }}>Extra ideas</div>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: T.muted, marginBottom: 12 }}>Next to the weekly focus. How often would you like an extra idea?</div>
        <FrequencyChoice value={tipFrequency} onChange={setTipFrequency} />
      </div>

      {/* --- Check-in schedule --- */}
      <div style={{ ...css.sectionTitle, marginTop: 16 }}>Weekly check-in schedule</div>
      <div style={css.card}>
        <div style={{ fontSize: 13, color: T.muted, marginBottom: 12 }}>When should we nudge you to check in?</div>
        <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Day</label>
        <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
          {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => (
            <button key={d} onClick={() => setNotifyDay(d)} style={{ flex: 1, minWidth: 36, background: notifyDay === d ? T.accent : T.accentSoft, color: notifyDay === d ? T.onAccent : T.text, border: `1px solid ${notifyDay === d ? T.accent : T.border}`, borderRadius: 8, padding: "8px 4px", fontSize: 11, fontWeight: "bold", cursor: "pointer", fontFamily: T.font }}>{d}</button>
          ))}
        </div>
        <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Time</label>
        <input type="time" value={notifyTime} onChange={(e) => setNotifyTime(e.target.value)} style={{ ...css.input, marginBottom: 0 }} />
      </div>

      <button style={{ ...css.btn, marginTop: 8, background: prefSaved ? T.green : T.accent }} onClick={savePreferences}>
        {prefSaved ? "Saved" : "Save preferences"}
      </button>

      {/* --- Partner details --- */}
      <div style={{ ...css.sectionTitle, marginTop: 24 }}>Partner details</div>
      <div style={css.card}>
        <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Her name</label>
        <input style={css.input} value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="Her name" />
        <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Her birthday</label>
        <input style={css.input} type="date" value={partnerBirthday} onChange={(e) => setPartnerBirthday(e.target.value)} />
        <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Anniversary</label>
        <input style={{ ...css.input, marginBottom: 0 }} type="date" value={partnerAnniversary} onChange={(e) => setPartnerAnniversary(e.target.value)} />
      </div>

      <button style={{ ...css.btn, marginTop: 8, background: partnerSaved ? T.green : T.accent }} onClick={savePartnerData}>
        {partnerSaved ? "Saved" : "Save partner details"}
      </button>

      {/* --- Remeasurement --- */}
      {lastAssessment && !remeasureResult && (
        <div style={{ marginTop: 24 }}>
          <div style={css.sectionTitle}>See how much you've grown</div>
          <div style={{ ...css.card, textAlign: "center" }}>
            <div style={{ marginBottom: 8, display: "flex", justifyContent: "center" }}><Icon name="chart" size={28} color={T.accent} /></div>
            <div style={{ fontSize: 15, fontWeight: "bold", marginBottom: 6 }}>Ready to measure your growth?</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 16, lineHeight: 1.6 }}>
              You took your first assessment {daysSince} days ago. Since then you've received {tipsReceived} daily tips focused on your most challenging areas.
            </div>
            <button style={css.btn} onClick={() => setShowRemeasure(true)}>Measure my growth →</button>
          </div>
        </div>
      )}

      {remeasureResult && (
        <div style={{ marginTop: 24 }}>
          <div style={css.sectionTitle}>Assessment updated</div>
          <div style={{ ...css.card, textAlign: "center" }}>
            <div style={{ marginBottom: 8, display: "flex", justifyContent: "center" }}><Icon name="check" size={28} color={T.green} /></div>
            <div style={{ fontSize: 15, fontWeight: "bold", marginBottom: 6 }}>Well done</div>
            <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.6, marginBottom: isPremium ? 0 : 16 }}>
              Your assessment has been updated. Keep showing up — your tips will now reflect your current level.
            </div>
            {!isPremium && (
              <button onClick={onUpgrade} style={{ ...css.btn, width: "auto", padding: "10px 28px", fontSize: 13 }}>
                Upgrade to see your growth per category →
              </button>
            )}
          </div>
        </div>
      )}

      {/* --- Redo assessment --- */}
      <div style={{ ...css.sectionTitle, marginTop: 24 }}>Your profile</div>
      <div style={css.card}>
        <div style={{ fontSize: 14, color: T.text, marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}><Icon name="refresh" size={18} color={T.blue} />Redo self assessment</div>
        <div style={{ fontSize: 11, color: T.muted, marginBottom: 14, lineHeight: 1.6 }}>
          Retake the assessment to update your profile and personalise your tips.
        </div>
        <button
          onClick={resetAssessment}
          style={{ ...css.btnGhost, fontSize: 12 }}
        >
          Start assessment →
        </button>
      </div>

      {/* --- Account --- */}
      <div style={{ ...css.sectionTitle, marginTop: 24 }}>Account</div>
      <div style={css.card}>
        <div style={{ fontSize: 11, color: T.muted, marginBottom: 4 }}>Signed in as</div>
        <div style={{ fontSize: 14, color: T.text, marginBottom: 14, wordBreak: "break-all" }}>{currentUser?.email}</div>
        <button
          onClick={() => supabase.auth.signOut()}
          style={{ ...css.btnGhost, fontSize: 13 }}
        >
          Log out
        </button>
      </div>

      {/* --- Legal --- */}
      <div style={{ ...css.sectionTitle, marginTop: 24 }}>Legal</div>
      <div style={css.card}>
        <a
          href="https://goddessalert.com/terms.html"
          target="_blank"
          rel="noreferrer"
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 14, marginBottom: 14, borderBottom: `1px solid ${T.border}`, textDecoration: "none" }}
        >
          <div>
            <div style={{ fontSize: 14, color: T.text, display: "flex", alignItems: "center", gap: 8 }}><Icon name="doc" size={18} color={T.blue} />Terms of Use</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>Your rights and responsibilities</div>
          </div>
          <Icon name="chevron" size={18} color={T.faint} />
        </a>
        <a
          href="https://goddessalert.com/privacy.html"
          target="_blank"
          rel="noreferrer"
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 14, marginBottom: 14, borderBottom: `1px solid ${T.border}`, textDecoration: "none" }}
        >
          <div>
            <div style={{ fontSize: 14, color: T.text, display: "flex", alignItems: "center", gap: 8 }}><Icon name="lock" size={18} color={T.blue} />Privacy Policy</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>How we handle your data</div>
          </div>
          <Icon name="chevron" size={18} color={T.faint} />
        </a>
        <div onClick={() => setShowDeleteModal(true)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
          <div>
            <div style={{ fontSize: 14, color: T.red, display: "flex", alignItems: "center", gap: 8 }}><Icon name="trash" size={18} />Delete my account</div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>Permanently remove all your data</div>
          </div>
          <Icon name="chevron" size={18} color={T.faint} />
        </div>
      </div>

      <div style={{ fontSize: 11, color: T.muted, textAlign: "center", marginTop: 12, marginBottom: 8, lineHeight: 1.6 }}>
        GoddessAlert v1.1 · By using this app you agree to our Terms of Use and Privacy Policy
      </div>

      <TheCode showTheCode={showTheCode} setShowTheCode={setShowTheCode} />

      {/* --- Delete modal --- */}
      {showDeleteModal && (
        <div style={css.modal} onClick={() => !deleteLoading && setShowDeleteModal(false)}>
          <div style={css.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="trash" size={36} color={T.red} /></div>
              <div style={{ fontSize: 20, fontWeight: "bold", color: T.red, marginBottom: 8 }}>Delete my account</div>
              <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.7 }}>
                This will permanently delete all your data — events, reminders, check-ins, and your account. This cannot be undone.
              </div>
            </div>
            {deleteError && (
              <div style={{ fontSize: 13, color: T.red, textAlign: "center", marginBottom: 12, padding: "10px", background: T.red + "15", borderRadius: 8 }}>
                {deleteError}
              </div>
            )}
            <button style={{ ...css.btnDanger, opacity: deleteLoading ? 0.6 : 1, marginBottom: 10 }} onClick={handleDeleteAccount} disabled={deleteLoading}>
              {deleteLoading ? "Deleting..." : "Yes, delete everything"}
            </button>
            <button style={css.btnGhost} onClick={() => !deleteLoading && setShowDeleteModal(false)} disabled={deleteLoading}>
              Cancel
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
