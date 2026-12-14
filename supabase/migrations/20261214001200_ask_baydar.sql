-- "Ask Baydar": short farming questions (typed or spoken) answered in Arabic by the `ask` server function.
-- Written only by the server (which checks the daily limit); owners read and delete their own.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  question text not null check (char_length(question) between 2 and 600),
  answer text not null check (char_length(answer) <= 4000),
  spoken boolean not null default false,
  model text,
  created_at timestamptz not null default now()
);
create index questions_owner on public.questions (owner_id, created_at desc);
alter table public.questions enable row level security;
create policy q_select on public.questions for select to authenticated using (owner_id = auth.uid());
create policy q_delete on public.questions for delete to authenticated using (owner_id = auth.uid());
revoke all on public.questions from anon, authenticated;
grant select, delete on public.questions to authenticated;

alter table public.app_settings add column questions_per_day smallint not null default 30 check (questions_per_day between 0 and 500);

create or replace function public.question_quota_left(p_user uuid)
returns integer language sql security definer set search_path = public stable as $$
  select greatest(0, (select questions_per_day from public.app_settings limit 1)
    - (select count(*)::int from public.questions where owner_id = p_user and created_at > now() - interval '24 hours'));
$$;
revoke all on function public.question_quota_left(uuid) from public, anon, authenticated;
grant execute on function public.question_quota_left(uuid) to service_role;
