-- Catalogusqueries voor supabase/schema/public.sql (alleen lezen).
-- Gebruik: zie supabase/schema/README.md. Tokens in cron-jobs worden vervangen.

with t as (
  select c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p')
),
tables as (
  select string_agg(
    format(E'create table public.%I (\n%s\n);', t.relname,
      (select string_agg(format('  %I %s%s%s', a.attname, format_type(a.atttypid, a.atttypmod),
                case when a.attnotnull then ' not null' else '' end,
                coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '')), E',\n' order by a.attnum)
       from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped))
    || coalesce(E'\n' || (select string_agg(format('alter table public.%I add constraint %I %s;', t.relname, co.conname, pg_get_constraintdef(co.oid)), E'\n' order by co.contype desc, co.conname)
                          from pg_constraint co where co.conrelid = t.oid), '')
    || coalesce(E'\n' || (select string_agg(pg_get_indexdef(i.indexrelid) || ';', E'\n' order by 1)
                          from pg_index i where i.indrelid = t.oid and not i.indisprimary and not exists (select 1 from pg_constraint co where co.conindid = i.indexrelid)), '')
    || case when t.relrowsecurity then format(E'\nalter table public.%I enable row level security;', t.relname) else '' end
    || case when t.relforcerowsecurity then format(E'\nalter table public.%I force row level security;', t.relname) else '' end,
    E'\n\n' order by t.relname) as ddl
  from t
),
policies as (
  select string_agg(format('create policy %I on public.%I as %s for %s to %s%s%s;', policyname, tablename, lower(permissive), lower(cmd),
           array_to_string(roles, ', '), coalesce(E'\n  using (' || qual || ')', ''), coalesce(E'\n  with check (' || with_check || ')', '')), E'\n\n' order by tablename, policyname) as ddl
  from pg_policies where schemaname = 'public'
),
funcs as (
  select string_agg(pg_get_functiondef(p.oid) || ';' || E'\n-- rechten (EXECUTE): ' || coalesce(p.proacl::text, 'standaard: iedereen'), E'\n\n' order by p.proname) as ddl
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  left join pg_depend dep on dep.objid = p.oid and dep.deptype = 'e'
  where n.nspname = 'public' and dep.objid is null
),
trigs as (
  select string_agg(pg_get_triggerdef(tg.oid) || ';', E'\n' order by c.relname, tg.tgname) as ddl
  from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace n on n.oid = c.relnamespace
  where not tg.tgisinternal and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname = 'users'))
),
grants as (
  select string_agg(format('-- %s: %s = %s', relname, grantee, privs), E'\n' order by relname, grantee) as ddl from (
    select c.relname, a.grantee::regrole::text as grantee, string_agg(a.privilege_type, ',' order by a.privilege_type) as privs
    from pg_class c join pg_namespace n on n.oid = c.relnamespace, aclexplode(c.relacl) a
    where n.nspname = 'public' and c.relkind = 'r' and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
    group by c.relname, a.grantee) g
),
exts as (
  select string_agg(format('-- %s %s (schema %s)', e.extname, e.extversion, n.nspname), E'\n' order by e.extname) as ddl
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
),
jobs as (
  select string_agg(format(E'-- job %s: %s\nselect cron.schedule(%L, %L, $job$%s$job$);', jobid, case when active then 'actief' else 'INACTIEF' end, jobname, schedule,
           regexp_replace(replace(command, E'\r', ''), 'Bearer\s+[A-Za-z0-9._-]{20,}', 'Bearer <VERWIJDERD: token stond in platte tekst in de job>', 'g')), E'\n\n' order by jobid) as ddl
  from cron.job
)
select (select ddl from exts) as extensions, (select ddl from tables) as tables, (select ddl from policies) as policies,
       (select ddl from funcs) as functions, (select ddl from trigs) as triggers, (select ddl from grants) as grants, (select ddl from jobs) as cron_jobs;
