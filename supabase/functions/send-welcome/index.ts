// send-welcome — welkomstmail na de onboarding (aangeroepen vanuit App.jsx).
// 2026-12-05: het adres komt uit de inlogsessie in plaats van uit de body. Eerder kon
// iedereen met de publieke anon key deze mail naar elk willekeurig adres laten sturen
// (vanaf hello@goddessalert.com). Inhoud verder ongewijzigd.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getSessionUser } from "../_shared/user-auth.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Alleen naar het eigen, geverifieerde adres van de ingelogde gebruiker; de body wordt genegeerd.
  const user = await getSessionUser(req, createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY));
  const email = user?.email;
  if (!email) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GoddessAlert <hello@goddessalert.com>",
        to: [email],
        subject: "Welcome to GoddessAlert — you just made a good call",
        html: `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
          <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
          <div style="font-size:20px;color:#f0ece0;margin-bottom:24px;">Welcome. She'll notice.</div>
          <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:24px;">
            You signed up because you want to show up better. That already says something.
          </div>
          <div style="font-size:14px;color:#f0ece0;line-height:1.8;margin-bottom:24px;">
            Here's how GoddessAlert works:
          </div>
          <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:24px;font-size:14px;color:#888070;line-height:1.8;">
            Every day, you'll get one small tip. Something concrete. Something doable. Not grand gestures — just the kind of attention that actually lands.
          </div>
          <div style="font-size:15px;color:#e8c97e;font-style:italic;margin-bottom:16px;">But here's what matters most:</div>
          <div style="font-size:14px;color:#f0ece0;line-height:1.8;margin-bottom:24px;">
            <strong>The tip is a starting point. You bring the judgment.</strong><br><br>
            You know her. You know the context. You know what she needs today. Use the tip as a prompt, not a script. Adapt it. Make it yours. Or set it aside if today isn't the right moment.<br><br>
            Genuine attention — given with respect and care for who she actually is — is worth more than any perfectly executed gesture.
          </div>
          <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">
            That's the whole idea.
          </div>
          <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open GoddessAlert →</a>
          <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;line-height:1.8;">
            You're in control. GoddessAlert just helps you remember to show up.<br>
            <a href="https://goddessalert.com" style="color:#e8c97e;">goddessalert.com</a>
          </div>
        </div>`,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      console.error("Resend error:", JSON.stringify(err));
      return new Response(JSON.stringify({ error: "Failed to send" }), { status: 500, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });

  } catch (err) {
    console.error("send-welcome error:", err);
    return new Response(JSON.stringify({ error: "Failed to send" }), { status: 500, headers: corsHeaders });
  }
});