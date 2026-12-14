-- Farm money: costs and income per field, herd or poultry house, for profit per season.
-- Private to the owner: not even admins can read it (money is the most sensitive farm data).

create type public.money_kind as enum ('cost', 'income');
create type public.money_scope as enum ('farm', 'land', 'herd', 'poultry');

create table public.money_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind public.money_kind not null,
  amount numeric(16, 2) not null check (amount > 0 and amount < 100000000000000),
  currency text not null default 'SYP' check (currency in ('SYP', 'USD', 'TRY', 'IQD', 'JOD', 'LBP', 'SAR', 'EGP')),
  category text not null check (category in (
    -- costs
    'seed', 'fertilizer', 'pesticide', 'irrigation', 'feed', 'medicine', 'vet', 'labour', 'fuel', 'rent', 'equipment', 'stock', 'transport',
    -- income
    'crop', 'milk', 'eggs', 'hatching_eggs', 'chicks', 'animal_sale', 'bird_sale', 'wool', 'manure', 'support',
    'other')),
  scope public.money_scope not null default 'farm',
  land_id uuid references public.lands (id) on delete set null,
  animal_id uuid references public.animals (id) on delete set null,
  house_id uuid references public.poultry_houses (id) on delete set null,
  quantity numeric(14, 2) check (quantity > 0 and quantity < 100000000000),
  unit text check (unit in ('kg', 'ton', 'litre', 'egg', 'tray', 'head', 'bag', 'hour', 'day', 'dunam')),
  occurred_on date not null default current_date check (occurred_on between date '2000-01-01' and current_date + 366),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- the target fits the scope (a deleted field or house leaves its money under the same scope)
  constraint money_target_fits check (
    (scope = 'farm' and land_id is null and animal_id is null and house_id is null) or
    (scope = 'land' and animal_id is null and house_id is null) or
    (scope = 'herd' and land_id is null and house_id is null) or
    (scope = 'poultry' and land_id is null and animal_id is null)),
  constraint money_unit_with_quantity check ((quantity is null) = (unit is null))
);
create index money_entries_owner on public.money_entries (owner_id, occurred_on desc);
create trigger money_entries_touch before update on public.money_entries for each row execute function public.touch_updated_at();

-- A money line can only point at the owner's own field, animal or house.
create or replace function public.money_target_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.land_id is not null and not exists (select 1 from public.lands l where l.id = new.land_id and l.owner_id = new.owner_id)
     or new.animal_id is not null and not exists (select 1 from public.animals a where a.id = new.animal_id and a.owner_id = new.owner_id)
     or new.house_id is not null and not exists (select 1 from public.poultry_houses h where h.id = new.house_id and h.owner_id = new.owner_id) then
    raise exception 'target not yours' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.money_target_matches() from public, anon, authenticated;
create trigger money_entries_target before insert or update on public.money_entries
  for each row execute function public.money_target_matches();

alter table public.money_entries enable row level security;
create policy money_select on public.money_entries for select to authenticated using (owner_id = auth.uid());
create policy money_insert on public.money_entries for insert to authenticated with check (owner_id = auth.uid() and public.is_active_user());
create policy money_update on public.money_entries for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_active_user());
create policy money_delete on public.money_entries for delete to authenticated using (owner_id = auth.uid());

revoke all on public.money_entries from anon;
grant select, insert, update, delete on public.money_entries to authenticated;
