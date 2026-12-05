-- Tips alleen leesbaar voor ingelogde gebruikers; submitted_by weg (2026-12-05).
--
-- Vastlegging van een handmatige wijziging (zie ../README.md); niet automatisch uitgevoerd.
--
-- Waarom:
-- - De policy gold voor `public`: iedereen met de publieke anon key kon alle actieve tips
--   lezen, inclusief submitted_by (gebruikers-id van de inzender).
-- - submitted_by is bij alle tips leeg en wordt nergens gebruikt (dataminimalisatie).
--
-- Wie leest tips: de app als ingelogde gebruiker (App.jsx, repair-tips), get-tips en
-- send-reminders met de service role (niet geraakt door RLS). Niets leest ze anoniem.
--
-- Niet veranderd: de app probeert thumbs_up/thumbs_down bij te werken; RLS blokkeert dat
-- (geen update-policy), bewust zo gelaten. De echte beoordelingen staan in tip_ratings.

begin;

do $guard$
begin
  if exists (select 1 from public.tips where submitted_by is not null) then
    raise exception 'tips.submitted_by bevat gegevens; niets gewijzigd';
  end if;
end
$guard$;

drop policy "Everyone can read active tips" on public.tips;
create policy "Signed-in users can read active tips" on public.tips
  as permissive for select to authenticated
  using (status = 'active');

alter table public.tips drop column submitted_by;

commit;
