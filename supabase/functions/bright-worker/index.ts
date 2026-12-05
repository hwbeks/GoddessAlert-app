// bright-worker — Stripe-webhook + app-acties (checkout, account verwijderen).
//
// LET OP bij deployen: deze functie moet met verify_jwt = false blijven draaien,
// anders weigert Supabase de Stripe-webhook (die stuurt geen Supabase-JWT mee).
// Daarom controleert de code hieronder zelf wie er aanroept:
//   - Stripe-webhook: via de stripe-signature (HMAC + tijdscontrole)
//   - App-acties: via de inlogsessie van de gebruiker (Authorization-header)
//
// Wijzigingen t.o.v. live versie 18 (2026-12-05):
//   - `send-email` verwijderd: was een open relay (iedereen kon mailen namens hello@goddessalert.com).
//   - `get-subscription` verwijderd: iedereen kon abonnementsgegevens van een ander opvragen.
//     Beide werden niet door de app gebruikt.
//   - `delete-account`: verwijdert alleen nog het account van de ingelogde gebruiker;
//     `userId` uit de body wordt genegeerd.
//   - `create-checkout`: vereist een inlogsessie, gebruikt het e-mailadres uit die sessie,
//     accepteert alleen de twee bekende prijzen en alleen terugkeer-URL's naar de eigen app.
//   - Stripe-webhook: handtekening wordt in constante tijd vergeleken en verloopt na 5 minuten
//     (bescherming tegen het opnieuw afspelen van een oud webhook-bericht).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const PRICE_YEARLY = "price_1TLThd5ueCdcfjYzCRQL6Cx8";
const PRICE_MONTHLY = "price_1TLTfg5ueCdcfjYzJjllByzI";
const ALLOWED_PRICES = new Set([PRICE_YEARLY, PRICE_MONTHLY]);

const APP_URL = "https://app.goddessalert.com";
const ALLOWED_ORIGINS = new Set([APP_URL, "http://localhost:3000"]);

const WEBHOOK_TOLERANCE_SECONDS = 300;

const corsHeaders = {
  "Access-Control-Allow-Origin": APP_URL,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

async function sendEmail(to: string, subject: string, html: string) {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "GoddessAlert <hello@goddessalert.com>",
      to: [to],
      subject,
      html,
    }),
  });
}

function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });
}

function formatAmount(cents: number, _currency: string): string {
  return "€" + (cents / 100).toFixed(2).replace(".", ",");
}

// Vergelijkt twee strings zonder dat de duur verraadt hoeveel tekens overeenkomen.
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Geeft de ingelogde gebruiker terug op basis van de Authorization-header, of null.
// supabase.functions.invoke() in de app stuurt het toegangstoken automatisch mee.
// deno-lint-ignore no-explicit-any
async function getCallingUser(req: Request, adminClient: any) {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await adminClient.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

function safeReturnUrl(url: unknown): string {
  if (typeof url !== "string") return APP_URL;
  try {
    const parsed = new URL(url);
    return ALLOWED_ORIGINS.has(parsed.origin) ? parsed.toString() : APP_URL;
  } catch {
    return APP_URL;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // ── Stripe Webhook ──────────────────────────────────────────
  if (req.headers.get("stripe-signature")) {
    const payload = await req.text();
    const sig = req.headers.get("stripe-signature")!;

    // Verificeer webhook signature (Stripe kan meerdere v1-handtekeningen meesturen)
    let timestamp = "";
    const expectedSigs: string[] = [];
    for (const part of sig.split(",")) {
      const [k, v] = part.split("=");
      if (k === "t") timestamp = v;
      if (k === "v1" && v) expectedSigs.push(v);
    }

    const ts = Number(timestamp);
    if (!ts || Math.abs(Date.now() / 1000 - ts) > WEBHOOK_TOLERANCE_SECONDS) {
      return new Response("Invalid signature", { status: 400 });
    }

    const signedPayload = `${timestamp}.${payload}`;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(STRIPE_WEBHOOK_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
    const computedSig = Array.from(new Uint8Array(mac)).map(b => b.toString(16).padStart(2, "0")).join("");

    if (!expectedSigs.some((s) => timingSafeEqual(computedSig, s))) {
      return new Response("Invalid signature", { status: 400 });
    }

    const event = JSON.parse(payload);

    // Haal user op via stripe_customer_id
    async function getUserByCustomerId(customerId: string) {
      const { data } = await adminClient
        .from("subscriptions")
        .select("user_id")
        .eq("stripe_customer_id", customerId)
        .single();
      return data?.user_id;
    }

    // Haal email op via user_id
    async function getUserEmail(userId: string) {
      const { data } = await adminClient.auth.admin.getUserById(userId);
      return data?.user?.email;
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const customerId = session.customer;
      const subscriptionId = session.subscription;

      // Haal subscription details op bij Stripe
      const subRes = await fetch(`https://api.stripe.com/v1/subscriptions/${subscriptionId}`, {
        headers: { "Authorization": "Bearer " + STRIPE_SECRET_KEY },
      });
      const sub = await subRes.json();

      // Zoek user_id via email
      const { data: userData } = await adminClient.auth.admin.listUsers();
      const user = userData?.users?.find(u => u.email === session.customer_email);
      if (!user) return new Response("User not found", { status: 200 });

      const plan = sub.items.data[0].price.id === PRICE_YEARLY ? "yearly" : "monthly";
      const planLabel = plan === "yearly" ? "Jaarlijks — €29,99/jaar" : "Maandelijks — €4,99/maand";

      await adminClient.from("subscriptions").upsert({
        user_id: user.id,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscriptionId,
        plan,
        status: "active",
        current_period_start: sub.current_period_start ? new Date(sub.current_period_start * 1000).toISOString() : new Date().toISOString(),
        current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        cancel_at_period_end: false,
        trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "stripe_customer_id" });

      await sendEmail(
        user.email!,
        "Welcome to GoddessAlert Premium 💛",
        `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
    <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
    <div style="font-size:20px;color:#f0ece0;margin-bottom:16px;">You're ready.</div>
    <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">Your GoddessAlert Premium subscription is active. From now on you'll receive daily tips, timely reminders, and insight into your relationship health.</div>
    <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:32px;">
      <div style="font-size:11px;color:#888070;letter-spacing:2px;text-transform:uppercase;margin-bottom:12px;">Your subscription</div>
      <div style="font-size:15px;color:#e8c97e;">${planLabel}</div>
      <div style="font-size:13px;color:#888070;margin-top:4px;">Next payment: ${sub.current_period_end ? formatDate(sub.current_period_end) : "n/a"}</div>
    </div>
    <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open the app →</a>
    <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">Questions? <a href="mailto:hello@goddessalert.com" style="color:#e8c97e;">hello@goddessalert.com</a></div>
  </div>`
      );
    }

    if (event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object;
      if (invoice.billing_reason === "subscription_create") {
        return new Response("ok", { status: 200 });
      }
      const customerId = invoice.customer;
      await adminClient.from("subscriptions")
        .update({
          status: "active",
          current_period_start: new Date(invoice.period_start * 1000).toISOString(),
          current_period_end: new Date(invoice.period_end * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("stripe_customer_id", customerId);

      const userId = await getUserByCustomerId(customerId);
      if (userId) {
        const email = await getUserEmail(userId);
        if (email) {
          await sendEmail(
            email,
            "Payment received — GoddessAlert Premium",
            `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
    <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
    <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">We received your payment. Your subscription has been renewed.</div>
    <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:32px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span style="font-size:13px;color:#888070;">Amount</span><span style="font-size:13px;color:#f0ece0;">${formatAmount(invoice.amount_paid, invoice.currency)}</span></div>
      <div style="display:flex;justify-content:space-between;"><span style="font-size:13px;color:#888070;">Next payment</span><span style="font-size:13px;color:#f0ece0;">${formatDate(invoice.period_end)}</span></div>
    </div>
    <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Open the app →</a>
  </div>`
          );
        }
      }
    }

    if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;
      const customerId = invoice.customer;
      const attemptCount = invoice.attempt_count;

      await adminClient.from("subscriptions")
        .update({ status: "past_due", updated_at: new Date().toISOString() })
        .eq("stripe_customer_id", customerId);

      const userId = await getUserByCustomerId(customerId);
      if (userId) {
        const email = await getUserEmail(userId);
        if (email) {
          const isUrgent = attemptCount >= 2;
          await sendEmail(
            email,
            isUrgent ? "Final reminder — your GoddessAlert access is expiring" : "Action required — GoddessAlert payment failed",
            `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
    <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
    <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">
      ${isUrgent
        ? "Multiple attempts to process your payment have failed. Your access will be suspended shortly."
        : "Your payment could not be processed. Please update your payment details to keep your access."}
    </div>
    <a href="https://billing.stripe.com/p/login/test" style="display:inline-block;background:#e87e7e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Update payment details →</a>
    <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">Need help? <a href="mailto:billing@goddessalert.com" style="color:#e8c97e;">billing@goddessalert.com</a></div>
  </div>`
          );
        }
      }
    }

    if (event.type === "customer.subscription.deleted") {
      const sub = event.data.object;
      const customerId = sub.customer;

      await adminClient.from("subscriptions")
        .update({ status: "canceled", updated_at: new Date().toISOString() })
        .eq("stripe_customer_id", customerId);

      const userId = await getUserByCustomerId(customerId);
      if (userId) {
        const email = await getUserEmail(userId);
        if (email) {
          await sendEmail(
            email,
            "Your GoddessAlert subscription has been cancelled",
            `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
    <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
    <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">Your cancellation has been processed. Your data remains saved.</div>
    <a href="https://app.goddessalert.com" style="display:inline-block;background:#e8c97e;color:#0d0d0d;text-decoration:none;padding:14px 32px;border-radius:30px;font-weight:bold;font-size:14px;">Back to the app →</a>
    <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">Questions? <a href="mailto:hello@goddessalert.com" style="color:#e8c97e;">hello@goddessalert.com</a></div>
  </div>`
          );
        }
      }
    }

    if (event.type === "charge.refunded") {
      const charge = event.data.object;
      const customerId = charge.customer;

      await adminClient.from("subscriptions")
        .update({ status: "refunded", updated_at: new Date().toISOString() })
        .eq("stripe_customer_id", customerId);

      const { data: sub } = await adminClient.from("subscriptions")
        .select("id, user_id")
        .eq("stripe_customer_id", customerId)
        .single();

      if (sub) {
        await adminClient.from("refunds").insert({
          user_id: sub.user_id,
          subscription_id: sub.id,
          stripe_refund_id: charge.refunds?.data?.[0]?.id,
          stripe_charge_id: charge.id,
          amount_cents: charge.amount_refunded,
          reason: "refund",
          processed_at: new Date().toISOString(),
          status: "processed",
        });

        const email = await getUserEmail(sub.user_id);
        if (email) {
          await sendEmail(
            email,
            "Refund processed — GoddessAlert",
            `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;background:#0d0d0d;color:#f0ece0;padding:40px 32px;border-radius:12px;">
    <div style="font-size:28px;color:#e8c97e;font-style:italic;margin-bottom:8px;">GoddessAlert</div>
    <div style="font-size:14px;color:#888070;line-height:1.8;margin-bottom:32px;">Your refund has been processed. The amount will be returned within 5-10 business days.</div>
    <div style="background:#161616;border:1px solid #2a2a2a;border-radius:12px;padding:20px 24px;margin-bottom:32px;">
      <div style="display:flex;justify-content:space-between;"><span style="font-size:13px;color:#888070;">Refunded amount</span><span style="font-size:13px;color:#7ee8a2;">${formatAmount(charge.amount_refunded, charge.currency)}</span></div>
    </div>
    <div style="margin-top:40px;padding-top:24px;border-top:1px solid #2a2a2a;font-size:11px;color:#555;">Questions? <a href="mailto:billing@goddessalert.com" style="color:#e8c97e;">billing@goddessalert.com</a></div>
  </div>`
          );
        }
      }
    }

    if (event.type === "customer.subscription.updated") {
      const sub = event.data.object;
      await adminClient.from("subscriptions")
        .update({
          status: sub.status,
          cancel_at_period_end: sub.cancel_at_period_end,
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("stripe_subscription_id", sub.id);
    }

    return new Response("ok", { status: 200 });
  }

  // ── App acties: alleen voor ingelogde gebruikers ────────────
  const user = await getCallingUser(req, adminClient);
  if (!user) {
    return json({ error: "Not authenticated" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const { action } = body;

  if (action === "create-checkout") {
    const priceId = body.priceId;
    if (typeof priceId !== "string" || !ALLOWED_PRICES.has(priceId)) {
      return json({ error: "Unknown price" }, 400);
    }
    if (!user.email) {
      return json({ error: "Account has no email address" }, 400);
    }
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + STRIPE_SECRET_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        "payment_method_types[]": "card",
        "mode": "subscription",
        "customer_email": user.email,
        "line_items[0][price]": priceId,
        "line_items[0][quantity]": "1",
        "success_url": safeReturnUrl(body.successUrl),
        "cancel_url": safeReturnUrl(body.cancelUrl),
        "allow_promotion_codes": "true",
      }),
    });
    const session = await res.json();
    if (!session.url) {
      console.error("Stripe checkout error:", JSON.stringify(session.error));
      return json({ error: "Checkout could not be started" }, 200);
    }
    return json({ url: session.url }, 200);
  }

  if (action === "delete-account") {
    // Alleen het eigen account; een userId in de body wordt bewust genegeerd.
    const { error } = await adminClient.auth.admin.deleteUser(user.id);
    if (error) {
      console.error("delete-account error:", error.message);
      return json({ error: "Account could not be deleted" }, 500);
    }
    return json({ success: true }, 200);
  }

  return json({ error: "Unknown action" }, 400);
});
