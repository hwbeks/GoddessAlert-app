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
- `supabase/migrations/` — **elke schemawijziging is vanaf 2026-12-05 een migratie.** Basis: `20261205170000_baseline.sql` (stand 2026-12-05, live als uitgevoerd gemarkeerd, niet getest op een lege database). Werkwijze en commando's: `supabase/schema/README.md`. Uitvoeren alleen met akkoord van de founder, via `npx supabase db push --remote=bcsyjkbhimsvbzufczyu`; daarna de momentopname opnieuw maken (verschil = iemand wijzigde iets via het dashboard).

Alle gebruikerstabellen hangen met `ON DELETE CASCADE` aan `auth.users` (direct of via `public.users`): het inlogaccount verwijderen ruimt alles op.

Edge Functions (live, bevestigd 2026-12-05; bron in `supabase/functions/`): `bright-worker` (Stripe-webhook, checkout, delete-account), `send-reminders`, `send-stats`, `send-onboarding`, `get-tips`, `send-welcome`, `unsubscribe` (afmeldlinks). Alle nagekeken en beveiligd (2026-12-05). `send-invite` staat alleen nog in de repo (tijdelijk niet live, zie Security).

Herstelstap bij een kapotte Edge Function: Supabase dashboard → Edge Functions → naam → Editor → code opnieuw plakken → Deploy. De editor toont soms een lege template — nooit die leeg opslaan.

## Infra buiten deze repo

- **DNS via Netlify**, niet Vercel — GoDaddy-nameservers wijzen naar Netlify; alle DNS-wijzigingen via het Netlify-dashboard.
- Stripe live secret key aangemaakt 2026-04-12, opgeslagen in Supabase Edge Function secrets (Stripe toont 'm maar één keer — bij verlies: nieuwe key + secrets bijwerken). 7-dagen trial-banner is nu hardcoded frontend-tekst; Stripe eindigt de trial niet automatisch — vereist nog een webhook die `trial_end` checkt.
- Favicon (12-04-2026): gouden "G" op zwart (#0d0d0d / #e8c97e), aanwezig in `public/`, expliciet tijdelijk tot een officieel merklogo er is.
- Beide Supabase-projecten (GA + GG) staan op de gratis tier. Een gratis project pauzeert na ~een week zonder activiteit; queries lopen dan op een time-out tot het project in het dashboard hersteld is (gebeurd op 2026-12-05). "Disk IO"-waarschuwingen en een "restarting"-status horen bij dat pauze/hervat-gedrag. Voor de relaunch is Pro nodig (geen auto-pauze, dagelijkse back-ups, lekwachtwoord-bescherming).
- Vercel-omgevingsvariabelen (gecontroleerd 2026-12-09): alleen twee ongebruikte `REACT_APP_…URL`/`REACT_APP_…KEY` van 10 april (oude publieke sleutel), te verwijderen; géén service role key, JWT-geheim of databasewachtwoord en geen Supabase-koppeling in Vercel (eerdere notitie daarover klopte niet). De app leest geen `process.env`; URL en publieke sleutel staan in `src/supabase.js`. Er is **geen** GitHub-koppeling in Supabase (gecontroleerd 2026-12-05; bewust zo gelaten: met koppeling worden migraties bij een push naar `main` automatisch op productie uitgevoerd, zonder akkoord per migratie; preview-branches vereisen Pro). Deploys: `.github/workflows/deploy.yml` triggert bij elke push naar `main` een Vercel deploy hook.
- **Pushen gaat via GitHub Desktop** (git in de Terminal heeft geen GitHub-inlog; de founder klikt op Push/Publish). Supabase-werk gebeurt in de map `../GoddessAlert-app-supabase` (volgt `main`); de oorspronkelijke map `GoddessAlert-app` staat op `nieuwe-stijl` met ongecommit ontwerpwerk. Die branch bevat de supabase-commits nog onder andere hashes: vóór het samenvoegen `nieuwe-stijl` bovenop `main` zetten. Nieuwe branches altijd met `--no-track` aanmaken, anders pusht GitHub Desktop naar `main`.

## Security — gecontroleerd op 2026-12-05

De database bevat echte gebruikers (13 bevriende personen, zie `../CLAUDE.md`).

**RLS:** staat aan op alle 14 tabellen. De policies beperken gebruikers tot hun eigen rijen (`auth.uid() = user_id`, bij `users` op `id`). `subscriptions` en `refunds` mogen gebruikers alleen lezen; schrijven gaat via de service role. `affiliates` heeft geen policies en is dus alleen voor de service role.

**Bekende fouten in de werking (geen lek):**
- `App.jsx:128` maakt bij de onboarding vanuit de browser een `subscriptions`-rij aan; RLS blokkeert dat stil. 10 van de 13 gebruikers hebben daardoor geen rij. De app moet met een ontbrekende rij omgaan; aanmaken hoort aan de serverkant (straks RevenueCat).
- De verwijderregels voor `subscriptions`, `seen_tips`, `streaks` en `user_preferences` in `App.jsx` (accountverwijdering) en `SettingsTab.jsx` worden door RLS geblokkeerd. Dat is onschadelijk zolang `bright-worker` het inlogaccount verwijdert (de cascade ruimt dan op). Dat doet hij: gecontroleerd op 2026-12-08.

**Edge Functions zonder toegangscontrole (gevonden 2026-12-05, hoogste prioriteit):** `bright-worker` en `send-reminders` draaien met `verify_jwt: false` en controleerden zelf niets.
- `bright-worker` (live versie 18) bevatte een open mailrelay (`send-email`: iedereen kon mailen namens `hello@goddessalert.com`), `get-subscription` (abonnement van een ander opvragen) en `delete-account` (account van een ander verwijderen met alleen het user-id). **Opgelost:** de aangepaste versie uit `supabase/functions/bright-worker/index.ts` (zie de kop van dat bestand) is op 2026-12-05 gedeployed als versie 19. Gecontroleerd: zonder inlogsessie geven alle acties 401, ook met de anon key, en een valse Stripe-handtekening geeft 400. Nog niet getest: een echte checkout en een echte webhook. **Account-verwijdering getest op 2026-12-08** (testaccount via Settings): `bright-worker` gaf 200, het inlogaccount is weg en er bleven geen rijen achter in de gebruikerstabellen. `verify_jwt` moet uit blijven vanwege de Stripe-webhook; dat staat vast in `supabase/config.toml`.

**Deployen vanuit de repo** (Supabase CLI via npx, geen Docker nodig; inloggen eenmalig in de eigen Terminal-app met `npx supabase login`, niet via `!` in Claude Code):
`npx supabase functions deploy <naam> --remote=bcsyjkbhimsvbzufczyu --use-api` (voor `bright-worker` plus `--no-verify-jwt`). Altijd een functienaam opgeven en **nooit `--prune`**: dat verwijdert alle functies die niet in de repo staan.
- **Opgelost — functies die pg_cron aanroept** (`send-reminders`, `send-stats`, `send-onboarding`): ze weigeren sinds 2026-12-05 elke aanroep zonder de cron-sleutel (401), ook met de anon key. Gedeelde controle in `supabase/functions/_shared/cron-auth.ts`; `verify_jwt` uit (in `config.toml`). De jobs halen de sleutel bij elke aanroep uit **Supabase Vault** (`cron_secret`); de functies kennen alleen de SHA-256-hash (secret `CRON_SECRET_SHA256`). Sleutel vervangen: `supabase/schema/README.md`.
  - Job 7 `send-stats-twice-daily` (09:00/21:00 UTC), job 8 `send-reminders-every-minute` (elke minuut, nodig voor de minuutvergelijking), job 9 `send-onboarding-daily` (sinds 2026-12-05 alleen 09:00 UTC; was elke minuut).
  - Er staat geen `service_role`-sleutel meer in `cron.job`. Wel stond hij daar van april tot 2026-12-05 in platte tekst → wordt onbruikbaar met de sleutelwissel (zie hieronder).
  - Onderbreking op 2026-12-05 tussen 15:39 en 15:43 UTC (job 8 had de sleutel nog niet); er stond in dat venster niets gepland.
- **Vercel-cron verwijderd** (2026-12-05): `vercel.json`, `api/cron.js` en `CRON_SECRET` in Vercel zijn weg. Vóór die datum riepen Vercel en job 8 de functie om 06:00 UTC allebei aan; dat kan dubbele tip- en weekmails hebben veroorzaakt (niet gecontroleerd).
- **Andere pg_cron-jobs** (zie `supabase/schema/public.sql`): job 10 `apply-retention-policy` om 03:00 UTC (bewaartermijn, zie hieronder).
- **Sleutelwissel — deadline: de oude sleutels (`anon`, `service_role`) werken volgens Supabase tot eind 2026.** Daarna stopt de app als hij ze nog gebruikt. De wissel logt **niemand** uit (dat doet alleen het vervangen van het JWT-geheim, een aparte stap) en het uitschakelen van de oude sleutels is met één klik terug te draaien. De nieuwe sleutels bestaan al (`default`); Edge Functions krijgen ze automatisch via `SUPABASE_SECRET_KEYS`.
  - **A (klaar, branch `sleutelwissel`):** alle functies via `supabase/functions/_shared/admin-client.ts` (geheime sleutel, geen terugval op de oude); `get-tips` en `send-welcome` `verify_jwt = false` (ze controleren de sessie zelf); app gebruikt de publieke sleutel `sb_publishable_…` in `src/supabase.js`. Getest: de gateway accepteert die sleutel zoals supabase-js hem stuurt (anon krijgt 42501, zoals bedoeld).
  - **B (live, per stap akkoord):** 1. functies deployen (eerst `unsubscribe`, `send-stats`, `send-onboarding`; dan `get-tips`, `send-welcome`; dan `bright-worker`; als laatste `send-reminders`), na elke stap logs. 2. App live, testen (inloggen, tip, instelling opslaan). 3. Supabase-sleutels uit de Vercel-omgevingsvariabelen halen (niet gebruikt). 4. Enkele dagen logs volgen, incl. de check-in-run van maandag. 5. Founder schakelt de oude sleutels uit (Settings → API Keys) en test. Daarmee is ook de in `cron.job` gelekte `service_role`-sleutel onbruikbaar.
  - **Stand 2026-12-09: B klaar.** Stappen 1-2 live (functies op `sb_secret_`, app op `sb_publishable_`); 24 uur logs zonder één verzoek met een oude sleutel; oude sleutels uitgeschakeld door de founder (Settings → API Keys → Legacy). Getest: oude anon-sleutel als apikey → 401, nieuwe publieke sleutel → 200, `send-reminders` elke minuut 200. Stap 3 (Supabase-variabelen uit Vercel, incl. `POSTGRES_*` met het databasewachtwoord) staat nog open.
  - **C klaar (2026-12-09):** gebruikerssessies waren al ES256 (nieuwe ondertekeningssleutel, kid `3fe006c5…`); het oude HS256-geheim is door de founder ingetrokken (Settings → JWT Keys → Revoke). JWKS bevat alleen nog de ES256-sleutel. Na het intrekken: functies elke minuut 200, auth 200, geen onverklaarde 401's. Correctie op een eerdere aanname: de gateway weigert de oude anon/service_role-JWT's ook als `Authorization: Bearer` ("Legacy API keys are disabled"); het intrekken van het geheim voorkomt daarnaast dat iemand met dat geheim nieuwe tokens maakt. **De sleutelwissel is hiermee afgerond.** Vercel bevatte alleen de oude publieke sleutel (zie Infra); databasewachtwoord hoeft niet vervangen te worden.
  - **GoddessGrounded heeft dezelfde deadline** (eigen project, eigen oude sleutels): nog niet bekeken.
- Let op: `supabase secrets set/unset` verhoogt het versienummer van álle functies, ook als hun code niet verandert. De MCP-koppeling mag geen Vault gebruiken; `npx supabase db query --remote=bcsyjkbhimsvbzufczyu` (als `postgres`) wel.
- **Opgelost — `get-tips`** (2026-12-05): nam de `userId` uit de body en werkte met de service role; met de anon key kon iedereen de tipgegevens van een ander opvragen (zwakste categorie, streak-niveau) en diens `seen_tips` wissen. Nu komt de gebruiker uit het inlogtoken via de gedeelde controle `supabase/functions/_shared/user-auth.ts` (`getSessionUser`), en gaat `submitted_by` niet meer mee. Getest: zonder sleutel en met anon key 401. Nog niet getest met een echte inlogsessie (app openen en kijken of de tip verschijnt). Nieuwe app-functies: altijd `getSessionUser`, nooit een id uit de body.
- **Opgelost — `send-welcome`** (2026-12-05): stuurde de welkomstmail naar elk adres uit de body; met de anon key een open mailroute vanaf hello@. Nu alleen naar het adres van de ingelogde gebruiker (`getSessionUser`). Getest: zonder sleutel en met anon key 401; nog niet met een echte nieuwe aanmelding.
- **Verwijderd — `hyper-worker` en `rapid-function`** (2026-12-05): twee identieke, ongebruikte kopieën van een vroege `bright-worker` met een volledig open mailrelay (vrije ontvanger, onderwerp en HTML vanaf hello@) en open Stripe-checkout. Live en uit de repo verwijderd (code nog in git, commit `8c334ba`). Of ze ooit misbruikt zijn, is niet te zien in de Supabase-logs; controle via het Resend-dashboard (verzonden mails sinds april) ligt bij de founder.
- **Regel voor elke functie:** `verify_jwt` laat ook de publieke anon key door en is dus geen toegangscontrole. App-functies gebruiken `getSessionUser`, cron-functies `rejectUnlessCron`, en nooit een id of e-mailadres uit de body.

**Opgelost op 2026-12-05** (details in de git-geschiedenis en `supabase/schema/changes/`):
- Check-in-mails gingen bij 8 van de 10 gebruikers nooit uit (`'monday'` vs `'mon'`). `send-reminders` vergelijkt nu op drie letters; data en standaardwaarde zijn `'mon'`; `App.jsx` gebruikt `"mon"` (live met `nieuwe-stijl`).
- Bewaartermijn: één functie `apply_retention_policy()` + job 10 (03:00 UTC) verwijdert gebruiksgegevens ouder dan 2 jaar; vervangt drie kapotte/nutteloze opruimfuncties. Niet via de API aan te roepen.
- Dataminimalisatie: 16 ongebruikte, lege kolommen verwijderd uit `users` (o.a. `age`, `cultural_background`, dubbele instellingen, zelf te wijzigen `subscription_status`/`trial_ends_at`) en `partners` (o.a. `cultural_background`, `hobbies`, `preferences`). `users` bevat nu alleen `id`, `email`, `created_at` + de `partner_app_*`-voorbereiding; `partners` alleen `name` en `birthday`. Instellingen staan alleen in `user_preferences`. Nieuwe persoonsgegevens alleen toevoegen als een functie ze nu echt gebruikt.
- Tips alleen nog leesbaar voor ingelogde gebruikers (policy `to authenticated`); de lege kolom `submitted_by` is weg. De duimpjes-tellers (`thumbs_up/down`) worden door de app bijgewerkt maar door RLS stil geblokkeerd (bewust: anders kan iedereen ze op elke waarde zetten); de echte beoordelingen staan in `tip_ratings`. Bij het herontwerp: de tellerregels uit `App.jsx` halen of tellen via `tip_ratings`.
- **Mails opt-in en afmeldbaar.** Weekmails (check-in + samenvatting, `notify_email`) staan voor nieuwe gebruikers standaard uit (database en `App.jsx`); bestaande gebruikers hielden hun instelling (besluit founder). Reden: discretie, een mail met "GoddessAlert" in het onderwerp kan de app verraden. Elke optionele mail (check-in, samenvatting, dagelijkse tip, onboarding dag 2/3) heeft een ondertekende afmeldlink plus `List-Unsubscribe`-headers: module `supabase/functions/_shared/unsubscribe.ts`, functie `unsubscribe` (`verify_jwt = false`, HMAC-controle met secret `UNSUBSCRIBE_SECRET`; vervangen maakt alle oude links ongeldig). Een klik meldt direct af (ook bij een linkscanner; veilige kant op). To-do- en gebeurtenis-reminders hebben geen afmeldlink (zelf aangemaakt, verwijderen in de app). Nieuwe mails: altijd `unsubscribeLink()` gebruiken.
- Indexen: 12 nieuwe indexen (`user_id` op alle tabellen, plus sorteerkolommen en de overige foreign keys); geen enkele foreign key meer zonder index (`supabase/schema/changes/2026-12-05_indexen.sql`).
- Eerste migratie `20261205170038_rls_policies_efficienter`: 17 policies met `(select auth.uid())` (zelfde betekenis, per query i.p.v. per rij berekend) en de 2 nutteloze "Service role can write …"-policies weg (service_role slaat RLS over). Performance Advisor: geen waarschuwingen meer; "unused index" bij de nieuwe indexen is normaal zolang de tabellen klein zijn — niet weghalen.
- Migratie `20261205193459_anon_rechten_intrekken`: `anon` heeft geen rechten meer op tabellen, sequences of functies in `public` (de anon key krijgt overal `permission denied`); `authenticated` houdt alleen `SELECT/INSERT/UPDATE/DELETE` (geen `TRUNCATE`, dat RLS negeert). Ook de standaardrechten voor nieuwe objecten (aangemaakt door `postgres`) zijn zo gezet. **Gevolg voor nieuwe functies die de app via `rpc` aanroept:** expliciet `grant execute on function … to authenticated` in de eigen migratie. Een nieuwe tabel die zonder login leesbaar moet zijn, heeft een expliciete `grant select … to anon` nodig (en een policy).
- `send-invite` tijdelijk live verwijderd (code blijft in `supabase/functions/send-invite/`, gemarkeerd als niet live). Het uitnodigingsformulier op de landingspagina werkte toch al niet (401: de pagina stuurt geen sleutel mee), maar de functie was wél te misbruiken met de publieke anon key. **Moet terugkomen**, zie hieronder.

**send-invite: eisen voor de nieuwe versie** (besluit founder 2026-12-05: de functie komt terug zodra de upgrade klaar is, en moet dan goed werken):
- **Doel:** iemand anoniem op het bestaan van GoddessAlert kunnen wijzen. De identiteit van de afzender wordt nooit opgeslagen of getoond.
- **Geen misbruik:** botbescherming die server-side wordt gecontroleerd (bijv. Cloudflare Turnstile, privacyvriendelijk); rate limit in de database in plaats van in het geheugen: per afzender (gehasht IP, per uur) én **per ontvanger** (bijv. max. 1 uitnodiging per adres per 30 dagen). Dat laatste voorkomt ook dat iemand een ander bestookt.
- **Afmelden:** elke uitnodiging bevat een link "stuur mij dit nooit meer" (bouw voort op `_shared/unsubscribe.ts`); dat adres komt (gehasht) op een blokkeerlijst die altijd wordt gecontroleerd.
- **Dataminimalisatie:** e-mailadressen alleen als gezouten hash opslaan, alleen voor rate limit en blokkeerlijst; rate-limitgegevens na 30 dagen weg (via `apply_retention_policy()`).
- **Vaste inhoud**, geen vrije tekst van de afzender (zo houden). Template in de nieuwe navy-stijl.
- **Geen meldingsmail per uitnodiging** naar hello@ (verdubbelt volume bij misbruik); aantallen in `send-stats` opnemen.
- **Landingspagina:** `verify_jwt = false` met eigen controle (Turnstile-token), CORS alleen voor `goddessalert.com`.
- **Juridisch toetsen (founder):** spamregels Telecommunicatiewet art. 11.7 / ACM-beleid over tell-a-friend, omdat het bedrijf de mail verstuurt aan iemand zonder toestemming.
- **Privacytekst op de landingspagina aanpassen:** die belooft nu *"We don't store this address… forget it immediately"*; de nieuwe versie bewaart een hash (rate limit, afmeldlijst). De tekst moet kloppen met wat er echt gebeurt.
- Tot die tijd is het formulier op de landingspagina verborgen met `hidden` op de sectie `<!-- ANONIEME INVITE -->` in `GoddessAlert-landing/index.html` (voorbereid 2026-12-05; door de founder via GitHub door te voeren).

**Openstaand, op volgorde:**
1. **`send-invite` opnieuw bouwen** volgens de eisen hierboven (bij de upgrade).
2. **Volgende migraties:** controleregel op `notify_day` zodra de nieuwe app live is; `pg_net` uit het `public`-schema (vereist opnieuw installeren, cron-jobs even zonder mail; liefst bij de overstap naar Pro).
3. ~~Sleutelwissel vóór eind 2026~~ **Klaar op 2026-12-09** (zie hierboven). GoddessGrounded: project gepauzeerd, wordt bij de relaunch een nieuw project (zie `../GoddessGrounded-app/CLAUDE.md`).
4. **Schaalbaarheid `send-reminders`:** ✅ live als versie 39 (deploy 2026-12-10 21:51 UTC door de founder, in main). Logs: elke minuut 200; eerste tipmail-run 2026-12-11 06:00 UTC: 3/3 verstuurd, tip vastgelegd, geen fouten. Per minuut alleen rijen die nu aan de beurt kunnen zijn: datumvenster ±1 dag plus 96 kandidaat-tijden (tijdzones wijken een veelvoud van 15 min af van UTC; getest over een heel jaar in 8 tijdzones). Gebeurtenissen één keer per uur (UTC-minuut 0), tip en weeksamenvatting alleen om 06:00 UTC, met één query per tabel in plaats van per gebruiker. Ook opgelost: gebeurtenissen gebruikten de tijdzone alleen van gebruikers met een open to-do. Vergeleken met de oude versie in een simulatie van 36 uur (30 gebruikers): dezelfde mails en eindstand, ~30× minder opgehaalde rijen. **Volgende grens:** mails gaan één voor één; bij enkele honderden tipmails om 06:00 kan de functie zijn tijdslimiet raken → dan Resend batch-API (100 per aanroep).

5. **Tips waren op (gezien 2026-12-11):** alle 3 gebruikers met de tipmail hadden alle 75 tips gezien. ✅ **60 nieuwe tips live (2026-12-11)**, migratie `20261211090000_nieuwe_tips`, lijst en uitgangspunten in `docs/tips/2026-12-nieuwe-tips.md`; nu 135 actief, waarvan 58 niveau 1. Uitgangspunten founder: geen overhoring, geen aanname van samenwonen, nooit controle, en bij spanning/conflict altijd voorzichtig en invoelend (rustig moment, "gently"). Bij ~1 tip per dag zijn ook deze op termijn op: het wekelijkse thema (`../CLAUDE.md`) blijft de structurele oplossing.

6. **Her reactions op meer plekken (besluit founder 2026-12-12, branch `haar-reacties`).** Tabel `partner_reactions` (migratie `20261212120000_haar_reacties`; bron tip/reminder/event, reactie 0 = not sure … 3 = loved it, één per bron en dag, RLS eigen rijen, bewaartermijn 2 jaar). Vragen: To-do direct na afvinken (met "Not about her"), tip en gebeurtenis **de dag erna** op Home (`ReactionPrompt.jsx`, hooguit één per dag, nooit pop-up). **Telt niet meer mee in de Attention score**; Progress toont de laatste 30 dagen neutraal (Premium). Kolom `reminders.partner_reaction` wordt niet meer geschreven; later weghalen. Herstel-tips (6) herschreven voor "Missed the mark" en aangezet met `tip_type = 'repair'`; `get-tips` en `send-reminders` kiezen alleen `tip_type = 'daily'`. **Volgorde live:** eerst beide functies deployen, dan de migratie, dan de app. To-do-tab nodigt uit tot relatiegerichte taken ("Things for her, or for the two of you").

7. **Weekthema's, frequentie en "Plan it" (besluiten founder 2026-12-05/12).** ✅ **Live 2026-12-12** (app in main; migraties `20261213090000` + `20261213100000`; `get-tips` v18, `send-reminders` v41; logs zonder fouten). Nog te controleren: eerste maandagmail "This week's focus" (2026-12-14 06:00 UTC). Migratie `20261213090000_weekthemas`: `weekly_themes` (6 gebieden × 4 weken, tekst in `docs/weekthema/`), `weekly_progress` (privé; alleen aan te maken via `ensure_week`, app via `my_week()`), `reminders.tip_id`/`weekly_progress_id` (trigger: alleen eigen week), `user_preferences.tip_frequency` (leeg = every day + eenmalige intro `WhatsNew.jsx`). Eerst kiezen: I'm in / Lighter version / Not this week (`accepted_at`, `skipped_at`; besluit founder 2026-12-12), daarna bolletjes en "Set a reminder" (zo heet "Plan it" in de app). Rotatie: laagste gebieden eerst, groeigebied 2× per 7 weken. Frequentiedagen in `supabase/functions/_shared/frequency.ts` (three_weekly ma/wo/vr, weekly do, biweekly do even weken). Maandag-tipmail "This week's focus". Afvinken van een ingeplande To-do telt mee (tip = `tip_ratings` up; challenge = +1). Ingeplande items tellen niet mee voor de gratis limiet; daarom hooguit zoveel open herinneringen als nog nodig (challenge: doel − gedaan; reflectief en tip: 1). Net als de gratis limiet zelf alleen in de app afgedwongen: bij fase 5 (abonnementen) beide in de database vastleggen. **Volgorde live:** migratie (los te zetten, oude app merkt niets) → preview testen → app naar main → `get-tips` en `send-reminders` deployen (vóór maandag 06:00 UTC, anders krijgen tipmail-gebruikers de weekmail zonder dat de app het thema toont).

**Mee te nemen in het herontwerp (`nieuwe-stijl`):**
- ~~Onboarding: keuze voor de weekmails~~ **Klaar op `release-1`:** laatste onboardingstap "A weekly email?" (standaard "No emails"), opgeslagen in `user_preferences.notify_email`; vermeldt afzender "GA" en dat het afzendadres goddessalert.com bevat.
- ~~Discrete onderwerpregels en neutrale afzendernaam~~ **Klaar en live (2026-12-05):** alle mails via `supabase/functions/_shared/mail.ts` (navy-stijl, afzender "GA", neutrale onderwerpen en preheader; "GoddessAlert" alleen bij betaalmails). **Nieuwe mails altijd via deze module**, gebruikerstekst altijd door `escapeHtml`, nooit eigen tekst of namen in het onderwerp.
- **Open:** de mail "payment failed" wees naar een Stripe-testportaal; nu verwijst hij naar billing@. Een echt klantportaal (Stripe Customer Portal) instellen, of bij RevenueCat beheren via de App Store/Play Store.
- ~~Duimpjes-tellerregels uit `App.jsx` halen~~ **Klaar op `release-1`:** beoordelingen alleen nog in `tip_ratings`.
- **The Code: geen tab, geen paasei (besluit founder 2026-12-05).** Een tip of challenge kan een Romeins cijfer (I–VII, Source Serif) tonen dat naar dat principe in The Code linkt; zo ontdekt de gebruiker The Code via wat hij al doet. **Optioneel:** niet elke tip hoeft bij een principe te horen; zonder koppeling toont de tip geen cijfer, en dat is prima. Alle zeven blijven te lezen via een vaste, rustige plek op Progress. Tabbalk: Home · Dates · Her · Progress · Settings (ontwerp-canvas bijgewerkt). Datamodel: `tips.code_principle` (1–7 of leeg). Tot release 2 blijft het bestaande linkje onderaan Settings/Progress staan.

**Bewust uitgesteld tot de relaunch:** lekwachtwoord-bescherming (alleen op Pro) en strengere wachtwoordeisen, omdat bestaande gebruikers anders mogelijk hun wachtwoord moeten wijzigen. De Advisor blijft dit tot die tijd melden.

## Bekende afwijking t.o.v. eerdere chatgeschiedenis

Een oudere sessie noemde App.jsx als ~2400 regels en drong aan op component-splitting vóór v1.5. Huidige werkelijke lengte: 982 regels. Niet blind vertrouwen op regel-aantallen/urgentie-claims uit oude sessies zonder ze tegen de actuele repo te checken.

## Roadmap naar iOS en Android (vastgesteld 2026-12-05)

Leidend voor de volgorde van het werk. Redenering achter Capacitor/IAP: `../CLAUDE.md`. Uitgangspunt: alle beveiliging zit aan de serverkant, omdat een app in de store niet snel te repareren is (review, gebruikers die niet bijwerken) en de anon key uit de app te halen is.

**Fase 0 — backend op orde.** ✅ Klaar 2026-12-05 (zie Security): functies beveiligd, `anon` zonder rechten, dataminimalisatie, migraties.

**Fase 1 — nieuwe stijl afronden en live (web).** ✅ Live sinds 2026-12-08 (`release-1b` + To-do verwijderen, uitlogknop, onboarding-dubbelklik; Terms/Privacy op de landingspagina via `legal.css`). Getest door de founder op productie. Nog open: de landingspagina zelf (`index.html`) staat nog in de oude donkere stijl.
- Het ontwerpwerk staat op branch `release-1` (de oude map `GoddessAlert-app` op `nieuwe-stijl` is alleen nog reservekopie). Mee te nemen: zie "Mee te nemen in het herontwerp" hierboven.
- Vóór samenvoegen: `release-1` bovenop `main` zetten (bevat de mailcommits nog onder andere hashes; die vallen bij het rebasen weg).
- De sleutelwissel gaat los van deze fase en eerder live, vanwege de deadline van eind 2026 (zie "Sleutelwissel" onder Security).

**Fase 2 — fundament voor de relaunch.**
- Supabase Pro (geen auto-pauze, dagelijkse back-ups) en daarna lekwachtwoord-bescherming aan.
- `send-reminders` efficiënter (zie Openstaand, punt 4).
- ✅ **Inloggen met een 6-cijferige e-mailcode** (besluit founder 2026-12-06, live 2026-12-10). `src/components/LoginScreen.jsx` (`signInWithOtp` + `verifyOtp` type `email`, `CODE_LENGTH` 6, nieuwe code na 60 s). Mailsjabloon `supabase/templates/login-code.html` staat in Supabase bij **Magic Link** én **Confirm signup**, onderwerp `Your sign-in code`; geen link, geen merknaam. SMTP via Resend, afzender `GA <noreply@goddessalert.com>`, Email OTP Length 6. Overstap zonder onderbreking gedaan in drie stappen (sjabloon met code + link → app live → link eruit). Getest door de founder: inloggen met code en melding bij een verkeerde code. Nog niet getest: een nieuw account aanmaken met de code.
- AVG-documentatie (founder): privacyverklaring, verwerkingsregister, verwerkersovereenkomsten (Supabase, Resend, Vercel, Stripe, RevenueCat). Claude levert de technische kant (welke gegevens waar, bewaartermijnen).

**Fase 3 — inpakken met Capacitor.**
- iOS- en Android-project rond dezelfde React-code, geen herschrijving.
- Inloggen: met de e-mailcode uit fase 2 is er geen app-link (deep link) nodig.
- Account verwijderen in de app is verplicht bij Apple: `bright-worker` `delete-account` werkt (getest 2026-12-08).

**Fase 4 — pushmeldingen.**
- Tabel voor apparaat-tokens (RLS, eigen rijen; verwijderen bij uitloggen/account weg); `send-reminders` stuurt push, mail blijft optioneel.
- Discretie: meldingen verschijnen op het vergrendelscherm. Standaard neutrale tekst zonder inhoud ("You have a reminder"); inhoud pas in de app. Volgt uit de premisse "his app only".
- Toestemming vragen op een logisch moment (bijv. na de eerste reminder), niet bij de eerste start.

**Fase 5 — abonnementen via RevenueCat.**
- Producten in App Store Connect en Google Play; 7 dagen proef als introductieaanbod van de store.
- RevenueCat-webhook → nieuwe Edge Function (eigen controle, zie de regel voor functies) → `subscriptions`. Lost ook op dat de app nu zelf (tevergeefs) een `subscriptions`-rij probeert te maken.
- Stripe blijft voorlopig voor het web; later uitfaseren.

**Fase 6 — indienen bij de stores.**
- Ontwikkelaarsaccounts: Apple €99/jaar, Google $25 eenmalig.
- **Besluit founder, nu al nemen (langste doorlooptijd):** persoonlijk account (eigen naam zichtbaar als verkoper) of bedrijfsaccount (rechtspersoon + D-U-N-S-nummer, enkele weken). Hangt samen met de Stichting/ANBI-plannen.
- Privacylabels (Apple) en Data safety (Google) invullen op basis van de huidige, geminimaliseerde gegevens.
- Bètatest via TestFlight / interne test met de bestaande gebruikers, daarna review.

Los van de fases: `send-invite` komt terug bij de upgrade (eisen: zie Security).
