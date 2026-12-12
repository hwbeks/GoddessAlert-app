// Kort moment na het afronden van de tip van vandaag: welk aandachtsgebied deze tip
// versterkt en hoe dat gebied in het eigen profiel staat, met een link naar het profiel
// op Progress. Geen punten of beloftes: het profiel is een momentopname van het assessment
// en verandert niet door een tip (alleen door het assessment opnieuw te doen).
import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { T } from "../theme";
import { categoryByKey, standingOf } from "../categories";
import Icon from "./Icon";

export default function GrowthNote({ categoryTag, onOpenProfile }) {
  const category = categoryByKey(categoryTag);
  const [assessment, setAssessment] = useState(undefined); // undefined = laden, null = geen assessment

  useEffect(() => {
    if (!category) return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("assessments")
        .select("attentiveness, gestures, presence, awareness, priority, appreciation")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) setAssessment(data || null);
    })();
    return () => { cancelled = true; };
  }, [category]);

  if (!category || assessment === undefined) return null;

  const standing = standingOf(assessment, category.key);
  let detail;
  let linkText = "See your attentiveness profile";
  if (!standing) {
    detail = "Take the self assessment to see where you can grow.";
    linkText = "Take the self assessment";
  } else if (standing.kind === "growth") {
    detail = `${category.label} is one of your growth areas (${standing.value}/5).`;
  } else if (standing.kind === "strength") {
    detail = `${category.label} is one of your strengths (${standing.value}/5). Keep it up.`;
  } else {
    detail = `${category.label} is at ${standing.value}/5 in your profile.`;
  }

  return (
    <div style={{ background: T.bg, borderRadius: 12, padding: "12px 14px", marginTop: 14 }}>
      <div style={{ fontSize: 14, color: T.text, display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
        <Icon name="check" size={16} color={T.green} strokeWidth={2.5} />
        Done. The tick is for you. The gesture is for her.
      </div>
      <div style={{ fontSize: 13, color: T.muted, marginTop: 4, lineHeight: 1.5 }}>This one builds your {category.label}.</div>
      <div style={{ fontSize: 13, color: standing?.kind === "growth" ? T.signalText : T.muted, marginTop: 2, lineHeight: 1.5 }}>{detail}</div>
      <button
        onClick={onOpenProfile}
        style={{ marginTop: 8, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: T.font, fontSize: 13, fontWeight: 600, color: T.blue, display: "flex", alignItems: "center", gap: 4 }}
      >
        {linkText} <Icon name="chevron" size={14} />
      </button>
    </div>
  );
}
