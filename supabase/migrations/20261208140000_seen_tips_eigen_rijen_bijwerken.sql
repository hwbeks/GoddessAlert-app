-- Gebruikers mogen hun eigen regels in seen_tips bijwerken (2026-12-08).
--
-- Waarom: seen_tips heeft één regel per gebruiker en tip (uniek). De app legt een afgeronde
-- tip vast met een upsert; bij een tip die al eens eerder was gezien wordt dat een UPDATE.
-- Er was geen UPDATE-policy, dus dat mislukte stil: tijdstip en beoordeling van herhaalde
-- tips werden nooit vastgelegd (bij de founder: niets sinds 26 juli, "0 tips" in het
-- weekoverzicht). Dezelfde voorwaarde als de bestaande policies: alleen eigen rijen.
-- authenticated had het UPDATE-recht al (zie anon_rechten_intrekken); anon heeft geen rechten.

create policy "User can update own seen tips" on public.seen_tips
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
