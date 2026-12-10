# Mailsjablonen van Supabase Auth

Supabase Auth verstuurt de inlogmails zelf, met sjablonen die in het dashboard staan
(Authentication → Emails → Templates). Deze map is de bron: wijzig hier, plak daarna in het dashboard.

| Bestand | Sjabloon in het dashboard | Onderwerp |
|---|---|---|
| `login-code.html` | **Magic Link** én **Confirm signup** | `Your sign-in code` |
| `login-code-met-link-TIJDELIJK.html` | alleen tijdens de overstap (code + link), daarna weg | `Your sign-in code` |

- `{{ .Token }}` is de code; de lengte staat in Authentication → Providers → Email → *Email OTP Length*
  en moet gelijk zijn aan `CODE_LENGTH` in `src/components/LoginScreen.jsx` (6).
- Discreet: geen merknaam in onderwerp, preheader of afzender, geen link naar goddessalert.com.
  De afzendernaam staat bij Authentication → Emails → SMTP Settings.
- "Confirm signup" krijgt hetzelfde sjabloon: een nieuw adres kan bij `signInWithOtp` die mail krijgen,
  en `verifyOtp({ type: "email" })` accepteert de code uit beide.
