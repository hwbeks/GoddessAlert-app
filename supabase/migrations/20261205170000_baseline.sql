-- Basismigratie GoddessAlert (project bcsyjkbhimsvbzufczyu), stand 2026-12-05.
--
-- Gemaakt uit supabase/schema/public.sql (momentopname via de systeemcatalogus).
-- In PRODUCTIE NIET UITVOEREN: daar bestaat dit schema al. Daar wordt deze migratie alleen
-- als uitgevoerd gemarkeerd (supabase migration repair --status applied 20261205170000).
-- Bedoeld voor een nieuwe, lege omgeving (test/preview). Nog niet getest op een lege
-- database (geen Docker/pg_dump op de ontwikkel-Mac); test dat bij de eerste testomgeving.
--
-- Vereisten in een nieuwe omgeving:
-- - Supabase-project (schema's auth, vault, extensions en de rollen anon/authenticated/
--   service_role bestaan al).
-- - Vault-secret `cron_secret` en Edge Function-secret `CRON_SECRET_SHA256` (zie
--   supabase/schema/README.md); de cron-jobs hieronder roepen de productie-URL aan en
--   moeten in een testomgeving worden aangepast of uitgeschakeld.

-- ── Extensies ───────────────────────────────────────────────────────────
-- plpgsql en supabase_vault zijn in elk Supabase-project al aanwezig.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema public;  -- live in public; verhuizen staat gepland
create extension if not exists pg_stat_statements with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- ── Tabellen, constraints, indexen en RLS ───────────────────────────────
create table public.affiliates (
  id uuid not null default gen_random_uuid(),
  name text not null,
  code text not null,
  discount_percent integer not null default 0,
  commission_percent integer not null default 0,
  active boolean not null default true,
  created_at timestamp with time zone not null default now()
);
alter table public.affiliates add constraint affiliates_code_key UNIQUE (code);
alter table public.affiliates add constraint affiliates_pkey PRIMARY KEY (id);
alter table public.affiliates enable row level security;

create table public.assessments (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  attentiveness integer,
  gestures integer,
  presence integer,
  awareness integer,
  priority integer,
  appreciation integer,
  created_at timestamp with time zone default now()
);
alter table public.assessments add constraint assessments_pkey PRIMARY KEY (id);
CREATE INDEX assessments_user_id_created_at_idx ON public.assessments USING btree (user_id, created_at DESC);
alter table public.assessments enable row level security;

create table public.events (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  partner_id uuid,
  name text not null,
  date date not null,
  days_before integer default 7,
  emoji text default '📅'::text,
  category text default 'custom'::text,
  repeat_yearly boolean default true,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  reminder_sent_date date,
  reminder_advance_sent_date date,
  reminder_day_before_sent_date date,
  reminder_day_of_sent_date date
);
alter table public.events add constraint events_pkey PRIMARY KEY (id);
CREATE INDEX events_partner_id_idx ON public.events USING btree (partner_id);
CREATE INDEX events_user_id_idx ON public.events USING btree (user_id);
alter table public.events enable row level security;

create table public.health_scores (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  score integer not null,
  recorded_at timestamp with time zone default timezone('utc'::text, now())
);
alter table public.health_scores add constraint health_scores_pkey PRIMARY KEY (id);
CREATE INDEX health_scores_user_id_recorded_at_idx ON public.health_scores USING btree (user_id, recorded_at);
alter table public.health_scores enable row level security;

create table public.partners (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  birthday date,
  created_at timestamp with time zone default timezone('utc'::text, now())
);
alter table public.partners add constraint partners_pkey PRIMARY KEY (id);
CREATE INDEX partners_user_id_idx ON public.partners USING btree (user_id);
alter table public.partners enable row level security;

create table public.refunds (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  subscription_id uuid,
  stripe_refund_id text,
  stripe_charge_id text,
  amount_cents integer,
  reason text,
  requested_at timestamp with time zone default now(),
  processed_at timestamp with time zone,
  status text default 'pending'::text
);
alter table public.refunds add constraint refunds_stripe_refund_id_key UNIQUE (stripe_refund_id);
alter table public.refunds add constraint refunds_pkey PRIMARY KEY (id);
CREATE INDEX refunds_user_id_idx ON public.refunds USING btree (user_id);
CREATE INDEX refunds_subscription_id_idx ON public.refunds USING btree (subscription_id);
alter table public.refunds enable row level security;

create table public.reminders (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  date date not null,
  "time" time without time zone not null,
  repeat text default 'never'::text,
  done boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  completed_at timestamp with time zone,
  partner_reaction smallint
);
alter table public.reminders add constraint reminders_pkey PRIMARY KEY (id);
alter table public.reminders add constraint reminders_partner_reaction_check CHECK ((partner_reaction = ANY (ARRAY[1, 2, 3])));
CREATE INDEX reminders_user_id_date_idx ON public.reminders USING btree (user_id, date);
CREATE INDEX reminders_open_date_idx ON public.reminders USING btree (date) WHERE (done = false);
alter table public.reminders enable row level security;

create table public.seen_tips (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  tip_id uuid,
  seen_at timestamp with time zone default now(),
  rating text
);
alter table public.seen_tips add constraint seen_tips_user_id_tip_id_key UNIQUE (user_id, tip_id);
alter table public.seen_tips add constraint seen_tips_pkey PRIMARY KEY (id);
CREATE INDEX seen_tips_tip_id_idx ON public.seen_tips USING btree (tip_id);
alter table public.seen_tips enable row level security;

create table public.streaks (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  current_streak integer default 1,
  longest_streak integer default 1,
  last_active_date date default CURRENT_DATE,
  updated_at timestamp with time zone default now()
);
alter table public.streaks add constraint streaks_user_id_key UNIQUE (user_id);
alter table public.streaks add constraint streaks_pkey PRIMARY KEY (id);
alter table public.streaks enable row level security;

create table public.subscriptions (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan text,
  status text,
  current_period_start timestamp with time zone,
  current_period_end timestamp with time zone,
  cancel_at_period_end boolean default false,
  trial_end timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  affiliate_code text
);
alter table public.subscriptions add constraint subscriptions_stripe_customer_id_key UNIQUE (stripe_customer_id);
alter table public.subscriptions add constraint subscriptions_stripe_subscription_id_key UNIQUE (stripe_subscription_id);
alter table public.subscriptions add constraint subscriptions_pkey PRIMARY KEY (id);
CREATE INDEX subscriptions_user_id_idx ON public.subscriptions USING btree (user_id);
alter table public.subscriptions enable row level security;

create table public.tip_ratings (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  tip_id uuid not null,
  rating text not null,
  created_at timestamp with time zone default timezone('utc'::text, now())
);
alter table public.tip_ratings add constraint tip_ratings_user_id_tip_id_key UNIQUE (user_id, tip_id);
alter table public.tip_ratings add constraint tip_ratings_pkey PRIMARY KEY (id);
CREATE INDEX tip_ratings_tip_id_idx ON public.tip_ratings USING btree (tip_id);
alter table public.tip_ratings enable row level security;

create table public.tips (
  id uuid not null default gen_random_uuid(),
  content text not null,
  category text default 'partner'::text,
  source text default 'editorial'::text,
  status text default 'active'::text,
  thumbs_up integer default 0,
  thumbs_down integer default 0,
  score double precision default 0,
  language text default 'nl'::text,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  category_tag text,
  difficulty integer default 2,
  context_tag text,
  tip_type text default 'daily'::text
);
alter table public.tips add constraint tips_pkey PRIMARY KEY (id);
alter table public.tips add constraint tips_tip_type_check CHECK ((tip_type = ANY (ARRAY['moment'::text, 'daily'::text, 'weekly'::text])));
alter table public.tips enable row level security;

create table public.user_preferences (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  notify_email boolean default false,
  notify_push boolean default false,
  notify_day text default 'mon'::text,
  notify_time text default '09:00'::text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  timezone text default 'Europe/Amsterdam'::text,
  assessment_completed_at timestamp with time zone,
  onboarding_skipped_assessment boolean default false,
  notify_tip_email boolean default false,
  daily_tip_id uuid,
  daily_tip_date date,
  onboarding_email_day integer not null default 0
);
alter table public.user_preferences add constraint user_preferences_user_id_key UNIQUE (user_id);
alter table public.user_preferences add constraint user_preferences_pkey PRIMARY KEY (id);
alter table public.user_preferences enable row level security;

create table public.users (
  id uuid not null,
  email text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  partner_app_user_id uuid,
  partner_app_consent boolean default false,
  partner_app_consent_at timestamp with time zone
);
alter table public.users add constraint users_email_key UNIQUE (email);
alter table public.users add constraint users_pkey PRIMARY KEY (id);
alter table public.users enable row level security;

-- ── Foreign keys (na alle tabellen, zodat de volgorde niet uitmaakt) ─────
alter table public.assessments add constraint assessments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.events add constraint events_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;
alter table public.events add constraint events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.health_scores add constraint health_scores_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.partners add constraint partners_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.refunds add constraint refunds_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id);
alter table public.refunds add constraint refunds_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.reminders add constraint reminders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.seen_tips add constraint seen_tips_tip_id_fkey FOREIGN KEY (tip_id) REFERENCES public.tips(id) ON DELETE CASCADE;
alter table public.seen_tips add constraint seen_tips_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.streaks add constraint streaks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.subscriptions add constraint subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.tip_ratings add constraint tip_ratings_tip_id_fkey FOREIGN KEY (tip_id) REFERENCES public.tips(id) ON DELETE CASCADE;
alter table public.tip_ratings add constraint tip_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
alter table public.user_preferences add constraint user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.users add constraint users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ── RLS-policies ────────────────────────────────────────────────────────
create policy "Users manage own assessments" on public.assessments as permissive for all to public
  using ((auth.uid() = user_id));

create policy "Users can only see own events" on public.events as permissive for all to public
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "Users can only see own scores" on public.health_scores as permissive for all to public
  using ((auth.uid() = user_id));

create policy "Users can only see own partners" on public.partners as permissive for all to public
  using ((auth.uid() = user_id));

create policy "Service role can write refunds" on public.refunds as permissive for all to public
  using ((auth.role() = 'service_role'::text));

create policy "User can read own refunds" on public.refunds as permissive for select to public
  using ((auth.uid() = user_id));

create policy "Users can only see own reminders" on public.reminders as permissive for all to public
  using ((auth.uid() = user_id));

create policy "User can insert own seen tips" on public.seen_tips as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "User can read own seen tips" on public.seen_tips as permissive for select to public
  using ((auth.uid() = user_id));

create policy "User can insert own streak" on public.streaks as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "User can read own streak" on public.streaks as permissive for select to public
  using ((auth.uid() = user_id));

create policy "User can update own streak" on public.streaks as permissive for update to public
  using ((auth.uid() = user_id));

create policy "Service role can write subscriptions" on public.subscriptions as permissive for all to public
  using ((auth.role() = 'service_role'::text));

create policy "User can read own subscription" on public.subscriptions as permissive for select to public
  using ((auth.uid() = user_id));

create policy "Users can only see own ratings" on public.tip_ratings as permissive for all to public
  using ((auth.uid() = user_id));

create policy "Signed-in users can read active tips" on public.tips as permissive for select to authenticated
  using ((status = 'active'::text));

create policy "User can insert own preferences" on public.user_preferences as permissive for insert to public
  with check ((auth.uid() = user_id));

create policy "User can read own preferences" on public.user_preferences as permissive for select to public
  using ((auth.uid() = user_id));

create policy "User can update own preferences" on public.user_preferences as permissive for update to public
  using ((auth.uid() = user_id));

create policy "Users can only see own data" on public.users as permissive for all to public
  using ((auth.uid() = id));

-- ── Functies ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.apply_retention_policy()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;
-- rechten (EXECUTE): {postgres=X/postgres}

revoke execute on function public.apply_retention_policy() from public, anon, authenticated, service_role;

-- ── Triggers ────────────────────────────────────────────────────────────
-- (geen)

-- ── Rechten ─────────────────────────────────────────────────────────────
-- Live staan de Supabase-standaardrechten (anon/authenticated alles, RLS beschermt);
-- een nieuw project krijgt die automatisch. Beperken gebeurt in een latere migratie.
-- affiliates: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- affiliates: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- assessments: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- assessments: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- events: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- events: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- health_scores: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- health_scores: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- partners: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- partners: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- refunds: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- refunds: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- reminders: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- reminders: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- seen_tips: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- seen_tips: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- streaks: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- streaks: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- subscriptions: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- subscriptions: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- tip_ratings: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- tip_ratings: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- tips: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- tips: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- user_preferences: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- user_preferences: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- users: anon = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
-- users: authenticated = DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE

-- ── pg_cron-jobs ────────────────────────────────────────────────────────
-- job 7: actief
select cron.schedule('send-stats-twice-daily', '0 9,21 * * *', $job$
  select net.http_post(
    url := 'https://bcsyjkbhimsvbzufczyu.supabase.co/functions/v1/send-stats',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb
  );
$job$);

-- job 8: actief
select cron.schedule('send-reminders-every-minute', '* * * * *', $job$
  select net.http_post(
    url := 'https://bcsyjkbhimsvbzufczyu.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb
  );
$job$);

-- job 9: actief
select cron.schedule('send-onboarding-daily', '0 9 * * *', $job$
  select net.http_post(
    url := 'https://bcsyjkbhimsvbzufczyu.supabase.co/functions/v1/send-onboarding',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb
  );
$job$);

-- job 10: actief
select cron.schedule('apply-retention-policy', '0 3 * * *', $job$select public.apply_retention_policy()$job$);
