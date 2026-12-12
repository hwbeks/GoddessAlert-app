// "Her reactions": zijn eigen inschatting van hoe zij reageerde op een tip, een To-do of een gebeurtenis.
// Tabel partner_reactions (migratie 20261212120000_haar_reacties). Privé: alleen eigen rijen, nooit
// deelbaar, en telt niet mee in de Attention score (die meet alleen wat hij zelf doet).
import { supabase } from "./supabase";

export const REACTIONS = [
  { value: 3, label: "She loved it" },
  { value: 2, label: "She noticed" },
  { value: 1, label: "Missed the mark" },
  { value: 0, label: "Not sure" },
];

// Lokale datum als "YYYY-MM-DD", optioneel een aantal dagen terug.
export function localDate(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString("en-CA");
}

// Bewaart de reactie (een tweede antwoord voor dezelfde bron en dag vervangt het eerste).
export async function saveReaction({ source, sourceId, occurredOn, reaction }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { error } = await supabase.from("partner_reactions").upsert(
    { user_id: user.id, source, source_id: sourceId, occurred_on: occurredOn, reaction },
    { onConflict: "user_id,source,source_id,occurred_on" },
  );
  if (error) console.error("Reaction save error:", error);
  return !error;
}

// Korte reactie van de app op zijn antwoord. Bij "Missed the mark" een herstel-tip.
export async function nudgeFor(reaction) {
  if (reaction === 1) {
    const { data } = await supabase
      .from("tips")
      .select("content")
      .eq("category_tag", "repair")
      .eq("status", "active");
    if (data?.length) return data[Math.floor(Math.random() * data.length)].content;
    return "It didn't land this time. That happens. Notice what she needed instead.";
  }
  if (reaction === 2) return "She notices more than you think.";
  if (reaction === 3) return "This is exactly why you do this.";
  return null;
}
