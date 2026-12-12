// Rustige vraag op Home over gisteren: "Did she notice?" (tip) of "How did [name] go?" (gebeurtenis).
// Haar reactie komt zelden meteen; een dag later vragen is eerlijker en zet hem even aan het denken.
// Hooguit één vraag per dag, nooit als pop-up. Een gebeurtenis gaat voor een tip.
import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import { REACTIONS, localDate, nudgeFor, saveReaction } from "../reactions";

export default function ReactionPrompt({ events }) {
  const [prompt, setPrompt] = useState(null);
  const [reply, setReply] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const yesterday = localDate(1);

      const { data: answered } = await supabase
        .from("partner_reactions")
        .select("source, source_id, created_at")
        .eq("user_id", user.id)
        .eq("occurred_on", yesterday);
      const done = new Set((answered || []).map((r) => `${r.source}:${r.source_id}`));
      // Vandaag al een vraag over gisteren beantwoord? Dan niets meer vragen.
      const today = localDate(0);
      if ((answered || []).some((r) => r.source !== "reminder" && new Date(r.created_at).toLocaleDateString("en-CA") === today)) return;

      const event = (events || []).find((e) => e.date?.slice(5) === yesterday.slice(5) && !done.has(`event:${e.id}`));
      if (event) {
        if (!cancelled) setPrompt({ source: "event", sourceId: event.id, occurredOn: yesterday, question: `How did ${event.name} go?` });
        return;
      }

      // De tip die hij gisteren afrondde (tip_ratings.created_at = moment van afronden).
      const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 1);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      const { data: rated } = await supabase
        .from("tip_ratings")
        .select("tip_id")
        .eq("user_id", user.id)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
        .order("created_at", { ascending: false })
        .limit(1);
      const tipId = rated?.[0]?.tip_id;
      if (!tipId || done.has(`tip:${tipId}`)) return;
      // Ingepland via "Plan it" en in To-do afgevinkt: daar is de reactie al gevraagd.
      const { data: viaTodo } = await supabase.from("reminders").select("id").eq("user_id", user.id).eq("tip_id", tipId).eq("done", true).limit(1);
      if (viaTodo?.length) return;
      const { data: tip } = await supabase.from("tips").select("content").eq("id", tipId).maybeSingle();
      if (!cancelled && tip) setPrompt({ source: "tip", sourceId: tipId, occurredOn: yesterday, question: "Did she notice?", detail: tip.content });
    }
    load();
    return () => { cancelled = true; };
  }, [events]);

  async function answer(value) {
    if (saving) return;
    setSaving(true);
    const ok = await saveReaction({ ...prompt, reaction: value });
    setSaving(false);
    if (!ok) { setReply("Couldn't save that. Please try again later."); return; }
    setReply((await nudgeFor(value)) || "Noted. Thanks for being honest with yourself.");
    setTimeout(() => setPrompt(null), 6000);
  }

  if (!prompt) return null;

  return (
    <div style={{ ...css.card, marginTop: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.7, textTransform: "uppercase", color: T.muted, marginBottom: 6 }}>Yesterday</div>
      {prompt.detail && <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5, marginBottom: 8 }}>{prompt.detail}</div>}
      <div style={{ fontSize: 16, fontWeight: 600, color: T.text, marginBottom: 12 }}>{prompt.question}</div>
      {reply ? (
        <div style={{ fontSize: 14, color: T.text, lineHeight: 1.6, background: T.bg, borderRadius: 10, padding: "10px 12px" }}>{reply}</div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {REACTIONS.map(({ value, label }) => (
            <button key={value} disabled={saving} onClick={() => answer(value)} style={{ fontSize: 13, fontWeight: 500, fontFamily: T.font, background: T.card, color: T.text, border: `1px solid ${T.border}`, cursor: "pointer", padding: "8px 12px", borderRadius: 18 }}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div style={{ fontSize: 11, color: T.faint, marginTop: 10 }}>Only you see this. It doesn't change your score.</div>
    </div>
  );
}
