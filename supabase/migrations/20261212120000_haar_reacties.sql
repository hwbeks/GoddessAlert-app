-- "Her reactions" op meer plekken dan alleen To-do (besluit founder 2026-12-12).
--
-- partner_reactions: zijn eigen inschatting van hoe zij reageerde op een tip, een To-do of een
-- gebeurtenis. Privé-spiegel voor de gebruiker zelf:
--   * alleen eigen rijen (RLS), nooit deelbaar, ook niet bij een latere koppeling met
--     GoddessGrounded (zie ../shared/principes/anonimiteit-en-machtsverschil.md);
--   * telt niet mee in de Attention score (die meet alleen wat hij zelf doet);
--   * valt onder de bewaartermijn van 2 jaar (apply_retention_policy).
--
-- reaction: 0 = not sure, 1 = missed the mark, 2 = she noticed, 3 = she loved it
-- (1-3 gelijk aan de oude kolom reminders.partner_reaction).
-- occurred_on: de dag waar de reactie over gaat (tip afgerond, To-do gedaan, gebeurtenis).
-- Eén reactie per bron en dag; een gebeurtenis komt elk jaar terug, daarom zit de dag in de sleutel.

create table public.partner_reactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  source      text not null check (source in ('tip', 'reminder', 'event')),
  source_id   uuid not null,
  occurred_on date not null,
  reaction    smallint not null check (reaction between 0 and 3),
  created_at  timestamptz not null default now(),
  unique (user_id, source, source_id, occurred_on)
);

create index partner_reactions_user_day_idx on public.partner_reactions (user_id, occurred_on desc);

alter table public.partner_reactions enable row level security;

create policy "Eigen reacties lezen" on public.partner_reactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Eigen reacties toevoegen" on public.partner_reactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Eigen reacties wijzigen" on public.partner_reactions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Eigen reacties verwijderen" on public.partner_reactions
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.partner_reactions from anon;
grant select, insert, update, delete on public.partner_reactions to authenticated;

-- Bestaande reacties bij To-do's overnemen (op 2026-12-12 waren dat er nul).
-- De oude kolom blijft voorlopig staan, zodat een nog open oude app-versie niet faalt.
insert into public.partner_reactions (user_id, source, source_id, occurred_on, reaction)
select user_id, 'reminder', id, coalesce(completed_at::date, "date"), partner_reaction
from public.reminders
where partner_reaction between 1 and 3
on conflict do nothing;

-- Bewaartermijn: ook reacties na 2 jaar weg.
create or replace function public.apply_retention_policy()
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare
  grens timestamptz := now() - interval '2 years';
begin
  delete from public.health_scores     where recorded_at < grens;
  delete from public.tip_ratings       where created_at  < grens;
  delete from public.seen_tips         where seen_at     < grens;
  delete from public.partner_reactions where created_at  < grens;
  -- Afgeronde reminders; send-reminders vult completed_at niet, val dan terug op de datum.
  delete from public.reminders
   where done
     and coalesce(completed_at, "date"::timestamptz) < grens;
end;
$function$;
revoke execute on function public.apply_retention_policy() from public, anon, authenticated, service_role;

-- Herstel-tips: verschijnen na "Missed the mark". Herschreven voor dat moment (een gebaar dat niet
-- aankwam, niet per se ruzie), voorzichtig en invoelend, en aangezet. tip_type 'repair' houdt ze buiten
-- de tip van de dag (get-tips en send-reminders kiezen alleen tip_type 'daily').
alter table public.tips drop constraint tips_tip_type_check;
alter table public.tips add constraint tips_tip_type_check
  check (tip_type = any (array['moment', 'daily', 'weekly', 'repair']));

update public.tips as t set tip_type = 'repair', status = 'active', language = 'en', content = v.content
from (values
  ('3b33283b-b0d4-4104-ad53-55457b0d1448'::uuid, 'It didn''t land this time. That happens. Don''t defend the gesture. Notice what she needed instead.'),
  ('cc4db147-0c6e-440e-b3f3-f08aea4c66ff'::uuid, 'If she seemed hurt or annoyed, give it some space. Later, at a calm moment, gently let her know you noticed and want to understand.'),
  ('171c0517-4e5b-450f-800a-87fec815ef7c'::uuid, 'Think about what was going on for her at that moment. The right gesture at the wrong time can still miss.'),
  ('0b337c1a-1ede-4dc4-80d7-87974564c5ef'::uuid, 'Missing the mark is no reason to stop. Try again soon: smaller, and closer to what she actually likes.'),
  ('96e9f63c-b89d-47ce-9c76-091cfd757d48'::uuid, 'If it touched a sore spot, don''t rush to fix it. Be there first. Talk later, when things are calm.'),
  ('0c127589-30a9-499c-ad81-1c64a92b075d'::uuid, 'Be honest with yourself: was this for her, or to tick something off? Next time, start from her.')
) as v(id, content)
where t.id = v.id and t.category_tag = 'repair';
