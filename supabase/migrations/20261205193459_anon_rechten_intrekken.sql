-- Rechten van anon intrekken; authenticated alleen wat de app nodig heeft (2026-12-05).
--
-- Waarom: anon (iedereen met de publieke anon key, die in de app-bundel staat) had alle
-- rechten op alle tabellen, inclusief TRUNCATE. Alleen RLS hield de gegevens tegen. Eén
-- vergeten of verkeerde policy op een nieuwe tabel zou dan meteen een lek zijn. Nu is er een
-- tweede slot: anon mag op tabellen in public helemaal niets.
--
-- Gecontroleerd vóór deze migratie (2026-12-05):
-- - De app gebruikt pas tabellen na het inloggen (inloggen gaat via de Auth-API, magic link);
--   de schermen met tabellen verschijnen pas met een sessie. Geen rpc/storage/realtime.
-- - Edge Functions gebruiken service_role, pg_cron draait als postgres: niet geraakt.
-- - De landingspagina gebruikt geen tabellen.
--
-- authenticated houdt select/insert/update/delete (RLS beperkt tot eigen rijen), maar verliest
-- TRUNCATE (leegt een tabel zonder RLS!), REFERENCES, TRIGGER en MAINTAIN.
--
-- Ook de standaardrechten voor NIEUWE objecten in public worden aangepast, anders krijgt elke
-- nieuwe tabel of functie weer automatisch alle rechten voor anon. Een nieuwe tabel die
-- authenticated nodig heeft, krijgt dat via de standaard; een nieuwe functie die de app
-- aanroept, krijgt `grant execute ... to authenticated` expliciet in haar eigen migratie.

-- ── Bestaande objecten ──────────────────────────────────────────────────
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

revoke truncate, references, trigger, maintain on all tables in schema public from authenticated;

-- ── Nieuwe objecten (aangemaakt door postgres: migraties, SQL-editor) ───
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;
alter default privileges for role postgres in schema public revoke truncate, references, trigger, maintain on tables from authenticated;
