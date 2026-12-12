// "Set a reminder" (eerder "Plan it"): een tip, weekthema of idee als To-do inplannen, met dag en tijd.
// De To-do onthoudt waar hij vandaan komt (reminders.tip_id / weekly_progress_id): afvinken telt
// dan als gedaan voor de tip of als stap in de challenge. Telt niet mee voor de gratis limiet.
import { useState } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import { localDate } from "../reactions";
import Icon from "./Icon";

// Standaarddagen voor n momenten, binnen deze week (t/m zondag; daarna telt een taak niet meer mee
// voor het weekthema). Liefst vanaf morgen; is dat te weinig, dan ook vandaag. Zijn er minder dagen
// over dan momenten, dan minder regels (meer kan altijd met "+ Add a moment").
export function spreadDates(n) {
  const rest = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    rest.push(d.toLocaleDateString("en-CA"));
    if (d.getDay() === 0) break;
  }
  const days = rest.length - 1 >= n ? rest.slice(1) : rest;
  const count = Math.min(n, days.length);
  return Array.from({ length: count }, (_, k) => days[Math.round((k * (days.length - 1)) / Math.max(1, count - 1))]);
}

const labelStyle = { fontSize: 12, color: T.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, display: "block" };

export default function PlanItSheet({ title, heading = "Set a reminder", slots = 1, maxSlots = 1, tipId = null, weeklyProgressId = null, onClose, onSaved }) {
  const [text, setText] = useState(title);
  // Eén regel per moment (bij een challenge zoveel als de opdracht vraagt).
  const [moments, setMoments] = useState(() => spreadDates(Math.max(1, slots)).map((date) => ({ date, time: "19:00" })));
  const setMoment = (i, patch) => setMoments((m) => m.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!text.trim() || moments.some((m) => !m.date || !m.time) || saving) return;
    setSaving(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { error: err } = await supabase.from("reminders").insert(moments.map(({ date, time }) => ({
      user_id: user.id, title: text.trim(), date, time, repeat: "never", done: false,
      tip_id: tipId, weekly_progress_id: weeklyProgressId,
    })));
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
        {moments.map((m, i) => (
          <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}>{i === 0 && <label style={labelStyle}>Day</label>}<input style={css.input} type="date" value={m.date} min={localDate(0)} onChange={(e) => setMoment(i, { date: e.target.value })} aria-label={`Day ${i + 1}`} /></div>
            <div style={{ flex: 1 }}>{i === 0 && <label style={labelStyle}>Time</label>}<input style={css.input} type="time" value={m.time} onChange={(e) => setMoment(i, { time: e.target.value })} aria-label={`Time ${i + 1}`} /></div>
            {moments.length > 1 && (
              <button onClick={() => setMoments((list) => list.filter((_, k) => k !== i))} aria-label="Remove this moment" style={{ background: "transparent", border: "none", color: T.faint, cursor: "pointer", padding: "0 0 22px", flexShrink: 0 }}><Icon name="close" size={18} /></button>
            )}
          </div>
        ))}
        {moments.length < maxSlots && (
          <button onClick={() => setMoments((list) => [...list, { date: list[list.length - 1]?.date || localDate(-1), time: "19:00" }])}
            style={{ background: "transparent", border: "none", color: T.accent, fontSize: 14, cursor: "pointer", fontFamily: T.font, padding: "0 0 14px" }}>+ Add a moment</button>
        )}
        {error && <div style={{ fontSize: 12, color: T.red, marginBottom: 10 }}>{error}</div>}
        <button style={{ ...css.btn, opacity: saving ? 0.6 : 1 }} onClick={save} disabled={saving}>{moments.length > 1 ? `Add ${moments.length} reminders` : "Add to To-do"}</button>
        <button style={{ ...css.btnGhost, marginTop: 10 }} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
