# Databaseschema — momentopname

`public.sql` is een **momentopname** van wat er live in Supabase staat (project `bcsyjkbhimsvbzufczyu`): tabellen, constraints, RLS-policies, functies, rechten en pg_cron-jobs. Geen data.

- **Dit is geen migratie.** Niets hier wordt automatisch uitgevoerd. Het is de referentie om wijzigingen tegen te toetsen.
- **Tokens zijn verwijderd** uit de cron-jobs. Zet nooit sleutels of tokens in dit bestand.
- Opgehaald via de systeemcatalogus met alleen-lezen-queries, omdat `supabase db dump` Docker nodig heeft. Dat staat niet op deze Mac.

## Handmatige wijzigingen (`changes/`, archief)

Tot 2026-12-05 stond elke wijziging die met de hand in de live database is uitgevoerd als SQL-bestand in `changes/` (datum + onderwerp), met uitleg waarom. Die bestanden worden niet automatisch uitgevoerd. Ze zitten in de basismigratie; nieuwe wijzigingen gaan als migratie (zie onder).

Eerdere wijzigingen van 2026-12-05 die niet in `changes/` staan (de cron-jobs naar Vault, standaardwaarde `notify_day`) zijn zichtbaar in de git-geschiedenis van `public.sql`.

## Migraties (sinds 2026-12-05)

Elke schemawijziging staat als migratie in `supabase/migrations/`. De basis is `20261205170000_baseline.sql`: de stand van 2026-12-05, live alleen als uitgevoerd gemarkeerd (`migration repair`), nooit op productie uitgevoerd. De bestanden in `changes/` zijn het archief van de handmatige wijzigingen van die dag; ze zitten al in de basismigratie.

Er is geen GitHub-koppeling in Supabase: een push naar GitHub voert niets uit. Een nieuwe migratie:

1. `npx supabase migration new <onderwerp>` (vanuit de map van de app) en de SQL schrijven.
2. Voorleggen aan de founder; pas na akkoord uitvoeren:
   `npx supabase db push --remote=bcsyjkbhimsvbzufczyu` (toont eerst welke migraties nieuw zijn).
3. Controleren: `npx supabase migration list --remote=bcsyjkbhimsvbzufczyu` (lokaal = live), daarna `public.sql` opnieuw maken (zie onder) en het verschil nalezen.
4. Committen en via GitHub Desktop pushen.

Nooit een uitgevoerde migratie achteraf wijzigen; corrigeren met een nieuwe migratie.

## Cron-sleutel vervangen

pg_cron-jobs 7, 8 en 9 roepen Edge Functions aan met de sleutel `cron_secret` uit Supabase Vault. De functies kennen alleen de SHA-256-hash (Edge Function-secret `CRON_SECRET_SHA256`, controle in `supabase/functions/_shared/cron-auth.ts`). Een nieuwe sleutel maken zonder dat hij de database verlaat:

1. In de database (als `postgres`, bijv. `npx supabase db query --remote=bcsyjkbhimsvbzufczyu --yes "<sql>"`):
   `select vault.update_secret(id, new_secret := encode(extensions.gen_random_bytes(32), 'hex')) from vault.secrets where name = 'cron_secret';`
2. De nieuwe hash opvragen:
   `select encode(extensions.digest(decrypted_secret, 'sha256'), 'hex') from vault.decrypted_secrets where name = 'cron_secret';`
3. Direct daarna: `npx supabase secrets set CRON_SECRET_SHA256=<hash> --remote=bcsyjkbhimsvbzufczyu`.

Tussen stap 1 en 3 krijgen de jobs 401; doe het dus snel achter elkaar, en niet rond 09:00 of 21:00 UTC. Controleer daarna de logs van `send-reminders` (elke minuut 200).

## Opnieuw maken

Zonder Docker, vanuit de map van de app (twee stappen, alleen lezen):

```
npx supabase db query --remote=bcsyjkbhimsvbzufczyu --read-only --output-format json \
  -f supabase/schema/tools/catalog-snapshot.sql > /tmp/snapshot.json
python3 -I supabase/schema/tools/write_schema.py /tmp/snapshot.json supabase/schema/public.sql
rm /tmp/snapshot.json
```

Controleer daarna met `git diff supabase/schema/public.sql` wat er live veranderd is, en dat er geen token in staat (`grep eyJ supabase/schema/public.sql` moet leeg zijn).
