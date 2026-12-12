// Keuze hoe vaak een extra idee (onboarding, eenmalige intro voor bestaande gebruikers, Settings).
// Teksten: docs/personalisatie-tips.md §8. Elke keuze is oké; de app zegt alleen eerlijk wat je kunt verwachten.
import { T } from "../theme";
import { FREQUENCIES } from "../weekly";

export default function FrequencyChoice({ value, onChange }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
      {FREQUENCIES.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={on}
            style={{ textAlign: "left", background: on ? T.accentSoft : T.card, border: `1px solid ${on ? T.accent : T.border}`, borderRadius: 12, padding: "14px 16px", cursor: "pointer", fontFamily: T.font, color: T.text }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              {o.label}{o.recommended && <span style={{ fontSize: 12, fontWeight: 500, color: T.accent, marginLeft: 8 }}>Recommended</span>}
            </div>
            {on && <div style={{ fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 1.5 }}>{o.hint}</div>}
          </button>
        );
      })}
    </div>
  );
}
