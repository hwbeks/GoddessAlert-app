-- Bewaartermijn: één functie en één job in plaats van drie (2026-12-05).
--
-- Dit bestand is een vastlegging van een wijziging die met de hand is uitgevoerd
-- (er zijn nog geen migraties, zie ../README.md). Het wordt niet automatisch uitgevoerd.
--
-- Waarom:
-- - anonymize_old_usage_data() zette user_id op een nul-UUID; dat faalt op de foreign
--   key naar users zodra er data ouder dan 2 jaar is, en is geen echte anonimisering.
-- - cleanup_old_data() sloeg reminders over die send-reminders op done zet zonder
--   completed_at.
-- - cleanup_deleted_accounts() deed niets: public.users verdwijnt al via de cascade
--   vanaf auth.users.
-- - Alle drie waren via de API aan te roepen door anon/authenticated en hadden geen
--   vaste search_path (Security Advisor).
--
-- Beleid: individuele gebruiksgegevens ouder dan 2 jaar worden verwijderd.
-- Accountgegevens (events, partners, voorkeuren) blijven zolang het account bestaat
-- en verdwijnen bij verwijdering van het account via de cascade.

begin;

create or replace function public.apply_retention_policy()
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  grens timestamptz := now() - interval '2 years';
begin
  delete from public.health_scores where recorded_at < grens;
  delete from public.tip_ratings   where created_at  < grens;
  delete from public.seen_tips     where seen_at     < grens;
  -- Afgeronde reminders; send-reminders vult completed_at niet, val dan terug op de datum.
  delete from public.reminders
   where done
     and coalesce(completed_at, "date"::timestamptz) < grens;
end;
$function$;

comment on function public.apply_retention_policy() is
  'Verwijdert gebruiksgegevens ouder dan 2 jaar. Alleen voor pg_cron (job apply-retention-policy, 03:00 UTC).';

-- Niet via de API aan te roepen; alleen postgres (pg_cron) mag dit uitvoeren.
revoke execute on function public.apply_retention_policy() from public, anon, authenticated, service_role;

-- Oude jobs en functies weg.
select cron.unschedule('cleanup-deleted-accounts');
select cron.unschedule('anonymize-old-usage-data');
select cron.unschedule('cleanup-old-data');
drop function public.cleanup_deleted_accounts();
drop function public.anonymize_old_usage_data();
drop function public.cleanup_old_data();

select cron.schedule('apply-retention-policy', '0 3 * * *', $job$select public.apply_retention_policy()$job$);

commit;
