# Databaseschema — momentopname

`public.sql` is een **momentopname** van wat er live in Supabase staat (project `bcsyjkbhimsvbzufczyu`): tabellen, constraints, RLS-policies, functies, rechten en pg_cron-jobs. Geen data.

- **Dit is geen migratie.** Niets hier wordt automatisch uitgevoerd. Het is de referentie om wijzigingen tegen te toetsen.
- **Tokens zijn verwijderd** uit de cron-jobs. Zet nooit sleutels of tokens in dit bestand.
- Opgehaald via de systeemcatalogus met alleen-lezen-queries, omdat `supabase db dump` Docker nodig heeft. Dat staat niet op deze Mac.

## Volgende stap: echte migraties

Het doel is dat elke schemawijziging als migratie in `supabase/migrations/` staat. Daarvoor is nodig:

1. Een basismigratie (`<timestamp>_baseline.sql`) op basis van deze momentopname.
2. Die basismigratie in de database als "al uitgevoerd" markeren (`supabase migration repair --status applied <timestamp>`). Dit is een wijziging in de live database (alleen de migratiegeschiedenis), dus alleen met akkoord.
3. Pas daarna nieuwe migraties toevoegen.

Zolang stap 2 niet gedaan is: **geen bestanden in `supabase/migrations/` zetten.** De Supabase-GitHub-koppeling kan die bij een push naar `main` op productie proberen uit te voeren.

## Opnieuw maken

Zonder Docker, vanuit de map van de app (twee stappen, alleen lezen):

```
npx supabase db query --remote=bcsyjkbhimsvbzufczyu --read-only --output-format json \
  -f supabase/schema/tools/catalog-snapshot.sql > /tmp/snapshot.json
python3 -I supabase/schema/tools/write_schema.py /tmp/snapshot.json supabase/schema/public.sql
rm /tmp/snapshot.json
```

Controleer daarna met `git diff supabase/schema/public.sql` wat er live veranderd is, en dat er geen token in staat (`grep eyJ supabase/schema/public.sql` moet leeg zijn).
