-- Indexen op foreign keys en veelgebruikte filters (2026-12-05).
--
-- Vastlegging van een handmatige wijziging (zie ../README.md); niet automatisch uitgevoerd.
--
-- Waarom: RLS filtert elke app-query op user_id, en het verwijderen van een account loopt
-- via cascades over deze foreign keys. Zonder index wordt dat bij groei een volledige
-- tabelscan per query. Lost alle 11 "Unindexed foreign keys"-meldingen van de Performance
-- Advisor op. Verandert geen gegevens.
--
-- Nu de tabellen klein zijn (tientallen rijen) gewoon `create index` in één transactie; bij
-- grote tabellen in een migratie `create index concurrently` gebruiken (buiten een transactie).

begin;

-- Per gebruiker, met de kolom waarop de app sorteert of filtert.
create index if not exists assessments_user_id_created_at_idx on public.assessments (user_id, created_at desc);
create index if not exists health_scores_user_id_recorded_at_idx on public.health_scores (user_id, recorded_at);
create index if not exists reminders_user_id_date_idx      on public.reminders (user_id, "date");
create index if not exists events_user_id_idx             on public.events (user_id);
create index if not exists partners_user_id_idx           on public.partners (user_id);
create index if not exists subscriptions_user_id_idx      on public.subscriptions (user_id);
create index if not exists refunds_user_id_idx            on public.refunds (user_id);

-- Overige foreign keys (cascades bij verwijderen van een tip, partner of abonnement).
create index if not exists events_partner_id_idx          on public.events (partner_id);
create index if not exists refunds_subscription_id_idx    on public.refunds (subscription_id);
create index if not exists seen_tips_tip_id_idx           on public.seen_tips (tip_id);
create index if not exists tip_ratings_tip_id_idx         on public.tip_ratings (tip_id);

-- send-reminders (elke minuut) haalt alle openstaande reminders op.
create index if not exists reminders_open_date_idx        on public.reminders ("date") where done = false;

commit;
