-- The signed-out (anon) key must reach nothing in "public" except published content.
\set ON_ERROR_STOP on
set client_min_messages = warning;

select set_config('request.jwt.claim.sub', '', false);
do $$
declare r record; n int;
begin
  -- No table or view other than content_items is granted to anon.
  for r in
    select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('anon', c.oid, 'select, insert, update, delete')
      and c.relname <> 'content_items'
  loop
    raise exception 'FAIL: anon can use public.%', r.relname;
  end loop;
  -- No function in public is executable by anon.
  for r in
    select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
  loop
    raise exception 'FAIL: anon can execute public.%', r.proname;
  end loop;
  assert not exists (select 1 from pg_views where schemaname = 'public' and viewname = 'professionals'), 'professionals view removed';
end $$;

set role anon;
do $$ declare n int; begin
  select count(*) into n from public.content_items where not published; assert n = 0, 'anon sees only published content';
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anon read profiles';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ALL ANON TESTS PASSED' as result;
