// send-stats — aangeroepen door pg_cron-job 7 ("send-stats-twice-daily", 09:00 en 21:00 UTC).
// Mailt het aantal gebruikers naar hello@goddessalert.com.
// Alleen pg_cron mag deze functie aanroepen: zie ../_shared/cron-auth.ts.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { rejectUnlessCron } from "../_shared/cron-auth.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  const denied = await rejectUnlessCron(req);
  if (denied) return denied;

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    const { data: allUsers, error } = await supabase.auth.admin.listUsers();
    if (error) throw new Error("listUsers failed: " + error.message);

    const totalUsers = allUsers?.users?.length ?? 0;

    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);
    const newUsers = allUsers?.users?.filter(
      (u) => new Date(u.created_at) >= oneDayAgo
    ).length ?? 0;

    const now = new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" });

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: ["hello@goddessalert.com"],
        subject: `📊 GoddessAlert stats — ${now}`,
        html: `<div style="font-family:Georgia,serif;background:#0d0d0d;color:#f0ece0;max-width:480px;margin:0 auto;padding:32px;border-radius:16px;">
          <div style="font-size:24px;color:#e8c97e;margin-bottom:24px;">GoddessAlert Stats</div>
          <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:16px;">
            <div style="font-size:14px;color:#888070;margin-bottom:8px;">Totaal gebruikers</div>
            <div style="font-size:36px;color:#e8c97e;font-weight:bold;">${totalUsers}</div>
          </div>
          <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;">
            <div style="font-size:14px;color:#888070;margin-bottom:8px;">Nieuw afgelopen 24 uur</div>
            <div style="font-size:36px;color:#e8c97e;font-weight:bold;">${newUsers}</div>
          </div>
          <div style="margin-top:24px;font-size:11px;color:#555;">${now}</div>
        </div>`,
      }),
    });

    const resendBody = await resendResponse.json();
    console.log("Resend response:", JSON.stringify(resendBody));

    return new Response(JSON.stringify({ totalUsers, newUsers }), { status: 200 });

  } catch (err) {
    console.error("Error in send-stats:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});