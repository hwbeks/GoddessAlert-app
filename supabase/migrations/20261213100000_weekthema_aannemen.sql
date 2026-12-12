-- Weekthema eerst aannemen (besluit founder 2026-12-12): "I'm in" / "Lighter version" zetten
-- accepted_at, "Not this week" zet skipped_at (blok ingeklapt, altijd terug te halen).
-- Apart van 20261213090000_weekthemas, omdat die al live stond voordat dit erbij kwam.
alter table public.weekly_progress
  add column accepted_at timestamptz,
  add column skipped_at  timestamptz;
grant update (accepted_at, skipped_at) on public.weekly_progress to authenticated;
