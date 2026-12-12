// Blok "This week" op Home. Eerst kiezen (I'm in / Lighter version / Not this week, besluit
// founder 2026-12-12: een aangenomen opdracht voer je eerder uit), dan voortgang, halverwege-vraag,
// ideeën en "Set a reminder".
// Alles privé (weekly_progress, RLS eigen rijen). Toon: docs/toon.md.
import { useState } from "react";
import { T } from "../theme";
import Icon from "./Icon";
import { categoryByKey } from "../categories";
import { daysLeft, isComplete, stepCount, targetOf, updateWeek } from "../weekly";

const MIDWEEK = [
  { value: "going_well", label: "Going well" },
  { value: "hard", label: "Hard" },
  { value: "not_started", label: "Not started yet" },
];

const smallBtn = { fontSize: 13, fontWeight: 500, fontFamily: T.font, background: T.card, color: T.text, border: `1px solid ${T.border}`, cursor: "pointer", padding: "8px 12px", borderRadius: 18 };

// Hooguit zoveel open herinneringen als er nog nodig zijn (besluit founder 2026-12-12): helpt in
// plaats van zeurt, en voorkomt onbeperkte herinneringen buiten de gratis limiet om.
function openSlots(week, plannedCount) {
  if (isComplete(week)) return 0;
  const needed = week.theme.kind === "challenge" ? targetOf(week) - (week.count || 0) : 1;
  return Math.max(0, needed - plannedCount);
}

export default function WeeklyTheme({ week, setWeek, plannedCount, onPlan, onOpenTodo }) {
  const [showIdeas, setShowIdeas] = useState(false);
  if (!week) return null;

  const { theme } = week;
  const cat = categoryByKey(theme.category_tag);
  const target = targetOf(week);
  const done = isComplete(week);
  const today = new Date().getDay();
  const free = openSlots(week, plannedCount);
  const accepted = !!week.accepted_at || week.count > 0 || done;
  // Halverwege-vraag alleen op woensdag en donderdag, en alleen als de opdracht vóór vandaag is
  // aangenomen (besluit founder 2026-12-12: niet standaard in beeld, alleen als het echt halverwege is).
  const acceptedBeforeToday = week.accepted_at && new Date(week.accepted_at).toLocaleDateString("en-CA") < new Date().toLocaleDateString("en-CA");
  const askMidweek = acceptedBeforeToday && !done && !week.midweek && (today === 3 || today === 4);

  async function change(fn) { setWeek(await fn()); }

  // Aannemen en meteen de momenten inplannen.
  async function accept(lighter) {
    const next = await updateWeek(week, { accepted_at: new Date().toISOString(), skipped_at: null, lighter });
    setWeek(next);
    // Zoveel momenten als de opdracht vraagt, min wat al ingepland is (reflectief: één).
    const slots = openSlots(next, plannedCount);
    if (slots > 0) onPlan(theme.task, { weeklyProgressId: week.id, heading: "When will you do it?", slots, maxSlots: slots });
  }

  const header = (
    <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.7, textTransform: "uppercase", color: T.accent, display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
      {cat && <Icon name={cat.icon} size={15} />}This week · {cat?.label || theme.category_tag}
    </div>
  );
  const card = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 18px", marginBottom: 10 };
  const primary = { width: "100%", height: 46, background: T.accent, color: T.onAccent, border: "none", borderRadius: 12, fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: T.font };

  // Niet deze week: rustig ingeklapt, altijd terug te halen.
  if (week.skipped_at && !accepted) {
    return (
      <div style={{ ...card, padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ fontSize: 14, color: T.muted }}>This week: {theme.title}. Skipped, and that's fine.</div>
        <button onClick={() => change(() => updateWeek(week, { skipped_at: null }))} style={{ ...smallBtn, flexShrink: 0 }}>Show</button>
      </div>
    );
  }

  // Nog niet gekozen.
  if (!accepted) {
    return (
      <div style={card}>
        {header}
        <div style={{ fontSize: 17, fontWeight: 600, color: T.text, marginBottom: 6 }}>{theme.title}</div>
        <div style={{ fontSize: 15, color: T.text, lineHeight: 1.5 }}>{theme.task}</div>
        <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5, marginTop: 8 }}>{theme.why}</div>
        <button style={{ ...primary, marginTop: 16 }} onClick={() => accept(false)}>I'm in</button>
        <button onClick={() => accept(true)} style={{ ...smallBtn, width: "100%", marginTop: 10, padding: "10px 12px", textAlign: "left", borderRadius: 12 }}>
          <div style={{ fontWeight: 600 }}>Lighter version</div>
          <div style={{ fontSize: 13, color: T.muted, marginTop: 2 }}>{theme.lighter}</div>
        </button>
        <button onClick={() => change(() => updateWeek(week, { skipped_at: new Date().toISOString() }))}
          style={{ marginTop: 12, width: "100%", background: "transparent", border: "none", color: T.muted, fontSize: 13, cursor: "pointer", fontFamily: T.font }}>Not this week</button>
      </div>
    );
  }

  return (
    <div style={card}>
      {header}
      <div style={{ fontSize: 17, fontWeight: 600, color: T.text, marginBottom: 6 }}>{theme.title}</div>
      <div style={{ fontSize: 15, color: T.text, lineHeight: 1.5, textDecoration: done ? "line-through" : "none", opacity: done ? 0.6 : 1 }}>{theme.task}</div>
      {week.lighter && !done && (
        <div style={{ fontSize: 13, color: T.muted, marginTop: 6 }}>Lighter version: {theme.lighter}</div>
      )}

      {/* Voortgang: challenge = rondjes om zelf af te vinken; reflectief = één keer afvinken. */}
      {theme.kind === "challenge" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14 }}>
          {Array.from({ length: target }).map((_, i) => {
            const on = i < week.count;
            return (
              <button key={i} aria-label={on ? "Undo one" : "Mark one done"}
                onClick={() => change(() => stepCount(week, on ? -1 : 1))}
                style={{ width: 30, height: 30, borderRadius: "50%", border: `2px solid ${on ? T.green : T.accent}`, background: on ? T.green + "22" : "transparent", color: T.green, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                {on && <Icon name="check" size={16} strokeWidth={2.5} />}
              </button>
            );
          })}
          <span style={{ fontSize: 13, color: T.muted, marginLeft: 4 }}>{Math.min(week.count, target)}/{target}</span>
        </div>
      ) : null}
      {theme.kind === "challenge" && !done && (
        <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>Tap a circle each time you've done it. Ticking a reminder in To-do counts too.</div>
      )}
      {theme.kind !== "challenge" && (
        <button onClick={() => change(() => updateWeek(week, { completed_at: done ? null : new Date().toISOString() }))}
          style={{ ...smallBtn, marginTop: 14, display: "inline-flex", alignItems: "center", gap: 6, borderColor: done ? T.green : T.border, color: done ? T.green : T.text }}>
          <Icon name="check" size={16} />{done ? "Done this week" : "Mark as done"}
        </button>
      )}

      {done && <div style={{ fontSize: 13, color: T.green, marginTop: 10 }}>Done for this week. The tick is for you. The moment was for her.</div>}

      {!done && (
        <button onClick={() => (free > 0 ? onPlan(theme.task, { weeklyProgressId: week.id, maxSlots: free }) : onOpenTodo?.())}
          style={{ marginTop: 14, width: "100%", height: 44, background: plannedCount > 0 ? T.accentSoft : T.accent, color: plannedCount > 0 ? T.accent : T.onAccent, border: "none", borderRadius: 12, fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: T.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Icon name="bell" size={18} />{plannedCount === 0 ? "Set a reminder" : `${plannedCount} ${plannedCount === 1 ? "reminder" : "reminders"} set` + (free > 0 ? " · Add another" : " · View in To-do")}
        </button>
      )}

      {askMidweek && (
        <div style={{ marginTop: 14, padding: "12px 14px", background: T.accentSoft, borderRadius: 12 }}>
          <div style={{ fontSize: 13, color: T.text, marginBottom: 10 }}>Halfway through the week. How's it going?</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {MIDWEEK.map((o) => <button key={o.value} style={smallBtn} onClick={() => change(() => updateWeek(week, { midweek: o.value }))}>{o.label}</button>)}
          </div>
        </div>
      )}
      {!done && week.midweek === "hard" && !week.lighter && (
        <div style={{ marginTop: 14, padding: "12px 14px", background: T.accentSoft, borderRadius: 12 }}>
          <div style={{ fontSize: 13, color: T.text, marginBottom: 10 }}>That's fine. A lighter version still counts: {theme.lighter}</div>
          <button style={smallBtn} onClick={() => change(() => updateWeek(week, { lighter: true }))}>Switch to the lighter version</button>
        </div>
      )}
      {!done && week.midweek === "not_started" && (
        <div style={{ marginTop: 14, fontSize: 13, color: T.muted }}>
          {daysLeft() > 1 ? `Still ${daysLeft()} days. One small try is enough.` : "Today still counts. One small try is enough."}
        </div>
      )}

      <button onClick={() => setShowIdeas((v) => !v)}
        style={{ marginTop: 14, background: "transparent", border: "none", padding: 0, color: T.accent, fontSize: 14, fontWeight: 500, cursor: "pointer", fontFamily: T.font, display: "flex", alignItems: "center", gap: 4 }}>
        {showIdeas ? "Hide ideas" : "Ideas for this week"}<Icon name="chevron" size={16} style={{ transform: showIdeas ? "rotate(90deg)" : "none" }} />
      </button>
      {showIdeas && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5, marginBottom: 10 }}>Why: {theme.why}</div>
          {theme.ideas.map((idea) => (
            <div key={idea} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 0", borderTop: `1px solid ${T.border}` }}>
              <div style={{ flex: 1, fontSize: 14, color: T.text, lineHeight: 1.45 }}>{idea}</div>
              {free > 0 && (
                <button onClick={() => onPlan(idea, { weeklyProgressId: week.id, maxSlots: 1 })} style={{ ...smallBtn, padding: "6px 10px", fontSize: 12, flexShrink: 0 }}>Set a reminder</button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
