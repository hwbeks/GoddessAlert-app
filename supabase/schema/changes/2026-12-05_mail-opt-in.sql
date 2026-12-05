-- Weekmails (check-in + samenvatting) voortaan opt-in voor nieuwe gebruikers (2026-12-05).
--
-- Vastlegging van een handmatige wijziging (zie ../README.md); niet automatisch uitgevoerd.
-- Besluit founder 2026-12-05: nieuwe gebruikers standaard uit; bestaande gebruikers houden
-- hun huidige instelling (niet stil afmelden). Elke optionele mail heeft sinds vandaag een
-- afmeldlink (supabase/functions/_shared/unsubscribe.ts).
--
-- Waarom: discretie. Een mail met "GoddessAlert" in het onderwerp kan het bestaan van de app
-- verraden (gedeelde inbox, meldingen op een vergrendelscherm). Alleen wie daar bewust voor
-- kiest, krijgt ze. notify_tip_email stond al standaard uit.
--
-- Let op: de app zet bij het opslaan van instellingen zijn eigen beginwaarde; die staat in
-- App.jsx (branch nieuwe-stijl) ook op false.

alter table public.user_preferences alter column notify_email set default false;
