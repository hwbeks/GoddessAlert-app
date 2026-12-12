// get-tips — tips voor de ingelogde gebruiker (aangeroepen vanuit App.jsx).
// 2026-12-05: gebruiker komt uit het inlogtoken in plaats van uit de body (eerder kon
// iedereen met de anon key de gegevens van een ander opvragen en diens seen_tips
// wissen); submitted_by gaat niet meer mee naar de client. Logica verder ongewijzigd.
// 2026-12-06: "vandaag al gedaan" (seenToday) klopte niet. Bij een tip van de dag stond het
// vast op false, en elders telde alleen seen_tips.seen_at, dat de app niet bijwerkt als de
// tip al eens eerder was gezien (geen UPDATE-policy). Nu: een beoordeling van vandaag in
// tip_ratings, in de tijdzone van de gebruiker. Duimpjes omlaag ook uit tip_ratings.
// 2026-12-08: alleen nog tip_ratings (de tipmail zet ook een seen_tips-regel). Wie alles
// heeft gezien, krijgt de langst geleden geziene tips; er wordt niets meer gewist.
// 2026-12-13: weekthema's. Tips uit het gebied van deze week komen eerst; de app krijgt ook
// ideaToday/nextIdeaDate mee (frequentie van extra ideeën, zie _shared/frequency.ts).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient } from "../_shared/admin-client.ts";
import { getSessionUser } from "../_shared/user-auth.ts";
import { isIdeaDay, nextIdeaDate } from "../_shared/frequency.ts";


// Alle tipkolommen behalve submitted_by (gebruikers-id van de inzender; niet naar de client).
const TIP_COLUMNS =
  "id, content, category, source, status, thumbs_up, thumbs_down, score, language, created_at, category_tag, difficulty, context_tag, tip_type";

// Datum (JJJJ-MM-DD) van een tijdstip in de tijdzone van de gebruiker.
function localDate(when: Date | string, timeZone: string): string {
  try {
    return new Date(when).toLocaleDateString("en-CA", { timeZone });
  } catch {
    return new Date(when).toLocaleDateString("en-CA", { timeZone: "Europe/Amsterdam" });
  }
}

// Heeft de gebruiker vandaag (eigen tijdzone) een tip afgerond? Alleen eigen acties tellen:
// een beoordeling in tip_ratings. seen_tips telt bewust niet mee, want de tipmail zet daar
// bij het versturen al een regel; dan zou de tip in de app nooit te zien zijn.
// Ruim venster ophalen, dan per dag vergelijken.
async function doneToday(supabase: any, userId: string, timeZone: string): Promise<boolean> {
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const today = localDate(new Date(), timeZone);
  const { data: ratings } = await supabase
    .from("tip_ratings").select("created_at").eq("user_id", userId).gte("created_at", since);
  return (ratings || []).some((r: any) => localDate(r.created_at, timeZone) === today);
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = adminClient();

  // Gebruiker alleen uit het inlogtoken; een userId in de body wordt genegeerd.
  const user = await getSessionUser(req, supabase);
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }
  const userId = user.id;

  // ── 0. CHECK DAGELIJKSE TIP ─────────────────────────────────
  const today = new Date().toISOString().split("T")[0];

  const { data: userPref } = await supabase
    .from("user_preferences")
    .select("daily_tip_id, daily_tip_date, timezone, tip_frequency")
    .eq("user_id", userId)
    .maybeSingle();

  const timeZone = userPref?.timezone || "Europe/Amsterdam";
  const seenToday = await doneToday(supabase, userId, timeZone);

  // Frequentie van extra ideeën en het gebied van deze week (maakt de week aan als die er nog niet is).
  const localToday = localDate(new Date(), timeZone);
  const schedule = {
    ideaToday: isIdeaDay(userPref?.tip_frequency, localToday),
    nextIdeaDate: nextIdeaDate(userPref?.tip_frequency, localToday),
  };
  let weekArea: string | null = null;
  const { data: week } = await supabase.rpc("ensure_week", { p_user: userId, p_today: localToday });
  if (week?.theme_id) {
    const { data: theme } = await supabase.from("weekly_themes").select("category_tag").eq("id", week.theme_id).maybeSingle();
    weekArea = theme?.category_tag ?? null;
  }

  if (userPref?.daily_tip_id && userPref?.daily_tip_date === today) {
    const { data: dailyTip } = await supabase
      .from("tips")
      .select(TIP_COLUMNS)
      .eq("id", userPref.daily_tip_id)
      .maybeSingle();

    if (dailyTip) {
      const { data: otherTips } = await supabase
        .from("tips")
        .select(TIP_COLUMNS)
        .eq("status", "active")
        .eq("tip_type", "daily")
        .neq("id", dailyTip.id)
        .limit(20);

      return new Response(
        JSON.stringify({
          tips: [dailyTip, ...(otherTips || [])],
          seenToday,
          ...schedule,
          dailyTipFromEmail: true,
          maxDifficulty: 1,
          weakestCategory: null,
        }),
        { status: 200, headers: corsHeaders }
      );
    }
  }

  // ── 1. STREAK → DIFFICULTY NIVEAU ───────────────────────────
  const { data: streakData } = await supabase
    .from("streaks")
    .select("current_streak")
    .eq("user_id", userId)
    .maybeSingle();

  const currentStreak = streakData?.current_streak || 0;
  const maxDifficulty = currentStreak >= 30 ? 3 : currentStreak >= 14 ? 2 : 1;

  // ── 2. ASSESSMENT → CATEGORIE VOLGORDE ──────────────────────
  const { data: assessment } = await supabase
    .from("assessments")
    .select("attentiveness, gestures, presence, awareness, priority, appreciation")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const categoryScores = [
    { category: "attentiveness", score: assessment?.attentiveness || 3 },
    { category: "gestures",      score: assessment?.gestures || 3 },
    { category: "presence",      score: assessment?.presence || 3 },
    { category: "awareness",     score: assessment?.awareness || 3 },
    { category: "priority",      score: assessment?.priority || 3 },
    { category: "appreciation",  score: assessment?.appreciation || 3 },
  ].sort((a, b) => a.score - b.score)
   // Het gebied van deze week eerst: extra ideeën ondersteunen het weekthema.
   .sort((a, b) => Number(b.category === weekArea) - Number(a.category === weekArea));

  // ── 3. SEEN TIPS + DOWN RATINGS ─────────────────────────────
  const { data: seenData } = await supabase
    .from("seen_tips")
    .select("tip_id, rating, seen_at")
    .eq("user_id", userId);

  const seenIds = new Set((seenData || []).map((s) => s.tip_id));
  const { data: downRatings } = await supabase
    .from("tip_ratings")
    .select("tip_id")
    .eq("user_id", userId)
    .eq("rating", "down");
  const downIds = new Set([
    ...(seenData || []).filter((s) => s.rating === "down").map((s) => s.tip_id),
    ...(downRatings || []).map((r) => r.tip_id),
  ]);

  // ── 4. ALLE ACTIEVE TIPS OPHALEN ────────────────────────────
  const { data: allTips } = await supabase
    .from("tips")
    .select(TIP_COLUMNS)
    .eq("status", "active")
    .eq("tip_type", "daily"); // herstel-tips (tip_type 'repair') nooit als tip van de dag

  if (!allTips || allTips.length === 0) {
    return new Response(JSON.stringify({ tips: [] }), { status: 200, headers: corsHeaders });
  }

  // ── 5. ONGEZIENE TIPS FILTEREN ──────────────────────────────
  let unseenTips = allTips.filter((t) =>
    !seenIds.has(t.id) &&
    !downIds.has(t.id) &&
    (t.difficulty || 1) <= maxDifficulty
  );

  // Fallback: te weinig tips na difficulty + down filter → negeer difficulty
  if (unseenTips.length < 3) {
    unseenTips = allTips.filter((t) =>
      !seenIds.has(t.id) &&
      !downIds.has(t.id)
    );
  }

  // Alles al gezien: opnieuw rouleren met de tien die het langst geleden zijn gezien (nooit een
  // duim omlaag). Bewust niets wissen: seen_tips is ook de geschiedenis van de gebruiker.
  if (unseenTips.length === 0) {
    const lastSeen = new Map<string, number>(
      (seenData || []).map((s: any) => [s.tip_id, s.seen_at ? Date.parse(s.seen_at) : 0] as [string, number]),
    );
    unseenTips = allTips
      .filter((t) => !downIds.has(t.id))
      .sort((a, b) => (lastSeen.get(a.id) ?? 0) - (lastSeen.get(b.id) ?? 0))
      .slice(0, 10);
  }

  // ── 6. SORTEREN OP CATEGORIE ZWAKTE ─────────────────────────
  let sortedTips: any[] = [];

  if (assessment) {
    const tipsByCategory: Record<string, any[]> = {};
    for (const cat of categoryScores) {
      tipsByCategory[cat.category] = unseenTips
        .filter((t) => t.category_tag === cat.category)
        .sort(() => Math.random() - 0.5);
    }

    const uncategorized = unseenTips
      .filter((t) => !t.category_tag)
      .sort(() => Math.random() - 0.5);

    sortedTips = [
      ...categoryScores.flatMap((cat) => tipsByCategory[cat.category] || []),
      ...uncategorized,
    ];

    if (sortedTips.length < 3) {
      const { data: fallbackTips } = await supabase
        .from("tips")
        .select(TIP_COLUMNS)
        .eq("status", "active")
        .eq("tip_type", "daily");

      sortedTips = (fallbackTips || [])
        .filter((t) => !downIds.has(t.id))
        .sort(() => Math.random() - 0.5);
    }
  } else {
    sortedTips = unseenTips
      .sort(() => Math.random() - 0.5)
      .sort((a, b) => Number(b.category_tag === weekArea) - Number(a.category_tag === weekArea));
  }

  // ── 7. VANDAAG AL GEDAAN? ────────────────────────────────────
  // Bepaald bovenaan (seenToday), in de tijdzone van de gebruiker.

  // ── 8. RESPONSE ──────────────────────────────────────────────
  return new Response(
    JSON.stringify({
      tips: sortedTips,
      seenToday,
      ...schedule,
      maxDifficulty,
      weakestCategory: categoryScores[0]?.category || null,
    }),
    { status: 200, headers: corsHeaders }
  );
});