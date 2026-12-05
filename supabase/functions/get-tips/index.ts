// get-tips — tips voor de ingelogde gebruiker (aangeroepen vanuit App.jsx).
// 2026-12-05: gebruiker komt uit het inlogtoken in plaats van uit de body (eerder kon
// iedereen met de anon key de gegevens van een ander opvragen en diens seen_tips
// wissen); submitted_by gaat niet meer mee naar de client. Logica verder ongewijzigd.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getSessionUser } from "../_shared/user-auth.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Alle tipkolommen behalve submitted_by (gebruikers-id van de inzender; niet naar de client).
const TIP_COLUMNS =
  "id, content, category, source, status, thumbs_up, thumbs_down, score, language, created_at, category_tag, difficulty, context_tag, tip_type";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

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
    .select("daily_tip_id, daily_tip_date")
    .eq("user_id", userId)
    .maybeSingle();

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
        .neq("id", dailyTip.id)
        .limit(20);

      return new Response(
        JSON.stringify({
          tips: [dailyTip, ...(otherTips || [])],
          seenToday: false,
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
  ].sort((a, b) => a.score - b.score);

  // ── 3. SEEN TIPS + DOWN RATINGS ─────────────────────────────
  const { data: seenData } = await supabase
    .from("seen_tips")
    .select("tip_id, rating")
    .eq("user_id", userId);

  const seenIds = new Set((seenData || []).map((s) => s.tip_id));
  const downIds = new Set((seenData || []).filter((s) => s.rating === "down").map((s) => s.tip_id));

  // ── 4. ALLE ACTIEVE TIPS OPHALEN ────────────────────────────
  const { data: allTips } = await supabase
    .from("tips")
    .select(TIP_COLUMNS)
    .eq("status", "active");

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

  // Reset: alle tips gezien → verwijder geziene tips maar behoud down ratings
  if (unseenTips.length === 0) {
    await supabase.from("seen_tips")
      .delete()
      .eq("user_id", userId)
      .not("rating", "eq", "down");
    unseenTips = allTips.filter((t) => !downIds.has(t.id));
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
        .eq("status", "active");

      sortedTips = (fallbackTips || [])
        .filter((t) => !downIds.has(t.id))
        .sort(() => Math.random() - 0.5);
    }
  } else {
    sortedTips = unseenTips.sort(() => Math.random() - 0.5);
  }

  // ── 7. VANDAAG AL GEZIEN? ────────────────────────────────────
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const { data: seenToday } = await supabase
    .from("seen_tips")
    .select("id")
    .eq("user_id", userId)
    .gte("seen_at", todayStart.toISOString());

  // ── 8. RESPONSE ──────────────────────────────────────────────
  return new Response(
    JSON.stringify({
      tips: sortedTips,
      seenToday: (seenToday?.length || 0) > 0,
      maxDifficulty,
      weakestCategory: categoryScores[0]?.category || null,
    }),
    { status: 200, headers: corsHeaders }
  );
});