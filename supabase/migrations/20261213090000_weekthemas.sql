-- Weekthema's met extra ideeën in een zelfgekozen frequentie, en "Plan it" naar To-do
-- (besluiten founder 2026-12-05 en 2026-12-12; inhoud in docs/weekthema/, toon in docs/toon.md).
--
-- weekly_themes    inhoud: zes gebieden x vier weken (leesbaar voor ingelogde gebruikers).
-- weekly_progress  per gebruiker per week: welk thema, voortgang, antwoord halverwege. Privé.
--                  Alleen aan te maken via ensure_week() (één plek voor de themakeuze).
-- reminders        tip_id / weekly_progress_id: een To-do die uit een tip of weekthema is ingepland.
-- user_preferences tip_frequency: hoe vaak een extra idee. Leeg = nog niet gekozen = every day.

-- ── Inhoud ─────────────────────────────────────────────────────────────
create table public.weekly_themes (
  id           uuid primary key default gen_random_uuid(),
  category_tag text not null check (category_tag in ('attentiveness','gestures','presence','awareness','priority','appreciation')),
  week_no      smallint not null check (week_no between 1 and 4),
  kind         text not null check (kind in ('challenge','reflective')),
  title        text not null,
  task         text not null,
  target       smallint check (target between 1 and 7),
  why          text not null,
  lighter      text not null,
  ideas        text[] not null default '{}',
  status       text not null default 'active' check (status in ('active','draft')),
  created_at   timestamptz not null default now(),
  unique (category_tag, week_no),
  check ((kind = 'challenge') = (target is not null))
);
alter table public.weekly_themes enable row level security;
create policy "Weekthema's lezen" on public.weekly_themes for select to authenticated using (status = 'active');
revoke all on public.weekly_themes from anon, authenticated;
grant select on public.weekly_themes to authenticated;

insert into public.weekly_themes (category_tag, week_no, kind, title, task, target, why, lighter, ideas) values
  ('presence', 1, 'challenge', 'Phone away', 'Three times, when you''re together, keep your phone away for the first 30 minutes.', 3, 'Being there isn''t always the same as being present. Your phone is the easiest place to start.', 'Once this week is fine. Or start with 15 minutes.', array['Put it in a drawer or your bag as soon as you see her, not just face down.', 'If you''re apart, the same works for a call: the first ten minutes without checking anything else.', 'Notice what you would normally have missed.']),
  ('presence', 2, 'reflective', 'One real conversation', 'Have one conversation where you''re fully there. No screens, no multitasking, no rush.', null, 'One conversation with your full attention says more than a week of half-listening.', 'Ten minutes is enough.', array['A walk works well: side by side talks more easily than face to face.', 'Ask about something she''s looking forward to.', 'Let silences be. You don''t have to fill them, or fix anything.']),
  ('presence', 3, 'challenge', 'Arrive properly', 'Four times, when you see her, stop what you''re doing and greet her properly.', 4, 'The first minute sets the tone for the rest of the evening.', 'Twice this week.', array['Take ten seconds before you walk in to leave work behind.', 'Eye contact, a proper hug. Not from the couch.', 'Ask one question about her day before you talk about yours.']),
  ('presence', 4, 'reflective', 'Notice when you drift', 'Notice the moments you mentally check out when you''re with her. Don''t judge it. Just come back.', null, 'Everyone drifts. Noticing it is the skill.', 'Notice it once, and come back.', array['Common triggers: a buzzing phone, work thoughts, the TV in the background.', 'A quick reset: put down what you''re holding and look at her.', 'At the end of the week, ask yourself when it was easiest to be present.']),
  ('attentiveness', 1, 'challenge', 'One follow-up question', 'Three times this week, when she tells you something, ask one follow-up question before you say anything about yourself.', 3, 'A follow-up question shows you were actually listening.', 'Once is fine.', array['Simple ones work best: what happened next, how it felt.', 'Wait until she has finished before you respond.', 'Notice the part she lingers on. That''s usually the part that matters.']),
  ('attentiveness', 2, 'reflective', 'Listen without fixing', 'Once this week, when she talks about something difficult, just listen. No advice unless she asks.', null, 'Sometimes being heard is the help.', 'Hold back the advice for the first few minutes.', array['If you''re not sure, gently sense whether she wants ideas or someone who listens.', 'Ask, nod, stay with it. Silence is fine.', 'Afterwards, notice how hard (or easy) it was to not fix it.']),
  ('attentiveness', 3, 'challenge', 'Remember and return', 'Three times this week, bring up something she mentioned earlier and ask how it went.', 3, 'Remembering is a quiet way of saying: you matter to me.', 'Once this week.', array['Add it to your reminders right after she mentions it.', 'Small things count: a meeting, a call, a plan.', 'Ask a day or two later, when it has actually happened.']),
  ('attentiveness', 4, 'reflective', 'Read the mood', 'This week, pay attention to how she seems, not just what she says. Once, when something seems off, ask gently.', null, 'Most of what matters isn''t said out loud.', 'Just notice. Asking can wait.', array['Tone of voice, energy, how quiet she is.', 'Ask, don''t diagnose.', 'If she doesn''t want to talk, let it be. You can offer again later.']),
  ('gestures', 1, 'challenge', 'Small surprises', 'Three times this week, do something small for her that she didn''t ask for.', 3, 'Small and unexpected lands better than big and planned.', 'Once is enough.', array['Her favourite snack, a message in the middle of the day, a song.', 'It doesn''t need to cost anything.', 'Don''t announce it. Just do it.']),
  ('gestures', 2, 'reflective', 'Take something off her plate', 'Once this week, take care of something she would otherwise have to do. Ask first if she''d like that.', null, 'The best gestures make her day lighter.', 'Something small counts.', array['A call, an errand, a booking.', 'Ask what would help most, instead of guessing.', 'Do it fully, without needing a reminder.']),
  ('gestures', 3, 'challenge', 'Not just logistics', 'Four times this week, send her a message that has nothing to do with planning.', 4, 'A message just because says: I''m thinking of you.', 'Twice is fine.', array['Something that made you think of her.', 'A memory you share.', 'Make it clear she doesn''t need to reply.']),
  ('gestures', 4, 'reflective', 'Plan something she''d love', 'This week, plan one thing around what she enjoys. You take care of the details.', null, 'The planning is the gesture: it shows you know her.', 'Something small: a coffee at her favourite place.', array['Think back to something she mentioned wanting to do.', 'Handle the logistics, so she can just enjoy it.', 'It doesn''t have to be expensive to be thoughtful.']),
  ('awareness', 1, 'challenge', 'Her week', 'Three times this week, ask her about something going on in her life right now.', 3, 'Knowing what she''s dealing with is how you can help.', 'Once is fine.', array['Work, friends, family, plans.', 'Listen for what she''s looking forward to, and what she''s dreading.', 'Remember the answer. You''ll need it later this week.']),
  ('awareness', 2, 'reflective', 'The invisible load', 'This week, notice one thing she always takes care of without being asked. Ask if you can take it on.', null, 'A lot of what she carries is invisible until you look for it.', 'Just notice it, and thank her for it.', array['Planning, remembering, organising: it all counts.', 'Ask, don''t assume.', 'If she says yes, follow through without reminders.']),
  ('awareness', 3, 'challenge', 'Put it in your reminders', 'Three times this week, add something from her life to your reminders: an appointment, a deadline, a plan.', 3, 'Remembering what matters to her is a skill, not a talent.', 'Once is fine.', array['Big and small: a job interview, a dentist visit, a friend''s birthday.', 'Set the reminder for the day before or the day after.', 'Then ask her how it went.']),
  ('awareness', 4, 'reflective', 'What''s on her mind', 'At a calm moment this week, gently ask what''s been on her mind lately. Listen. Don''t rush to reassure.', null, 'Sometimes the question matters more than any answer.', 'Ask how she''s really doing, and give her time to answer.', array['A walk or a drive makes it easier to talk.', 'You don''t need to fix anything.', 'Thank her for telling you.']),
  ('priority', 1, 'challenge', 'First reply', 'Four times this week, reply to her before anyone else.', 4, 'Small choices show where someone ranks.', 'Twice is fine.', array['Even a short reply that you''ll call later counts.', 'It''s not about speed. It''s about who comes first.', 'Notice what usually wins instead.']),
  ('priority', 2, 'reflective', 'Protect one evening', 'This week, set aside one evening (or one long call) for just the two of you, and tell her in advance.', null, 'Being planned for feels different from being fitted in.', 'An hour is enough.', array['Put it in your calendar like any other appointment.', 'Don''t move it for something optional.', 'Phones away for that time.']),
  ('priority', 3, 'challenge', 'Keep small promises', 'This week, follow through on three small things you said you''d do, before she has to remind you.', 3, 'Reliability in small things builds trust in big ones.', 'One is fine.', array['Write them down the moment you say them.', 'Use your reminders.', 'If you can''t make it, tell her early.']),
  ('priority', 4, 'reflective', 'Where she comes second', 'At a calm moment this week, gently ask if there''s anywhere she sometimes feels she comes second. Listen without defending.', null, 'Her answer shows you where small changes matter most.', 'Think about it yourself first: where do work or habits win by default?', array['Pick a relaxed moment, not right after a disagreement.', 'Thank her for being honest.', 'Choose one small thing to change, and do it.']),
  ('appreciation', 1, 'challenge', 'Say it out loud', 'Three times this week, tell her something specific you appreciate about her.', 3, 'Appreciation only counts when she hears it.', 'Once is fine.', array['Be specific: what, and why it matters to you.', 'Small things count.', 'Not about her looks. About who she is and what she does.']),
  ('appreciation', 2, 'reflective', 'A message to keep', 'This week, write her a message about something you admire in her. Take your time.', null, 'Written words can be read again on a bad day.', 'Three sentences is enough.', array['A quality, a moment, and what it means to you.', 'Send it whenever it feels right.', 'No occasion needed.']),
  ('appreciation', 3, 'challenge', 'Thanks in the moment', 'Four times this week, when she does something for you, thank her right then.', 4, 'A thank-you in the moment says: I noticed.', 'Twice is fine.', array['Everyday things count the most.', 'Name what she did.', 'Look up from what you''re doing when you say it.']),
  ('appreciation', 4, 'reflective', 'Tell someone else', 'This week, tell someone else something you admire about her. Then tell her you did.', null, 'Hearing that you speak well of her lands deeply.', 'Just tell her what you admire.', array['A friend, family, a colleague.', 'Be genuine. It''s not about showing off.', 'Mention it to her casually afterwards.']);

-- ── Voortgang per week ─────────────────────────────────────────────────
create table public.weekly_progress (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  week_start   date not null,                       -- maandag, in de tijdzone van de gebruiker
  theme_id     uuid not null references public.weekly_themes (id),
  count        smallint not null default 0 check (count between 0 and 7),
  completed_at timestamptz,
  midweek      text check (midweek in ('going_well','hard','not_started')),
  lighter      boolean not null default false,
  accepted_at  timestamptz,                         -- "I'm in" (of "Lighter version")
  skipped_at   timestamptz,                         -- "Not this week": blok ingeklapt, geen oordeel
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, week_start)
);
create index weekly_progress_theme_idx on public.weekly_progress (theme_id);
alter table public.weekly_progress enable row level security;
create policy "Eigen weken lezen" on public.weekly_progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "Eigen weken bijwerken" on public.weekly_progress for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Eigen weken verwijderen" on public.weekly_progress for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.weekly_progress from anon, authenticated;
grant select, delete on public.weekly_progress to authenticated;
grant update (count, completed_at, midweek, lighter, accepted_at, skipped_at, updated_at) on public.weekly_progress to authenticated;

-- Thema van deze week; maakt de rij aan als die er nog niet is. Volgorde: de gebieden van het
-- laatste assessment, laagste eerst, met het groeigebied twee keer per ronde van zeven weken;
-- zonder assessment de vaste volgorde. Per gebied om de beurt week 1 t/m 4.
create or replace function public.ensure_week(p_user uuid, p_today date)
 returns public.weekly_progress
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_week   date := date_trunc('week', p_today)::date;
  v_row    public.weekly_progress;
  v_order  text[];
  v_cycle  text[];
  v_has    boolean;
  v_n      int;
  v_area   text;
  v_occ    int;
  v_theme  uuid;
begin
  select * into v_row from public.weekly_progress where user_id = p_user and week_start = v_week;
  if found then return v_row; end if;

  select exists (select 1 from public.assessments where user_id = p_user) into v_has;
  select array_agg(x.area order by x.score, x.ord) into v_order
  from (
    select a.area, a.ord,
           coalesce(case a.area
             when 'attentiveness' then s.attentiveness when 'gestures' then s.gestures
             when 'presence' then s.presence when 'awareness' then s.awareness
             when 'priority' then s.priority when 'appreciation' then s.appreciation end, 3) as score
    from (values ('attentiveness',1),('gestures',2),('presence',3),('awareness',4),('priority',5),('appreciation',6)) a(area, ord)
    left join lateral (
      select * from public.assessments where user_id = p_user order by created_at desc limit 1
    ) s on true
  ) x;

  if v_has then
    v_cycle := v_order[1:3] || array[v_order[1]] || v_order[4:6];
  else
    v_cycle := v_order;
  end if;

  select count(*) into v_n from public.weekly_progress where user_id = p_user;
  v_area := v_cycle[(v_n % array_length(v_cycle, 1)) + 1];

  select count(*) into v_occ
  from public.weekly_progress wp join public.weekly_themes t on t.id = wp.theme_id
  where wp.user_id = p_user and t.category_tag = v_area;

  select id into v_theme from public.weekly_themes
  where category_tag = v_area and week_no = (v_occ % 4) + 1 and status = 'active';

  insert into public.weekly_progress (user_id, week_start, theme_id)
  values (p_user, v_week, v_theme)
  on conflict (user_id, week_start) do nothing;

  select * into v_row from public.weekly_progress where user_id = p_user and week_start = v_week;
  return v_row;
end;
$function$;
revoke execute on function public.ensure_week(uuid, date) from public, anon, authenticated;
grant execute on function public.ensure_week(uuid, date) to service_role;

-- Voor de app: de week van de ingelogde gebruiker (nooit een id van buiten).
create or replace function public.my_week()
 returns public.weekly_progress
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_tz  text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select timezone into v_tz from public.user_preferences where user_id = v_uid;
  return public.ensure_week(v_uid, (now() at time zone coalesce(v_tz, 'Europe/Amsterdam'))::date);
end;
$function$;
revoke execute on function public.my_week() from public, anon;
grant execute on function public.my_week() to authenticated;

-- ── To-do gekoppeld aan een tip of weekthema ───────────────────────────
alter table public.reminders
  add column tip_id uuid references public.tips (id) on delete set null,
  add column weekly_progress_id uuid references public.weekly_progress (id) on delete set null;
create index reminders_tip_id_idx on public.reminders (tip_id) where tip_id is not null;
create index reminders_weekly_progress_id_idx on public.reminders (weekly_progress_id) where weekly_progress_id is not null;

-- Een To-do mag alleen naar een eigen week verwijzen (de app stuurt het id mee; nooit vertrouwen).
create or replace function public.reminders_check_week_owner()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.weekly_progress_id is not null and not exists (
    select 1 from public.weekly_progress where id = new.weekly_progress_id and user_id = new.user_id
  ) then
    raise exception 'weekly_progress_id does not belong to this user';
  end if;
  return new;
end;
$function$;
revoke execute on function public.reminders_check_week_owner() from public, anon, authenticated;
create trigger reminders_check_week_owner
  before insert or update of weekly_progress_id, user_id on public.reminders
  for each row execute function public.reminders_check_week_owner();

-- ── Frequentie van extra ideeën ────────────────────────────────────────
alter table public.user_preferences
  add column tip_frequency text check (tip_frequency in ('daily','three_weekly','weekly','biweekly'));

-- ── Bewaartermijn ──────────────────────────────────────────────────────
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
  delete from public.weekly_progress   where week_start  < grens::date;
end;
$function$;
revoke execute on function public.apply_retention_policy() from public, anon, authenticated, service_role;
