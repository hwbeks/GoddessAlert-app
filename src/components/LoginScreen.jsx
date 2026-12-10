// Inloggen met een 6-cijferige code per e-mail (Supabase e-mail-OTP) in plaats van een link.
//
// Waarom (besluit founder 2026-12-06): een inloglink opent in de standaardbrowser of de browser
// van de mailapp; wie de app daarna ergens anders opent (ander tabblad, beginscherm, straks de
// iOS-app) is niet ingelogd. Een code typ je in het scherm waar je al bent. Ook discreter: de mail
// bevat geen link naar goddessalert.com.
//
// Supabase stuurt de code via de mailsjablonen "Magic Link" en "Confirm signup" (Authentication →
// Email Templates), die {{ .Token }} moeten bevatten. De lengte van de code staat in Authentication →
// Providers → Email → "Email OTP Length" en moet gelijk zijn aan CODE_LENGTH.
import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";
import { T, css } from "../theme";
import Icon from "./Icon";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60; // Supabase staat standaard één code per minuut per adres toe

function friendlyError(error) {
  const code = error?.code || "";
  if (code === "otp_expired" || /expired|invalid/i.test(error?.message || "")) {
    return "That code didn't work. Check it, or request a new one.";
  }
  if (code.startsWith("over_") || error?.status === 429) {
    return "Please wait a moment before trying again.";
  }
  return "Something went wrong. Please try again.";
}

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("email"); // "email" | "code"
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  async function sendCode() {
    const address = email.trim();
    if (!address || loading) return;
    setLoading(true); setError("");
    const { error } = await supabase.auth.signInWithOtp({ email: address });
    setLoading(false);
    if (error) { setError(friendlyError(error)); return; }
    setEmail(address);
    setCode("");
    setStep("code");
    setCooldown(RESEND_SECONDS);
  }

  async function verify(value) {
    if (value.length !== CODE_LENGTH || loading) return;
    setLoading(true); setError("");
    const { error } = await supabase.auth.verifyOtp({ email, token: value, type: "email" });
    if (error) {
      setLoading(false);
      setError(friendlyError(error));
      setCode("");
      codeRef.current?.focus();
      return;
    }
    // Gelukt: App.jsx ziet de nieuwe sessie via onAuthStateChange en toont het juiste scherm.
  }

  function onCodeChange(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (error) setError("");
    if (digits.length === CODE_LENGTH) verify(digits);
  }

  const legal = (
    <div style={{ textAlign: "center", marginTop: 14, fontSize: 11, color: T.muted, lineHeight: 1.8 }}>
      By continuing you agree to our <a href="https://goddessalert.com/terms.html" style={{ color: T.accent, textDecoration: "underline" }} target="_blank" rel="noreferrer">Terms of Use</a> and <a href="https://goddessalert.com/privacy.html" style={{ color: T.accent, textDecoration: "underline" }} target="_blank" rel="noreferrer">Privacy Policy</a>.
    </div>
  );

  return (
    <div style={{ ...css.page, justifyContent: "center", gap: 0 }}>
      <div style={{ textAlign: "center", marginBottom: 48 }}>
        <div style={{ fontSize: 12, color: T.muted, fontWeight: 600, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10 }}>welcome to</div>
        <div style={{ fontSize: 38, fontWeight: 700, color: T.accent, letterSpacing: -0.5 }}>GoddessAlert</div>
        <div style={{ fontSize: 13, color: T.muted, marginTop: 8, letterSpacing: 1 }}>She notices everything. Now, so do you.</div>
      </div>

      {step === "email" ? (
        <form onSubmit={(e) => { e.preventDefault(); sendCode(); }}>
          <div style={{ marginBottom: 6 }}>
            <label style={css.label} htmlFor="login-email">Your email address</label>
            <input id="login-email" style={css.input} type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <div style={{ fontSize: 13, color: T.red, marginBottom: 12, textAlign: "center" }}>{error}</div>}
          <button type="submit" style={{ ...css.btn, opacity: loading || !email ? 0.6 : 1 }} disabled={loading || !email}>{loading ? "Sending..." : "Send me a code"}</button>
          <div style={{ textAlign: "center", marginTop: 14, fontSize: 12, color: T.muted }}>We'll email you a {CODE_LENGTH}-digit code. No password needed.</div>
          {legal}
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); verify(code); }}>
          <div style={{ textAlign: "center", marginBottom: 20 }}>
            <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="mail" size={36} color={T.accent} /></div>
            <div style={{ fontSize: 18, fontWeight: 600, color: T.accent, marginBottom: 6 }}>Check your inbox</div>
            <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.6 }}>Enter the {CODE_LENGTH}-digit code we sent to<br /><span style={{ color: T.text }}>{email}</span></div>
          </div>
          <label style={css.label} htmlFor="login-code">Code</label>
          <input
            id="login-code"
            ref={codeRef}
            style={{ ...css.input, fontSize: 24, letterSpacing: 8, textAlign: "center", fontVariantNumeric: "tabular-nums" }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={CODE_LENGTH}
            placeholder={"•".repeat(CODE_LENGTH)}
            value={code}
            onChange={onCodeChange}
            disabled={loading}
          />
          {error && <div style={{ fontSize: 13, color: T.red, marginBottom: 12, textAlign: "center" }}>{error}</div>}
          <button type="submit" style={{ ...css.btn, opacity: loading || code.length !== CODE_LENGTH ? 0.6 : 1 }} disabled={loading || code.length !== CODE_LENGTH}>{loading ? "Signing in..." : "Sign in"}</button>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, fontSize: 13 }}>
            <button type="button" onClick={() => { setStep("email"); setError(""); setCode(""); }} style={{ background: "none", border: "none", padding: 0, color: T.muted, cursor: "pointer", fontFamily: T.font, fontSize: 13 }}>Use a different email</button>
            <button type="button" onClick={sendCode} disabled={cooldown > 0 || loading} style={{ background: "none", border: "none", padding: 0, color: cooldown > 0 ? T.faint : T.blue, cursor: cooldown > 0 ? "default" : "pointer", fontFamily: T.font, fontSize: 13, fontWeight: 600 }}>
              {cooldown > 0 ? `Send a new code (${cooldown}s)` : "Send a new code"}
            </button>
          </div>
          <div style={{ textAlign: "center", marginTop: 18, fontSize: 11, color: T.muted, lineHeight: 1.6 }}>No email? Check your spam folder.</div>
        </form>
      )}
    </div>
  );
}
