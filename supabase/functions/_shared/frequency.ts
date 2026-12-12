// Hoe vaak een gebruiker een extra idee krijgt (naast het weekthema). Besluit founder 2026-12-05,
// zie docs/personalisatie-tips.md §8. user_preferences.tip_frequency; leeg = nog niet gekozen =
// every day (zo verandert er voor bestaande gebruikers niets ongevraagd).
// Gebruikt door get-tips (app) en send-reminders (tipmail), zodat beide dezelfde dagen kiezen.

export type Frequency = "daily" | "three_weekly" | "weekly" | "biweekly";

// Weekdag van een datum "JJJJ-MM-DD": 0 = zondag … 6 = zaterdag.
function weekday(date: string): number {
  return new Date(date + "T00:00:00Z").getUTCDay();
}

// ISO-weeknummer (voor om de week).
function isoWeek(date: string): number {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

// Is dit (lokale) datum een dag met een extra idee?
// three_weekly: ma/wo/vr · weekly: donderdag · biweekly: donderdag in even weken.
export function isIdeaDay(frequency: string | null | undefined, date: string): boolean {
  const day = weekday(date);
  switch (frequency) {
    case "three_weekly": return day === 1 || day === 3 || day === 5;
    case "weekly": return day === 4;
    case "biweekly": return day === 4 && isoWeek(date) % 2 === 0;
    default: return true; // daily of nog niet gekozen
  }
}

// Eerstvolgende dag ná `date` met een extra idee ("JJJJ-MM-DD").
export function nextIdeaDate(frequency: string | null | undefined, date: string): string {
  const d = new Date(date + "T00:00:00Z");
  for (let i = 1; i <= 21; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const next = d.toISOString().slice(0, 10);
    if (isIdeaDay(frequency, next)) return next;
  }
  return date;
}
