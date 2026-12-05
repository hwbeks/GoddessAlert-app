# GoddessAlert — app

React (Create React App) + Supabase + Stripe + Vercel. Zie `../CLAUDE.md` voor merk/architectuur/koppel-context die voor beide apps geldt.

## Structuur

- `src/App.jsx` (982 regels) — hoofdlogica: login/onboarding/subscriptie-state.
- `src/theme.js` — kleurtokens en gedeelde `css`-helpers.
- `src/components/`: `HomeTab.jsx`, `EventsTab.jsx`, `RemindersTab.jsx`, `HealthTab.jsx`, `SettingsTab.jsx`, `TheCode.jsx`, `FirstAidKit.jsx`, `SelfAssessmentScreen.jsx`, `UpsellPrompt.jsx`, `ErrorBoundary.jsx` (netjes per tab toegepast).
- Geen Vercel-cron meer: `vercel.json` en `api/cron.js` zijn op 2026-12-05 verwijderd (commits `b60adca`, `82fa0e3`). Alle planning loopt via pg_cron in de database (`select * from cron.job`); `send-reminders` via job 8, elke minuut. Zie Security.
- `src/stripe.js` — hardcoded live publishable key (`pk_live_...`) — normaal voor Stripe, geen probleem op zich.
- `src/supabase.js` — Supabase-project: `bcsyjkbhimsvbzufczyu.supabase.co`, anon key hardcoded (normaal voor Supabase, mits RLS goed staat — zie Security hieronder).

## Stijl (theme.js) — nieuwe zakelijke stijl sinds december 2026 (branch `nieuwe-stijl`)

```
bg #EEF1F5 · card #FFFFFF · border #D9DEE7 · accent (navy) #0F1E3A · accentSoft #E6ECF5
blue #2B4C7E · text #0F1E3A · muted #5B6577 · faint #8A93A3 · red #B42318 · green #1E7B4F
```
- De sleutelnamen van het oude thema zijn behouden, plus nieuwe: `onAccent`, `blue`, `navySoft`, `faint`, `font`, `serif`, en `css.cardNavy`.
- **Lettertypen:** Inter (overal, via `T.font`); Source Serif 4 alleen voor de Romeinse cijfers van The Code (`T.serif`). Ze worden geladen in `public/index.html`.
- **Iconen:** `src/components/Icon.jsx`, één lijnset in Lucide-stijl, zonder extra dependency. Er staan geen emoji meer in de UI.
  - Het `emoji`-veld in de tabel `events` wordt nog wel gevuld, maar niet meer getoond.
  - Het icoon van een gebeurtenis volgt de `category`: birthday → cake, anniversary → ring, anders calendar.
- **Labels:** Health heet nu Progress en de score "Attention score". Haar reacties zijn woorden (Missed the mark / She noticed / She loved it). De check-in gebruikt Not really / Somewhat / Mostly / Fully.
- **CI:** Vercel bouwt met `CI=true`, waardoor ESLint-waarschuwingen (zoals ongebruikte variabelen of imports) de build laten falen. Let daarop.

## Supabase-tabellen (bevestigd via code)

`users`, `partners`, `events`, `reminders`, `subscriptions`, `streaks`, `health_scores` (kolom is **`recorded_at`**, niet `created_at` — let hierop bij nieuwe queries), `assessments`, `tips` (heeft `category_tag`), `seen_tips`, `tip_ratings` (kolom `created_at`), `user_preferences`. `reminders` gebruikt `date` als tijdfilter.

Alleen in de database, niet in de code: `affiliates` (leeg) en `refunds`.

**Supabase in de repo (sinds 2026-12-05):**
- `supabase/functions/` — broncode van alle 9 Edge Functions (opgehaald van live; deployen zie Security).
- `supabase/schema/public.sql` — momentopname van het live schema (tabellen, RLS, functies, rechten, cron-jobs zonder tokens). Opnieuw maken: `supabase/schema/README.md`.
- `supabase/config.toml` — o.a. `verify_jwt = false` voor `bright-worker` en `send-reminders`.
- **Nog geen `supabase/migrations/`**: eerst een basismigratie maken en die in de live migratiegeschiedenis als uitgevoerd markeren (wijziging live, alleen met akkoord). Tot dan geen bestanden in `migrations/` zetten: de Supabase-GitHub-koppeling kan ze bij een push naar `main` op productie uitvoeren.

Alle gebruikerstabellen hangen met `ON DELETE CASCADE` aan `auth.users` (direct of via `public.users`): het inlogaccount verwijderen ruimt alles op.

Edge Functions (live, bevestigd 2026-12-05; bron in `supabase/functions/`): `bright-worker` (Stripe-webhook, checkout, delete-account), `send-reminders`, `get-tips`, `send-welcome`, `send-invite`, `send-stats`, `send-onboarding`, `hyper-worker`, `rapid-function` (de laatste twee: onduidelijk waarvoor). Alleen `bright-worker` en `send-reminders` zijn inhoudelijk nagekeken; de overige 7 nog niet.

Herstelstap bij een kapotte Edge Function: Supabase dashboard → Edge Functions → naam → Editor → code opnieuw plakken → Deploy. De editor toont soms een lege template — nooit die leeg opslaan.

## Infra buiten deze repo

- **DNS via Netlify**, niet Vercel — GoDaddy-nameservers wijzen naar Netlify; alle DNS-wijzigingen via het Netlify-dashboard.
- Stripe live secret key aangemaakt 2026-04-12, opgeslagen in Supabase Edge Function secrets (Stripe toont 'm maar één keer — bij verlies: nieuwe key + secrets bijwerken). 7-dagen trial-banner is nu hardcoded frontend-tekst; Stripe eindigt de trial niet automatisch — vereist nog een webhook die `trial_end` checkt.
- Favicon (12-04-2026): gouden "G" op zwart (#0d0d0d / #e8c97e), aanwezig in `public/`, expliciet tijdelijk tot een officieel merklogo er is.
- Beide Supabase-projecten (GA + GG) staan op de gratis tier. Een gratis project pauzeert na ~een week zonder activiteit; queries lopen dan op een time-out tot het project in het dashboard hersteld is (gebeurd op 2026-12-05). "Disk IO"-waarschuwingen en een "restarting"-status horen bij dat pauze/hervat-gedrag. Voor de relaunch is Pro nodig (geen auto-pauze, dagelijkse back-ups, lekwachtwoord-bescherming).
- Supabase is gekoppeld aan Vercel (zet Supabase-variabelen, ook de service role key, in het Vercel-project; CRA neemt alleen `REACT_APP_`-variabelen mee in de bundel) en aan GitHub (zie migraties hierboven). Deploys: `.github/workflows/deploy.yml` triggert bij elke push naar `main` een Vercel deploy hook.
- **Pushen vanaf deze Mac kan niet:** git heeft geen GitHub-inlog en `gh` is niet geïnstalleerd. Wijzigingen op `main` gaan via de GitHub-website (zo zijn ook de eerdere "Update …"-commits gemaakt).

## Security — gecontroleerd op 2026-12-05

De database bevat echte gebruikers (13 bevriende personen, zie `../CLAUDE.md`).

**RLS:** staat aan op alle 14 tabellen. De policies beperken gebruikers tot hun eigen rijen (`auth.uid() = user_id`, bij `users` op `id`). `subscriptions` en `refunds` mogen gebruikers alleen lezen; schrijven gaat via de service role. `affiliates` heeft geen policies en is dus alleen voor de service role.

**Bekende fouten in de werking (geen lek):**
- `App.jsx:128` maakt bij de onboarding vanuit de browser een `subscriptions`-rij aan; RLS blokkeert dat stil. 10 van de 13 gebruikers hebben daardoor geen rij. De app moet met een ontbrekende rij omgaan; aanmaken hoort aan de serverkant (straks RevenueCat).
- De verwijderregels voor `subscriptions`, `seen_tips`, `streaks` en `user_preferences` in `App.jsx` (accountverwijdering) en `SettingsTab.jsx` worden door RLS geblokkeerd. Dat is onschadelijk zolang `bright-worker` het inlogaccount verwijdert (de cascade ruimt dan op). Of `bright-worker` dat doet, is niet gecontroleerd.

**Edge Functions zonder toegangscontrole (gevonden 2026-12-05, hoogste prioriteit):** `bright-worker` en `send-reminders` draaien met `verify_jwt: false` en controleerden zelf niets.
- `bright-worker` (live versie 18) bevatte een open mailrelay (`send-email`: iedereen kon mailen namens `hello@goddessalert.com`), `get-subscription` (abonnement van een ander opvragen) en `delete-account` (account van een ander verwijderen met alleen het user-id). **Opgelost:** de aangepaste versie uit `supabase/functions/bright-worker/index.ts` (zie de kop van dat bestand) is op 2026-12-05 gedeployed als versie 19. Gecontroleerd: zonder inlogsessie geven alle acties 401, ook met de anon key, en een valse Stripe-handtekening geeft 400. Nog niet getest: een echte checkout, een echte account-verwijdering en een echte webhook. `verify_jwt` moet uit blijven vanwege de Stripe-webhook; dat staat vast in `supabase/config.toml`.

**Deployen vanuit de repo** (Supabase CLI via npx, geen Docker nodig; inloggen eenmalig in de eigen Terminal-app met `npx supabase login`, niet via `!` in Claude Code):
`npx supabase functions deploy <naam> --remote=bcsyjkbhimsvbzufczyu --use-api` (voor `bright-worker` plus `--no-verify-jwt`). Altijd een functienaam opgeven en **nooit `--prune`**: dat verwijdert alle functies die niet in de repo staan.
- **Opgelost — functies die pg_cron aanroept** (`send-reminders`, `send-stats`, `send-onboarding`): ze weigeren sinds 2026-12-05 elke aanroep zonder de cron-sleutel (401), ook met de anon key. Gedeelde controle in `supabase/functions/_shared/cron-auth.ts`; `verify_jwt` uit (in `config.toml`). De jobs halen de sleutel bij elke aanroep uit **Supabase Vault** (`cron_secret`); de functies kennen alleen de SHA-256-hash (secret `CRON_SECRET_SHA256`). Sleutel vervangen: `supabase/schema/README.md`.
  - Job 7 `send-stats-twice-daily` (09:00/21:00 UTC), job 8 `send-reminders-every-minute` (elke minuut, nodig voor de minuutvergelijking), job 9 `send-onboarding-daily` (sinds 2026-12-05 alleen 09:00 UTC; was elke minuut).
  - Er staat geen `service_role`-sleutel meer in `cron.job`. Wel stond hij daar van april tot 2026-12-05 in platte tekst → **roteren staat nog open** (zie hieronder).
  - Onderbreking op 2026-12-05 tussen 15:39 en 15:43 UTC (job 8 had de sleutel nog niet); er stond in dat venster niets gepland.
- **Vercel-cron verwijderd** (2026-12-05): `vercel.json`, `api/cron.js` en `CRON_SECRET` in Vercel zijn weg. Vóór die datum riepen Vercel en job 8 de functie om 06:00 UTC allebei aan; dat kan dubbele tip- en weekmails hebben veroorzaakt (niet gecontroleerd).
- **Andere pg_cron-jobs** (zie `supabase/schema/public.sql`): job 10 `apply-retention-policy` om 03:00 UTC (bewaartermijn, zie hieronder).
- **Open: `service_role`-sleutel roteren.** Hij stond tot 2026-12-05 in platte tekst in `cron.job`. Let op: de huidige sleutels zijn de oude JWT-sleutels; die vervangen maakt ook de anon key in `src/supabase.js` ongeldig en logt alle gebruikers uit. Aanpak: overstappen op de nieuwe Supabase API-sleutels (publishable + secret), de app en Edge Functions omzetten, daarna de oude JWT-sleutels uitschakelen. Plannen, niet overhaast doen.
- Let op: `supabase secrets set/unset` verhoogt het versienummer van álle functies, ook als hun code niet verandert. De MCP-koppeling mag geen Vault gebruiken; `npx supabase db query --remote=bcsyjkbhimsvbzufczyu` (als `postgres`) wel.
- Overige functies (`get-tips`, `send-welcome`, `send-invite`, `send-stats`, `send-onboarding`, `hyper-worker`, `rapid-function`) hebben `verify_jwt: true`, maar hun code is nog niet nagekeken.

**Openstaand, op volgorde:**
1. Gebruikers kunnen `subscription_status` en `trial_ends_at` in hun eigen `users`-rij wijzigen. De app gebruikt die kolommen nu niet, maar zodra iets ze wel gebruikt, kan iemand zichzelf een abonnement geven. Afschermen of weghalen.
2. ~~Cron en `send-reminders` onbeveiligd~~ — opgelost, zie hierboven.
3. Actieve tips zijn zonder login leesbaar, inclusief `submitted_by` (gebruikers-id). Beperken tot ingelogde gebruikers, zonder die kolom.
4. Security Advisor: `pg_net` staat in het `public`-schema. (De `search_path`-meldingen zijn op 2026-12-05 opgelost met de nieuwe bewaartermijnfunctie.)
5. `users` bevat gevoelige velden (`age`, `cultural_background`, `education_level`, `hobbies`). Dataminimalisatie: weghalen wat niet gebruikt wordt. Er staan echte gegevens in, dus nooit zonder uitdrukkelijk akkoord van de founder.

**Bevindingen schema-review (2026-12-05), nog open:**
- ~~Check-in-mails gingen bij 8 van de 10 gebruikers nooit uit~~ — **opgelost 2026-12-05.** Oorzaak: standaardwaarde `'monday'` (database en `App.jsx`) terwijl de app-knoppen en `send-reminders` `'mon'`…`'sun'` gebruiken. Nu: `send-reminders` vergelijkt op de eerste drie letters, de data en de databasestandaard zijn `'mon'`, en `App.jsx` gebruikt `"mon"` (gaat live met `nieuwe-stijl`). **Nog doen zodra die app live is:** controleregel `check (notify_day in ('mon','tue','wed','thu','fri','sat','sun'))` op `user_preferences`, zodat dit niet terugkomt.
- **Instellingen staan dubbel:** `users` (`notification_email`, `checkin_day`, `checkin_time`) én `user_preferences` (`notify_email`, `notify_day`, `notify_time`). `send-reminders` leest alleen `user_preferences`. Eén bron kiezen, de andere kolommen weghalen.
- ~~Bewaartermijn zou vanaf 2028 vastlopen~~ — **opgelost 2026-12-05** (`supabase/schema/changes/2026-12-05_bewaartermijn.sql`). Nu één functie `apply_retention_policy()` en één job (10, 03:00 UTC) in plaats van drie: verwijdert `health_scores`, `tip_ratings`, `seen_tips` en afgeronde `reminders` ouder dan 2 jaar. Vaste `search_path`, niet via de API aan te roepen (alleen `postgres`). Bewust verwijderen in plaats van "anonimiseren": de oude nul-UUID-aanpak faalde op de foreign key en was geen echte anonimisering. Accountgegevens blijven zolang het account bestaat.
- **Privacy van partners (derden):** `partners` bevat `cultural_background`, `hobbies` en `preferences` over de partner, die zelf geen toestemming gaf. Alleen bewaren wat een functie nu echt gebruikt.
- **Schaalbaarheid:** geen index op `user_id` in `events`, `reminders`, `health_scores`, `assessments` en `partners`. RLS filtert op `user_id`, dus elke query wordt een volledige tabelscan zodra de tabellen groeien.
- **Extra verdedigingslaag:** `anon` heeft alle rechten op alle tabellen, inclusief `TRUNCATE` (Supabase-standaard; RLS beschermt). Bij de migratie-opzet rechten van `anon` beperken tot wat nodig is (vrijwel niets).

**Bewust uitgesteld tot de relaunch:** lekwachtwoord-bescherming (alleen op Pro) en strengere wachtwoordeisen, omdat bestaande gebruikers anders mogelijk hun wachtwoord moeten wijzigen. De Advisor blijft dit tot die tijd melden.

## Bekende afwijking t.o.v. eerdere chatgeschiedenis

Een oudere sessie noemde App.jsx als ~2400 regels en drong aan op component-splitting vóór v1.5. Huidige werkelijke lengte: 982 regels. Niet blind vertrouwen op regel-aantallen/urgentie-claims uit oude sessies zonder ze tegen de actuele repo te checken.

## App Store / Capacitor (nog niet gestart)

Plan: inpakken met Capacitor (geen rewrite), push notifications i.p.v. e-mail-tips, RevenueCat/StoreKit voor abonnementen op iOS i.p.v. Stripe (Apple-verplichting voor in-app digitale abonnementen). Zie `../CLAUDE.md` voor de redenering.
