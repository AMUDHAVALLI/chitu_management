-- Phase 1: users, members, groups, commission rates, seats, calculation.
-- All money is bigint paise. Access is closed by default and opened per table.

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.user_role as enum ('owner', 'collector');
create type public.rounding_mode as enum ('keep_paise', 'round_up', 'round_down');
create type public.group_status as enum ('draft', 'active', 'completed');

-- Tables ----------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  phone text,
  role public.user_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text,
  introduced_by uuid references public.members (id),
  notes text,
  created_at timestamptz not null default now(),
  check (introduced_by is null or introduced_by <> id)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  chit_value_paise bigint not null check (chit_value_paise between 1 and 100000000000),
  seat_count int not null check (seat_count between 2 and 200),
  start_month date not null check (extract(day from start_month) = 1),
  due_day int not null check (due_day between 1 and 31),
  rounding public.rounding_mode not null default 'keep_paise',
  rounding_unit_paise int not null default 100 check (rounding_unit_paise > 0),
  company_month_number int check (company_month_number between 1 and seat_count),
  company_seat_id uuid,
  status public.group_status not null default 'draft',
  created_at timestamptz not null default now()
);

create table public.commission_rates (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  rate_bps int not null check (rate_bps between 0 and 10000),
  from_month_number int not null check (from_month_number >= 1),
  created_at timestamptz not null default now(),
  unique (group_id, from_month_number)
);

create table public.seats (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  seat_number int not null check (seat_number >= 1),
  member_id uuid references public.members (id),
  collected_through uuid references public.members (id),
  collector_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (group_id, seat_number),
  unique (group_id, id),
  check (collected_through is null or (member_id is not null and collected_through <> member_id))
);

create index on public.seats (member_id);
create index on public.seats (collected_through);
create index on public.seats (collector_id);

-- The company seat must belong to the same group.
alter table public.groups
  add constraint groups_company_seat_fk
  foreign key (id, company_seat_id) references public.seats (group_id, id)
  deferrable initially deferred;

-- Integrity triggers ----------------------------------------------------------

create function private.check_seat_collector() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.collector_id is not null and not exists (
    select 1 from public.profiles p
    where p.id = new.collector_id and p.role = 'collector'
  ) then
    raise exception 'A seat can only be assigned to a collector';
  end if;
  return new;
end $$;

create trigger seats_collector before insert or update of collector_id on public.seats
  for each row execute function private.check_seat_collector();

create function private.check_rate_month() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.from_month_number > (select seat_count from public.groups where id = new.group_id) then
    raise exception 'From month is beyond the last month of the group';
  end if;
  return new;
end $$;

create trigger commission_rates_month before insert or update on public.commission_rates
  for each row execute function private.check_rate_month();

-- Who is asking ---------------------------------------------------------------
-- security definer so that policies can look across tables without recursion.

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = (select auth.uid()) and role = 'owner' and active)
$$;

create function private.is_collector() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = (select auth.uid()) and role = 'collector' and active)
$$;

create function private.collects_member(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_collector() and exists (
    select 1 from public.seats
    where collector_id = (select auth.uid())
      and (member_id = p_member or collected_through = p_member))
$$;

create function private.collects_in_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_collector() and exists (
    select 1 from public.seats
    where collector_id = (select auth.uid()) and group_id = p_group)
$$;

revoke all on all functions in schema private from public;
grant execute on function private.is_owner(), private.is_collector(),
  private.collects_member(uuid), private.collects_in_group(uuid) to authenticated;

-- Privileges ------------------------------------------------------------------

revoke all on public.profiles, public.members, public.groups,
  public.commission_rates, public.seats from anon, authenticated;

grant all on public.profiles, public.members, public.groups,
  public.commission_rates, public.seats to service_role;

grant select, update (name, phone, active) on public.profiles to authenticated;
grant select, insert, update (name, phone, introduced_by, notes) on public.members to authenticated;
-- Chit value and seat count are fixed once created; delete a draft to redo it.
grant select, delete, update (name, start_month, due_day, rounding,
  company_month_number, company_seat_id) on public.groups to authenticated;
grant select, insert, delete, update (rate_bps) on public.commission_rates to authenticated;
grant select, update (member_id, collected_through, collector_id) on public.seats to authenticated;

-- Row Level Security ----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.members enable row level security;
alter table public.groups enable row level security;
alter table public.commission_rates enable row level security;
alter table public.seats enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_owner());
create policy profiles_owner_update on public.profiles for update to authenticated
  using (private.is_owner()) with check (private.is_owner());

create policy members_owner on public.members for all to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy members_collector_read on public.members for select to authenticated
  using (private.collects_member(id));

create policy groups_owner_read on public.groups for select to authenticated
  using (private.is_owner());
create policy groups_owner_update on public.groups for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy groups_owner_delete_draft on public.groups for delete to authenticated
  using (private.is_owner() and status = 'draft');
create policy groups_collector_read on public.groups for select to authenticated
  using (private.collects_in_group(id));

create policy rates_owner_read on public.commission_rates for select to authenticated
  using (private.is_owner());
create policy rates_owner_insert on public.commission_rates for insert to authenticated
  with check (private.is_owner());
create policy rates_owner_update on public.commission_rates for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
-- The rate from month 1 can be changed but never removed.
create policy rates_owner_delete on public.commission_rates for delete to authenticated
  using (private.is_owner() and from_month_number > 1);

create policy seats_owner_read on public.seats for select to authenticated
  using (private.is_owner());
create policy seats_owner_update on public.seats for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy seats_collector_read on public.seats for select to authenticated
  using (private.is_collector() and collector_id = (select auth.uid()));

-- Functions -------------------------------------------------------------------

-- A group, its empty seats and its opening commission rate, in one transaction.
create function public.create_group(
  p_name text,
  p_chit_value_paise bigint,
  p_seat_count int,
  p_start_month date,
  p_due_day int,
  p_rounding public.rounding_mode,
  p_rate_bps int,
  p_company_month_number int default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can create a group' using errcode = '42501';
  end if;

  insert into public.groups (name, chit_value_paise, seat_count, start_month,
    due_day, rounding, company_month_number)
  values (btrim(p_name), p_chit_value_paise, p_seat_count, p_start_month,
    p_due_day, p_rounding, p_company_month_number)
  returning id into v_id;

  insert into public.seats (group_id, seat_number)
  select v_id, n from generate_series(1, p_seat_count) n;

  insert into public.commission_rates (group_id, rate_bps, from_month_number)
  values (v_id, p_rate_bps, 1);

  return v_id;
end $$;

-- Gives a member the next empty seats of a group.
create function public.assign_seats(p_group uuid, p_member uuid, p_count int)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_done int;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can assign seats' using errcode = '42501';
  end if;
  if p_count < 1 then
    raise exception 'Seat count must be at least 1';
  end if;

  -- One assignment per group at a time.
  perform 1 from public.groups where id = p_group for update;

  with empty as (
    select id from public.seats
    where group_id = p_group and member_id is null
    order by seat_number limit p_count
  )
  update public.seats s set member_id = p_member from empty where s.id = empty.id;
  get diagnostics v_done = row_count;

  if v_done < p_count then
    raise exception 'NOT_ENOUGH_SEATS';
  end if;
  return v_done;
end $$;

-- The calculation rules. p_auction_paise null means the company month.
-- src/lib/calc/chit.ts is the same rules for on-screen preview; tests compare them.
create function private.per_seat(
  p_total bigint, p_seats int, p_rounding public.rounding_mode, p_unit int
) returns bigint
language sql immutable set search_path = '' as $$
  select case p_rounding
    when 'keep_paise' then (2 * p_total + p_seats) / (2 * p_seats)
    when 'round_up' then
      ((p_total + p_seats::bigint * p_unit - 1) / (p_seats::bigint * p_unit)) * p_unit
    else (p_total / (p_seats::bigint * p_unit)) * p_unit
  end
$$;

create function public.calc_month(
  p_chit_value_paise bigint,
  p_seat_count int,
  p_rate_bps int,
  p_auction_paise bigint,
  p_rounding public.rounding_mode,
  p_unit_paise int
) returns table (
  full_instalment_paise bigint,
  commission_paise bigint,
  payout_paise bigint,
  due_paise bigint,
  kasir_paise bigint,
  rounding_diff_paise bigint
)
language plpgsql immutable security definer set search_path = '' as $$
declare
  v_commission bigint := 0;
  v_payout bigint := p_chit_value_paise;
begin
  if p_auction_paise is not null then
    v_commission := (2 * p_chit_value_paise * p_rate_bps + 10000) / 20000;
    if p_auction_paise < v_commission then
      raise exception 'BELOW_COMMISSION';
    end if;
    if p_auction_paise >= p_chit_value_paise then
      raise exception 'NOT_BELOW_CHIT_VALUE';
    end if;
    v_payout := p_chit_value_paise - p_auction_paise;
  end if;

  full_instalment_paise :=
    private.per_seat(p_chit_value_paise, p_seat_count, p_rounding, p_unit_paise);
  commission_paise := v_commission;
  payout_paise := v_payout;
  due_paise := private.per_seat(v_payout + v_commission, p_seat_count, p_rounding, p_unit_paise);
  kasir_paise := full_instalment_paise - due_paise;
  rounding_diff_paise := due_paise * p_seat_count - (v_payout + v_commission);
  return next;
end $$;

revoke all on function
  public.create_group(text, bigint, int, date, int, public.rounding_mode, int, int),
  public.assign_seats(uuid, uuid, int),
  public.calc_month(bigint, int, int, bigint, public.rounding_mode, int)
  from public, anon;
grant execute on function
  public.create_group(text, bigint, int, date, int, public.rounding_mode, int, int),
  public.assign_seats(uuid, uuid, int),
  public.calc_month(bigint, int, int, bigint, public.rounding_mode, int)
  to authenticated;
