// Eenmalige intro voor bestaande gebruikers (besluit founder 2026-12-12): wat er nieuw is, dan
// dezelfde frequentiekeuze als in de onboarding, met "Every day" voorgeselecteerd. Verschijnt
// zolang user_preferences.tip_frequency leeg is; elke knop slaat een keuze op.
import { useState } from "react";
import { T, css } from "../theme";
import Icon from "./Icon";
import FrequencyChoice from "./FrequencyChoice";

export default function WhatsNew({ onDone }) {
  const [step, setStep] = useState(0);
  const [frequency, setFrequency] = useState("daily");

  return (
    <div style={{ ...css.modal, alignItems: "center" }}>
      <div style={{ ...css.modalBox, borderRadius: 20, margin: "0 16px", maxHeight: "90vh", overflowY: "auto" }}>
        {step === 0 ? (<>
          <div style={{ marginBottom: 12, color: T.accent }}><Icon name="target" size={32} /></div>
          <div style={{ fontSize: 20, fontWeight: 700, color: T.text, marginBottom: 10 }}>Something new: a focus for the week</div>
          <div style={{ fontSize: 14, color: T.text, lineHeight: 1.6, marginBottom: 10 }}>Each week you get one thing to work on, with a few ideas to help. Small, doable, and yours to plan.</div>
          <div style={{ fontSize: 14, color: T.text, lineHeight: 1.6, marginBottom: 20 }}>You decide whether you're in. With "Set a reminder" an idea goes into your To-do, with a day and time. That's where it turns into something real.</div>
          <button style={css.btn} onClick={() => setStep(1)}>Next</button>
        </>) : (<>
          <div style={{ fontSize: 20, fontWeight: 700, color: T.text, marginBottom: 6 }}>How often an extra idea?</div>
          <div style={{ fontSize: 13, color: T.muted, marginBottom: 16, lineHeight: 1.5 }}>Next to the weekly focus. You now get one every day, and you can keep it that way.</div>
          <FrequencyChoice value={frequency} onChange={setFrequency} />
          <button style={css.btn} onClick={() => onDone(frequency)}>{frequency === "daily" ? "Keep every day" : "Save"}</button>
          <div style={{ fontSize: 12, color: T.muted, textAlign: "center", marginTop: 10 }}>You can change this in Settings.</div>
        </>)}
      </div>
    </div>
  );
}
