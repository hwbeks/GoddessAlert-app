// Weekthema's (migratie 20261213090000_weekthemas, inhoud in docs/weekthema/).
// De week en het thema komen uit de database (my_week kiest en onthoudt het thema van deze week);
// de app werkt alleen de voortgang bij: aantal, afgerond, antwoord halverwege, lichtere versie.
import { supabase } from "./supabase";

// Frequentie van extra ideeën (docs/personalisatie-tips.md §8). Zelfde dagen als
// supabase/functions/_shared/frequency.ts.
export const FREQUENCIES = [
  { value: "daily", label: "Every day", hint: "Fine if that feels right. Many men find a daily idea a lot after a few weeks. Less often isn't a step back, and you can switch any time." },
  { value: "three_weekly", label: "Three times a week", hint: "A good balance for most men: regular, without pressure.", recommended: true },
  { value: "weekly", label: "Once a week", hint: "Calm and easy to keep up." },
  { value: "biweekly", label: "Every two weeks", hint: "Always better than nothing. It may not bring the change you're hoping for." },
];

export async function loadWeek() {
  const { data: week, error } = await supabase.rpc("my_week");
  if (error || !week?.id) return null;
  const { data: theme } = await supabase.from("weekly_themes").select("*").eq("id", week.theme_id).maybeSingle();
  return theme ? { ...week, theme } : null;
}

// Doel van deze week: bij de lichtere versie 1 (bij 3) of 2 (bij 4).
export function targetOf(week) {
  const t = week?.theme?.target;
  if (!t) return null;
  return week.lighter ? (t >= 4 ? 2 : 1) : t;
}

export function isComplete(week) {
  if (!week) return false;
  if (week.completed_at) return true;
  const t = targetOf(week);
  return t != null && week.count >= t;
}

// Werkt de voortgang bij en geeft de nieuwe week terug (of de oude bij een fout).
export async function updateWeek(week, changes) {
  const next = { ...week, ...changes };
  const row = { ...changes, updated_at: new Date().toISOString() };
  // Challenge: afgerond zodra het doel (eventueel lichter) gehaald is. Reflectief: completed_at zelf.
  if (week.theme.kind === "challenge") {
    row.completed_at = next.count >= targetOf(next) ? (week.completed_at || new Date().toISOString()) : null;
  }
  const { error } = await supabase.from("weekly_progress").update(row).eq("id", week.id);
  if (error) { console.error("weekly_progress update error:", error); return week; }
  return { ...week, ...row };
}

// Eén stap erbij of eraf voor een challenge (nooit onder 0 of boven 7).
export function stepCount(week, delta) {
  return updateWeek(week, { count: Math.max(0, Math.min(7, (week.count || 0) + delta)) });
}

// Lokale dag van de week (0 = zondag) en dagen tot en met zondag.
export function daysLeft() {
  const d = new Date().getDay();
  return d === 0 ? 1 : 8 - d;
}
