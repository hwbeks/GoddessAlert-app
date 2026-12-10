// Hulpfuncties voor send-reminders: lokale tijd per tijdzone, de minuutfilter en
// gegevens in bulk ophalen (één query per tabel in plaats van één per gebruiker).

// deno-lint-ignore no-explicit-any
type Db = any;

export const DEFAULT_TZ = "Europe/Amsterdam";
const CHUNK = 200; // ids per .in()-query; houdt de URL kort genoeg

export type Local = { date: string; time: string; dayIndex: number };

// Lokale datum ("2026-12-10"), tijd ("09:00") en weekdag (0 = zondag), per tijdzone één keer berekend.
export function localClock(now: Date) {
  const cache = new Map<string, Local>();
  return (timezone?: string | null): Local => {
    const tz = timezone || DEFAULT_TZ;
    let hit = cache.get(tz);
    if (!hit) {
      const date = now.toLocaleDateString("en-CA", { timeZone: tz });
      const time = now.toLocaleTimeString("nl-NL", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).slice(0, 5);
      hit = { date, time, dayIndex: new Date(date).getDay() };
      cache.set(tz, hit);
    }
    return hit;
  };
}

// Alle lokale tijden die nú ergens op aarde kunnen gelden. Elke tijdzone wijkt een veelvoud
// van 15 minuten af van UTC, dus de lokale minuut is de UTC-minuut plus 0, 15, 30 of 45.
// 24 × 4 = 96 kandidaten: de database geeft dan alleen rijen die deze minuut aan de beurt
// kunnen zijn (ongeveer 1 op de 15). De exacte controle per tijdzone volgt daarna in de code.
export function candidateTimes(now: Date, withSeconds = false): string[] {
  const m = now.getUTCMinutes();
  const minutes = [0, 15, 30, 45].map((k) => (m + k) % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  const out: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (const mm of minutes) out.push(`${pad(h)}:${pad(mm)}${withSeconds ? ":00" : ""}`);
  }
  return out;
}

// UTC-datum plus of min een aantal dagen, als "YYYY-MM-DD". Lokale datums liggen altijd
// binnen één dag van de UTC-datum.
export function utcDate(now: Date, offsetDays = 0): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

// select … where <column> in (ids), in stukken van CHUNK. `extra` voegt filters toe.
export async function selectIn(
  db: Db,
  table: string,
  columns: string,
  column: string,
  ids: string[],
  extra: (q: Db) => Db = (q) => q,
  // deno-lint-ignore no-explicit-any
): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const rows: any[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await extra(db.from(table).select(columns).in(column, ids.slice(i, i + CHUNK)));
    if (error) console.error(`send-reminders: ${table} ophalen mislukt`, error.message);
    rows.push(...(data ?? []));
  }
  return rows;
}

// Tijdzone per gebruiker (alleen voor de opgegeven gebruikers).
export async function timezonesFor(db: Db, userIds: string[]): Promise<Map<string, string>> {
  const rows = await selectIn(db, "user_preferences", "user_id, timezone", "user_id", userIds);
  return new Map(rows.map((r) => [r.user_id, r.timezone || DEFAULT_TZ]));
}

// E-mailadressen: in één keer uit public.users, met auth als terugval (zoals voorheen).
export async function emailLookup(db: Db, userIds: string[]) {
  const rows = await selectIn(db, "users", "id, email", "id", userIds);
  const map = new Map<string, string>(rows.filter((r) => r.email).map((r) => [r.id, r.email]));
  return async (userId: string): Promise<string | null> => {
    const known = map.get(userId);
    if (known) return known;
    const { data } = await db.auth.admin.getUserById(userId);
    return data?.user?.email ?? null;
  };
}

// Meest recente assessment per gebruiker.
export async function latestAssessments(db: Db, userIds: string[]) {
  const rows = await selectIn(
    db, "assessments",
    "user_id, created_at, attentiveness, gestures, presence, awareness, priority, appreciation",
    "user_id", userIds,
    (q) => q.order("created_at", { ascending: false }),
  );
  // deno-lint-ignore no-explicit-any
  const map = new Map<string, any>();
  for (const r of rows) if (!map.has(r.user_id)) map.set(r.user_id, r);
  return map;
}

export async function streaksFor(db: Db, userIds: string[]): Promise<Map<string, number>> {
  const rows = await selectIn(db, "streaks", "user_id, current_streak", "user_id", userIds);
  return new Map(rows.map((r) => [r.user_id, r.current_streak || 0]));
}

// Gebruikers per id groeperen.
export function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = map.get(k);
    if (list) list.push(r); else map.set(k, [r]);
  }
  return map;
}
