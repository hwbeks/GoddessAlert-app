# Databaseschema — momentopname

`public.sql` is een **momentopname** van wat er live in Supabase staat (project `bcsyjkbhimsvbzufczyu`): tabellen, constraints, RLS-policies, functies, rechten en pg_cron-jobs. Geen data.

- **Dit is geen migratie.** Niets hier wordt automatisch uitgevoerd. Het is de referentie om wijzigingen tegen te toetsen.
- **Tokens zijn verwijderd** uit de cron-jobs. Zet nooit sleutels of tokens in dit bestand.
- Opgehaald via de systeemcatalogus met alleen-lezen-queries, omdat `supabase db dump` Docker nodig heeft. Dat staat niet op deze Mac.

## Handmatige wijzigingen (`changes/`)

Zolang er geen migraties zijn, staat elke wijziging die met de hand in de live database is uitgevoerd als SQL-bestand in `changes/` (datum + onderwerp), met uitleg waarom. Die bestanden worden niet automatisch uitgevoerd. Ze worden onderdeel van de basismigratie zodra die er is. Na elke wijziging: `public.sql` opnieuw maken (zie onder).

Eerdere wijzigingen van 2026-12-05 die niet in `changes/` staan (de cron-jobs naar Vault, standaardwaarde `notify_day`) zijn zichtbaar in de git-geschiedenis van `public.sql`.

## Volgende stap: echte migraties

Het doel is dat elke schemawijziging als migratie in `supabase/migrations/` staat. Daarvoor is nodig:

1. Een basismigratie (`<timestamp>_baseline.sql`) op basis van deze momentopname.
2. Die basismigratie in de database als "al uitgevoerd" markeren (`supabase migration repair --status applied <timestamp>`). Dit is een wijziging in de live database (alleen de migratiegeschiedenis), dus alleen met akkoord.
3. Pas daarna nieuwe migraties toevoegen.

Zolang stap 2 niet gedaan is: **geen bestanden in `supabase/migrations/` zetten.** De Supabase-GitHub-koppeling kan die bij een push naar `main` op productie proberen uit te voeren.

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
