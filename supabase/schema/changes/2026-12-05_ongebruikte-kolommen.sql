-- Ongebruikte kolommen verwijderen uit users en partners (2026-12-05).
--
-- Vastlegging van een handmatige wijziging (zie ../README.md); niet automatisch uitgevoerd.
-- Akkoord van de founder: 2026-12-05.
--
-- Waarom:
-- - Privacy/dataminimalisatie: velden voor gevoelige gegevens over gebruikers en hun
--   partners (derden zonder eigen toestemming) die de app nergens gebruikt.
-- - Eén bron voor instellingen: user_preferences (notify_*) i.p.v. ook users (notification_*,
--   checkin_*).
-- - users.subscription_status/trial_ends_at waren door de gebruiker zelf te wijzigen; de
--   echte abonnementsstatus staat in subscriptions (alleen te schrijven door de service role).
--
-- Gecontroleerd vóór uitvoering: geen enkele kolom bevat ingevulde gegevens, alleen
-- standaardwaarden. De controle hieronder breekt de transactie af als dat niet meer klopt.
--
-- Bewust behouden: users.partner_app_user_id, partner_app_consent, partner_app_consent_at
-- (voorbereiding op de bridge met GoddessGrounded, zie ../../../CLAUDE.md).

begin;

do $guard$
declare
  afwijkend bigint;
begin
  select count(*) into afwijkend from public.users
   where age is not null or cultural_background is not null or education_level is not null
      or hobbies is not null or trial_ends_at is not null
      or language is distinct from 'nl'
      or notification_email is distinct from true
      or notification_push is distinct from false
      or checkin_day is distinct from 'monday'
      or checkin_time is distinct from '09:00'
      or subscription_status is distinct from 'trial';
  if afwijkend > 0 then
    raise exception 'users: % rij(en) met ingevulde gegevens; niets verwijderd', afwijkend;
  end if;

  select count(*) into afwijkend from public.partners
   where cultural_background is not null or hobbies is not null or preferences is not null
      or relationship_since is not null
      or relation_type is distinct from 'partner';
  if afwijkend > 0 then
    raise exception 'partners: % rij(en) met ingevulde gegevens; niets verwijderd', afwijkend;
  end if;
end
$guard$;

alter table public.users
  drop column age,
  drop column cultural_background,
  drop column education_level,
  drop column hobbies,
  drop column language,
  drop column notification_email,
  drop column notification_push,
  drop column checkin_day,
  drop column checkin_time,
  drop column subscription_status,
  drop column trial_ends_at;

alter table public.partners
  drop column cultural_background,
  drop column hobbies,
  drop column preferences,
  drop column relationship_since,
  drop column relation_type;

commit;
