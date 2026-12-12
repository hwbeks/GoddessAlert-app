// "Set a reminder" (eerder "Plan it"): een tip, weekthema of idee als To-do inplannen, met dag en tijd.
// De To-do onthoudt waar hij vandaan komt (reminders.tip_id / weekly_progress_id): afvinken telt
// dan als gedaan voor de tip of als stap in de challenge. Telt niet mee voor de gratis limiet.
import { useState } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import { localDate } from "../reactions";

const labelStyle = { fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" };

export default function PlanItSheet({ title, heading = "Set a reminder", tipId = null, weeklyProgressId = null, onClose, onSaved }) {
  const [text, setText] = useState(title);
  const [date, setDate] = useState(localDate(-1));
  const [time, setTime] = useState("19:00");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!text.trim() || !date || !time || saving) return;
    setSaving(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { error: err } = await supabase.from("reminders").insert({
      user_id: user.id, title: text.trim(), date, time, repeat: "never", done: false,
      tip_id: tipId, weekly_progress_id: weeklyProgressId,
    });
    if (err) { console.error("Plan it error:", err); setError("Couldn't save this. Please try again."); setSaving(false); return; }
    // Een ingeplande tip komt niet opnieuw als idee van de dag (zonder beoordeling: die volgt bij afvinken).
    if (tipId) await supabase.from("seen_tips").upsert({ user_id: user.id, tip_id: tipId, seen_at: new Date().toISOString() }, { onConflict: "user_id,tip_id" });
    setSaving(false);
    onSaved?.();
  }

  return (
    <div style={{ ...css.modal, alignItems: "flex-end", overflowY: "auto" }} onClick={onClose}>
      <div style={{ ...css.modalBox, borderRadius: "20px 20px 0 0" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: "bold", color: T.text, marginBottom: 6 }}>{heading}</div>
        <div style={{ fontSize: 13, color: T.muted, marginBottom: 16 }}>Pick a moment. We'll remind you, and it shows up in your To-do.</div>
        <label style={labelStyle}>What</label>
        <textarea style={{ ...css.input, minHeight: 72, resize: "vertical", fontFamily: T.font }} value={text} onChange={(e) => setText(e.target.value)} />
        <div style={{ fontSize: 12, color: T.muted, margin: "-6px 0 12px" }}>Shorten it or put it in your own words.</div>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Day</label><input style={css.input} type="date" value={date} min={localDate(0)} onChange={(e) => setDate(e.target.value)} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Time</label><input style={css.input} type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        {error && <div style={{ fontSize: 12, color: T.red, marginBottom: 10 }}>{error}</div>}
        <button style={{ ...css.btn, opacity: saving ? 0.6 : 1 }} onClick={save} disabled={saving}>Add to To-do</button>
        <button style={{ ...css.btnGhost, marginTop: 10 }} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
