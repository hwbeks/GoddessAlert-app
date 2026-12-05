// send-welcome — welkomstmail na de onboarding (aangeroepen vanuit App.jsx).
// 2026-12-05: het adres komt uit de inlogsessie in plaats van uit de body. Eerder kon
// iedereen met de publieke anon key deze mail naar elk willekeurig adres laten sturen
// (vanaf hello@goddessalert.com).
// 2026-12-05: nieuwe stijl en discreet onderwerp via ../_shared/mail.ts.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getSessionUser } from "../_shared/user-auth.ts";
import { box, button, footnote, heading, layout, link, muted, sendMail, text } from "../_shared/mail.ts";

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

  const ok = await sendMail({
    to: email,
    subject: "Welcome, you're all set",
    html: layout({
      preheader: "Good to have you here.",
      body: heading("Welcome. She'll notice.") +
        muted("You signed up because you want to show up better. That already says something.") +
        text("Here's how it works:") +
        box("Every day, you'll get one small idea. Something concrete. Something doable. Not grand gestures: just the kind of attention that actually lands.") +
        text("<strong>The idea is a starting point. You bring the judgment.</strong>") +
        text("You know her. You know the context. You know what she needs today. Use the idea as a prompt, not a script. Adapt it. Make it yours. Or set it aside if today isn't the right moment.") +
        text("Genuine attention, given with respect and care for who she actually is, is worth more than any perfectly executed gesture.") +
        muted("That's the whole idea.") +
        button("Open the app"),
      footer: footnote(`You're in control. We just help you remember to show up. ${link("goddessalert.com", "https://goddessalert.com")}`),
    }),
  });

  if (!ok) {
    return new Response(JSON.stringify({ error: "Failed to send" }), { status: 500, headers: corsHeaders });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
});