-- Migration 19 tests: the server functions' role can read and write what they need, and the public still cannot.
\set ON_ERROR_STOP on
set client_min_messages = warning;

do $$ declare missing text; begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
    and not (has_table_privilege('service_role', c.oid, 'select') and has_table_privilege('service_role', c.oid, 'insert')
             and has_table_privilege('service_role', c.oid, 'update') and has_table_privilege('service_role', c.oid, 'delete'));
  assert missing is null, 'service_role cannot use: ' || missing;
end $$;

-- what diagnose and ask do, as the server
insert into auth.users (id, phone, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000a5e1', '963977955591', '{"full_name":"مزارع","governorate":"درعا","farms":true}');
set role service_role;
do $$ declare n int; p record; begin
  select suspended, governorate into p from public.profiles where id = '00000000-0000-0000-0000-00000000a5e1';
  assert p.suspended = false and p.governorate = 'درعا', 'server reads the profile';
  assert public.diagnosis_quota_left('00000000-0000-0000-0000-00000000a5e1') > 0, 'server reads the diagnosis quota';
  insert into public.diagnoses (owner_id, subject, result) values ('00000000-0000-0000-0000-00000000a5e1', 'plant', '{"causes":[]}');
  get diagnostics n = row_count; assert n = 1, 'server saves a diagnosis';
  assert public.question_quota_left('00000000-0000-0000-0000-00000000a5e1') > 0, 'server reads the question quota';
  insert into public.questions (owner_id, question, answer) values ('00000000-0000-0000-0000-00000000a5e1', 'متى أزرع القمح؟', 'في الخريف.');
  get diagnostics n = row_count; assert n = 1, 'server saves an answer';
  perform * from public.frost_targets();
end $$;
reset role;

-- the public key still reaches nothing it should not
set role anon;
do $$ begin
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anon read profiles';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.diagnoses limit 1;
    raise exception 'FAIL: anon read diagnoses';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-00000000a5e1';
\echo 'server role tests passed'
