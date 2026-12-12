import { useState, useRef, useEffect } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import UpsellPrompt from "./UpsellPrompt";
import Icon from "./Icon";
import { REACTIONS } from "../reactions";


export default function RemindersTab({
  reminders,
  setReminders,
  toggleReminder,
  saveReaction,
  skipReaction,
  pendingReactionId,
  nudgeMessage,
  isPremium,
  onUpgrade,
}) {
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [showUpsell, setShowUpsell] = useState(false);
  const [newReminder, setNewReminder] = useState({ title: "", date: "", time: "", repeat: "never" });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const reactionRef = useRef(null);

  useEffect(() => {
    if (pendingReactionId && reactionRef.current) {
      setTimeout(() => {
        reactionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  }, [pendingReactionId]);

  async function deleteReminder(id) {
    setDeleteError("");
    // RLS staat alleen het verwijderen van eigen taken toe; er hangt verder niets aan een taak vast.
    const { error } = await supabase.from("reminders").delete().eq("id", id);
    if (error) {
      console.error("Reminder delete error:", error);
      setDeleteError("Couldn't delete this reminder. Please try again.");
      return;
    }
    setReminders((list) => list.filter((r) => r.id !== id));
    setConfirmDeleteId(null);
  }

  function deleteControl(r) {
    if (confirmDeleteId !== r.id) {
      return (
        <button
          onClick={() => { setDeleteError(""); setConfirmDeleteId(r.id); }}
          aria-label="Delete reminder"
          style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4, marginTop: -2, color: T.faint, flexShrink: 0 }}
        >
          <Icon name="trash" size={18} />
        </button>
      );
    }
    return null;
  }

  function deleteConfirm(r) {
    if (confirmDeleteId !== r.id) return null;
    return (
      <div style={{ marginTop: 12, padding: "12px 14px", background: T.accentSoft, borderRadius: 12 }}>
        <div style={{ fontSize: 13, color: T.text, marginBottom: 10 }}>Delete this reminder?</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => deleteReminder(r.id)} style={{ fontSize: 13, fontWeight: 600, fontFamily: T.font, background: T.red, color: "#FFFFFF", border: "none", cursor: "pointer", padding: "8px 14px", borderRadius: 18 }}>Delete</button>
          <button onClick={() => { setConfirmDeleteId(null); setDeleteError(""); }} style={{ fontSize: 13, fontWeight: 500, fontFamily: T.font, background: T.card, color: T.text, border: `1px solid ${T.border}`, cursor: "pointer", padding: "8px 14px", borderRadius: 18 }}>Cancel</button>
        </div>
        {deleteError && <div style={{ fontSize: 12, color: T.red, marginTop: 8 }}>{deleteError}</div>}
      </div>
    );
  }

  async function addReminder() {
    if (!newReminder.title || !newReminder.date || !newReminder.time) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from("reminders").insert({
        user_id: user.id,
        title: newReminder.title,
        date: newReminder.date,
        time: newReminder.time,
        repeat: newReminder.repeat,
        done: false
      });
      if (error) {
        console.error("Reminder insert error:", error);
        return;
      }
      const { data: fresh } = await supabase
        .from("reminders")
        .select("*")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      if (fresh) setReminders(fresh);
      setNewReminder({ title: "", date: "", time: "", repeat: "never" });
      setShowAddReminder(false);
    } catch (err) {
      console.error("addReminder error:", err);
    }
  }

  const openReminders = reminders
    .filter((r) => !r.done)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const completedReminders = reminders
    .filter((r) => r.done)
    .sort((a, b) => {
      const dateA = a.completed_at ? new Date(a.completed_at) : new Date(0);
      const dateB = b.completed_at ? new Date(b.completed_at) : new Date(0);
      return dateB - dateA;
    });

  function handleAddClick() {
    // Ingeplande tips en weekthema's tellen niet mee voor de gratis limiet (besluit founder 2026-12-12).
    if (!isPremium && openReminders.filter((r) => !r.tip_id && !r.weekly_progress_id).length >= 1) {
      setShowUpsell(true);
    } else {
      setShowUpsell(false);
      setShowAddReminder(true);
    }
  }

  return (
    <div style={{ padding: "8px 24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <div style={{ ...css.sectionTitle, marginBottom: 2 }}>My Reminders</div>
          <div style={{ fontSize: 13, color: T.muted, padding: "0 4px" }}>Things for her, or for the two of you.</div>
        </div>
        <button
          onClick={handleAddClick}
          style={{ background: T.accent, color: T.onAccent, border: "none", borderRadius: 20, padding: "5px 14px", fontWeight: "bold", fontSize: 12, cursor: "pointer", fontFamily: T.font }}
        >
          + Add
        </button>
      </div>

      {showUpsell && (
        <UpsellPrompt
          message="You've used your free reminder. Upgrade to Premium to set unlimited reminders and never miss a moment."
          onUpgrade={onUpgrade}
        />
      )}

      {openReminders.length === 0 && !showUpsell && (
        <div style={{ ...css.card, textAlign: "center", padding: "28px 18px" }}>
          <div style={{ marginBottom: 8, display: "flex", justifyContent: "center" }}><Icon name="check" size={28} color={T.green} /></div>
          <div style={{ fontSize: 14, color: T.muted }}>Nothing planned yet. What's one thing you could do for her this week?</div>
        </div>
      )}

      {openReminders.map((r) => (
        <div key={r.id} style={css.cardAccent}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <button
              onClick={() => toggleReminder(r.id)}
              style={{ width: 24, height: 24, borderRadius: "50%", flexShrink: 0, border: `2px solid ${T.accent}`, background: "transparent", cursor: "pointer", marginTop: 2 }}
              aria-label="Mark as done"
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: "bold", color: T.text }}>{r.title}</div>
              <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: T.muted, display: "flex", alignItems: "center", gap: 4 }}><Icon name="calendar" size={14} />{new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                <span style={{ fontSize: 12, color: T.muted, display: "flex", alignItems: "center", gap: 4 }}><Icon name="clock" size={14} />{r.time}</span>
                {r.repeat !== "never" && <span style={{ fontSize: 11, color: T.accent, background: T.accentSoft, padding: "2px 8px", borderRadius: 10, display: "flex", alignItems: "center", gap: 4 }}><Icon name="refresh" size={12} />{r.repeat}</span>}
                {(r.weekly_progress_id || r.tip_id) && <span style={{ fontSize: 11, color: T.accent, background: T.accentSoft, padding: "2px 8px", borderRadius: 10, display: "flex", alignItems: "center", gap: 4 }}><Icon name={r.weekly_progress_id ? "target" : "bulb"} size={12} />{r.weekly_progress_id ? "This week's focus" : "Idea"}</span>}
              </div>
              {deleteConfirm(r)}
              {pendingReactionId === r.id && (
                <div ref={reactionRef} style={{ marginTop: 12, padding: "12px 14px", background: T.accentSoft, borderRadius: 12 }}>
                  <div style={{ fontSize: 13, color: T.muted, marginBottom: 10 }}>How did she react?</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {REACTIONS.map(({ label, value }) => (
                      <button key={value} onClick={() => saveReaction(r.id, value)} style={{ fontSize: 13, fontWeight: 500, fontFamily: T.font, background: T.card, color: T.text, border: `1px solid ${T.border}`, cursor: "pointer", padding: "8px 12px", borderRadius: 18 }}>
                        {label}
                      </button>
                    ))}
                    <button onClick={skipReaction} style={{ fontSize: 13, fontFamily: T.font, background: "transparent", color: T.muted, border: "none", cursor: "pointer", padding: "8px 6px" }}>Not about her</button>
                  </div>
                </div>
              )}
            </div>
            {deleteControl(r)}
          </div>
        </div>
      ))}

      {completedReminders.length > 0 && (<>
        <div style={{ ...css.sectionTitle, marginTop: 20 }}>Completed</div>
        {completedReminders.map((r) => (
          <div key={r.id} style={{ ...css.card, opacity: pendingReactionId === r.id ? 1 : 0.5 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <button
                onClick={() => toggleReminder(r.id)}
                style={{ width: 24, height: 24, borderRadius: "50%", flexShrink: 0, border: `2px solid ${T.green}`, background: T.green + "33", cursor: "pointer", color: T.green, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 2, padding: 0 }}
                aria-label="Mark as not done"
              ><Icon name="check" size={14} strokeWidth={2.5} /></button>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, color: T.muted, textDecoration: "line-through" }}>{r.title}</div>
                {deleteConfirm(r)}
                {pendingReactionId === r.id && (
                  <div ref={reactionRef} style={{ marginTop: 12, padding: "12px 14px", background: T.accentSoft, borderRadius: 12 }}>
                    <div style={{ fontSize: 13, color: T.muted, marginBottom: 10 }}>How did she react?</div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {REACTIONS.map(({ label, value }) => (
                        <button key={value} onClick={(e) => { e.stopPropagation(); saveReaction(r.id, value); }} style={{ fontSize: 13, fontWeight: 500, fontFamily: T.font, background: T.card, color: T.text, border: `1px solid ${T.border}`, cursor: "pointer", padding: "8px 12px", borderRadius: 18 }}>
                          {label}
                        </button>
                      ))}
                      <button onClick={(e) => { e.stopPropagation(); skipReaction(); }} style={{ fontSize: 13, fontFamily: T.font, background: "transparent", color: T.muted, border: "none", cursor: "pointer", padding: "8px 6px" }}>Not about her</button>
                    </div>
                  </div>
                )}
              </div>
              {deleteControl(r)}
            </div>
          </div>
        ))}
      </>)}

      {showAddReminder && (
        <div
          style={{ ...css.modal, alignItems: "flex-end", overflowY: "auto" }}
          onClick={() => setShowAddReminder(false)}
        >
          <div
            style={{ ...css.modalBox, maxHeight: "90vh", overflowY: "auto", width: "100%", maxWidth: 420, boxSizing: "border-box" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 20, fontWeight: "bold", color: T.accent, marginBottom: 6 }}>New Reminder</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 18 }}>Something you want to do for her, or for the two of you.</div>
            <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>What do you want to do?</label>
            <input
              style={css.input}
              placeholder="e.g. Book that restaurant she mentioned"
              value={newReminder.title}
              onChange={(e) => setNewReminder((r) => ({ ...r, title: e.target.value }))}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Date</label>
                <input style={{ ...css.input, marginBottom: 12 }} type="date" value={newReminder.date} onChange={(e) => setNewReminder((r) => ({ ...r, date: e.target.value }))} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" }}>Time</label>
                <input style={{ ...css.input, marginBottom: 12 }} type="time" value={newReminder.time} onChange={(e) => setNewReminder((r) => ({ ...r, time: e.target.value }))} />
              </div>
            </div>
            <label style={{ fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8, display: "block" }}>Repeat</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              {["never", "daily", "weekly", "monthly"].map((opt) => (
                <button
                  key={opt}
                  onClick={() => setNewReminder((r) => ({ ...r, repeat: opt }))}
                  style={{ flex: 1, background: newReminder.repeat === opt ? T.accent : T.accentSoft, color: newReminder.repeat === opt ? T.onAccent : T.text, border: `1px solid ${newReminder.repeat === opt ? T.accent : T.border}`, borderRadius: 10, padding: "9px 4px", fontSize: 11, fontWeight: "bold", cursor: "pointer", fontFamily: T.font, textTransform: "capitalize" }}
                >
                  {opt}
                </button>
              ))}
            </div>
            <button
              style={{ ...css.btn, opacity: newReminder.title && newReminder.date && newReminder.time ? 1 : 0.4 }}
              onClick={addReminder}
            >
              Save Reminder
            </button>
            <button style={{ ...css.btnGhost, marginTop: 10 }} onClick={() => setShowAddReminder(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
