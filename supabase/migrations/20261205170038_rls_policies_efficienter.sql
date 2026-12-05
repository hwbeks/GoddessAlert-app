-- RLS-policies efficiënter, zonder dat ze iets anders toestaan (2026-12-05).
--
-- 1. auth.uid() → (select auth.uid()): Postgres berekent het dan één keer per query in
--    plaats van per rij (Performance Advisor "auth_rls_initplan", 19 meldingen). Met
--    `alter policy` blijven naam, rollen en soort recht (select/insert/…) gelijk; alleen de
--    voorwaarde wordt anders geschreven en betekent hetzelfde.
-- 2. De twee policies "Service role can write …" vervallen. service_role slaat RLS altijd over
--    (rolbypassrls = true), dus voor de service role deden ze niets; voor alle andere rollen
--    was de voorwaarde altijd onwaar. Lost de 12 meldingen "multiple_permissive_policies" op.
--    bright-worker (Stripe-webhook) schrijft met de service role en blijft gewoon werken.

alter policy "Users manage own assessments"    on public.assessments      using ((select auth.uid()) = user_id);
alter policy "Users can only see own events"   on public.events           using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can only see own scores"   on public.health_scores    using ((select auth.uid()) = user_id);
alter policy "Users can only see own partners" on public.partners         using ((select auth.uid()) = user_id);
alter policy "User can read own refunds"       on public.refunds          using ((select auth.uid()) = user_id);
alter policy "Users can only see own reminders" on public.reminders       using ((select auth.uid()) = user_id);
alter policy "User can insert own seen tips"   on public.seen_tips        with check ((select auth.uid()) = user_id);
alter policy "User can read own seen tips"     on public.seen_tips        using ((select auth.uid()) = user_id);
alter policy "User can insert own streak"      on public.streaks          with check ((select auth.uid()) = user_id);
alter policy "User can read own streak"        on public.streaks          using ((select auth.uid()) = user_id);
alter policy "User can update own streak"      on public.streaks          using ((select auth.uid()) = user_id);
alter policy "User can read own subscription"  on public.subscriptions    using ((select auth.uid()) = user_id);
alter policy "Users can only see own ratings"  on public.tip_ratings      using ((select auth.uid()) = user_id);
alter policy "User can insert own preferences" on public.user_preferences with check ((select auth.uid()) = user_id);
alter policy "User can read own preferences"   on public.user_preferences using ((select auth.uid()) = user_id);
alter policy "User can update own preferences" on public.user_preferences using ((select auth.uid()) = user_id);
alter policy "Users can only see own data"     on public.users            using ((select auth.uid()) = id);

drop policy "Service role can write refunds"       on public.refunds;
drop policy "Service role can write subscriptions" on public.subscriptions;
