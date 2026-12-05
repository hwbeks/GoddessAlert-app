import json, sys
src, dst = sys.argv[1], sys.argv[2]
row = json.load(open(src))["rows"][0]
header = """-- GoddessAlert — momentopname van het databaseschema (alleen structuur, geen data)
-- Project: bcsyjkbhimsvbzufczyu · opgehaald: 2026-12-05 via systeemcatalogus (read-only)
--
-- LET OP: dit is GEEN migratie en wordt nergens automatisch uitgevoerd.
-- Het is de referentie voor wat er live staat. Zie supabase/schema/README.md.
-- Opnieuw maken: zie dezelfde README.
"""
sections = [
    ("Extensies", "extensions"),
    ("Tabellen, constraints, indexen en RLS", "tables"),
    ("RLS-policies", "policies"),
    ("Functies (public)", "functions"),
    ("Triggers (public + auth.users)", "triggers"),
    ("Rechten van anon/authenticated per tabel", "grants"),
    ("pg_cron-jobs (tokens verwijderd)", "cron_jobs"),
]
out = [header]
for title, key in sections:
    out.append(f"\n-- {'=' * 70}\n-- {title}\n-- {'=' * 70}\n\n{row.get(key) or '-- (geen)'}\n")
open(dst, "w").write("".join(out).replace("\r\n", "\n").replace("\r", "\n"))
