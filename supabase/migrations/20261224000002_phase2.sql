-- Phase 2: auctions, bills, payments, payouts, month closing, change log.
-- Money tables are read-only to users. They change only through the functions
-- below, each of which is one transaction.

create type public.month_type as enum ('auction', 'company');
create type public.month_status as enum ('open', 'closed');
create type public.payment_mode as enum ('gpay', 'bank', 'cash');

-- Tables ----------------------------------------------------------------------

create table public.months (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id),
  month_number int not null check (month_number >= 1),
  month_date date not null,
  due_date date not null,
  type public.month_type not null,
  winner_seat_id uuid not null,
  auction_paise bigint not null,
  -- Copied at confirmation, so later changes to the group never move history.
  chit_value_paise bigint not null,
  commission_bps int not null,
  rounding public.rounding_mode not null,
  rounding_unit_paise int not null,
  commission_paise bigint not null,
  payout_paise bigint not null,
  due_paise bigint not null check (due_paise >= 0),
  kasir_paise bigint not null,
  rounding_diff_paise bigint not null,
  status public.month_status not null default 'open',
  closed_at timestamptz,
  closed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (group_id, month_number),
  unique (group_id, winner_seat_id),
  unique (group_id, id),
  foreign key (group_id, winner_seat_id) references public.seats (group_id, id),
  check (
    (type = 'auction' and auction_paise >= commission_paise and auction_paise < chit_value_paise
      and payout_paise = chit_value_paise - auction_paise)
    or (type = 'company' and auction_paise = 0 and commission_paise = 0
      and payout_paise = chit_value_paise)
  )
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  month_id uuid not null,
  seat_id uuid not null,
  member_id uuid not null references public.members (id), -- holder when billed
  amount_paise bigint not null check (amount_paise >= 0),
  created_at timestamptz not null default now(),
  unique (month_id, seat_id),
  foreign key (group_id, month_id) references public.months (group_id, id),
  foreign key (group_id, seat_id) references public.seats (group_id, id)
);
create index on public.bills (seat_id);
create index on public.bills (member_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  amount_paise bigint not null check (amount_paise > 0),
  paid_on date not null,
  mode public.payment_mode not null,
  reference text,
  entered_by uuid not null references public.profiles (id),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancel_reason text,
  created_at timestamptz not null default now(),
  check ((cancelled_at is null) = (cancel_reason is null))
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts (id),
  bill_id uuid not null references public.bills (id),
  amount_paise bigint not null check (amount_paise > 0),
  created_at timestamptz not null default now(),
  unique (receipt_id, bill_id)
);
create index on public.payments (bill_id);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  month_id uuid not null references public.months (id),
  amount_paise bigint not null check (amount_paise > 0),
  paid_on date not null,
  mode public.payment_mode not null,
  reference text,
  entered_by uuid not null references public.profiles (id),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancel_reason text,
  created_at timestamptz not null default now(),
  check ((cancelled_at is null) = (cancel_reason is null))
);
create index on public.payouts (month_id);

create table public.change_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  at timestamptz not null default now(),
  table_name text not null,
  record_id uuid not null,
  action text not null,
  old_value jsonb,
  new_value jsonb,
  reason text
);

-- Change log and protection ---------------------------------------------------

create function private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if v_old is distinct from v_new then
    insert into public.change_log (user_id, table_name, record_id, action, old_value, new_value, reason)
    values (auth.uid(), tg_table_name, coalesce(v_new ->> 'id', v_old ->> 'id')::uuid,
      lower(tg_op), v_old, v_new, nullif(current_setting('chitu.reason', true), ''));
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'members', 'groups', 'commission_rates',
    'months', 'receipts', 'payments', 'payouts'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
      for each row execute function private.log_change()', t || '_log', t);
  end loop;
  -- Creating seats and bills is implied by the group and month entries.
  foreach t in array array['seats', 'bills'] loop
    execute format('create trigger %I after update or delete on public.%I
      for each row execute function private.log_change()', t || '_log', t);
  end loop;
end $$;

create function private.refuse() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'NEVER_DELETE';
end $$;

create trigger receipts_keep before delete on public.receipts
  for each row execute function private.refuse();
create trigger payments_keep before update or delete on public.payments
  for each row execute function private.refuse();
create trigger payouts_keep before delete on public.payouts
  for each row execute function private.refuse();
create trigger change_log_keep before update or delete on public.change_log
  for each row execute function private.refuse();

-- Once a group has months, a seat changes hands only through transfer_seat.
create function private.guard_seat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is distinct from old.member_id
     and exists (select 1 from public.months where group_id = old.group_id)
     and (new.member_id is null or coalesce(current_setting('chitu.transfer', true), '') <> 'on')
  then
    raise exception 'TRANSFER_NEEDS_REASON';
  end if;
  return new;
end $$;
create trigger seats_guard before update of member_id on public.seats
  for each row execute function private.guard_seat();

create function private.guard_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.months where group_id = old.id) then
    return new;
  end if;
  if new.start_month <> old.start_month then
    raise exception 'START_MONTH_LOCKED';
  end if;
  if (new.company_month_number is distinct from old.company_month_number
       or new.company_seat_id is distinct from old.company_seat_id)
     and coalesce(current_setting('chitu.correction', true), '') <> 'on'
     and (
       exists (select 1 from public.months where group_id = old.id
         and month_number in (old.company_month_number, new.company_month_number))
       or exists (select 1 from public.months where group_id = old.id
         and winner_seat_id = new.company_seat_id)
     )
  then
    raise exception 'COMPANY_LOCKED';
  end if;
  return new;
end $$;
create trigger groups_guard before update on public.groups
  for each row execute function private.guard_group();

-- Access ----------------------------------------------------------------------

-- A collector also sees former holders whose old bills are still on their seats.
create or replace function private.collects_member(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_collector() and (
    exists (select 1 from public.seats
      where collector_id = (select auth.uid())
        and (member_id = p_member or collected_through = p_member))
    or exists (select 1 from public.bills b join public.seats s on s.id = b.seat_id
      where s.collector_id = (select auth.uid()) and b.member_id = p_member))
$$;

create function private.collects_seat(p_seat uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_collector() and exists (
    select 1 from public.seats where id = p_seat and collector_id = (select auth.uid()))
$$;

create function private.collects_bill(p_bill uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.collects_seat((select seat_id from public.bills where id = p_bill))
$$;

create function private.collects_receipt(p_receipt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments p
    where p.receipt_id = p_receipt and private.collects_bill(p.bill_id))
$$;

grant execute on function private.collects_seat(uuid), private.collects_bill(uuid),
  private.collects_receipt(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['months', 'bills', 'receipts', 'payments', 'payouts', 'change_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (private.is_owner())', t || '_owner_read', t);
  end loop;
end $$;

create policy months_collector_read on public.months for select to authenticated
  using (private.collects_in_group(group_id));
create policy bills_collector_read on public.bills for select to authenticated
  using (private.collects_seat(seat_id));
create policy payments_collector_read on public.payments for select to authenticated
  using (private.collects_bill(bill_id));
create policy receipts_collector_read on public.receipts for select to authenticated
  using (private.collects_receipt(id));

-- Views: balances are always worked out, never stored -------------------------

create view public.bill_status with (security_invoker = true) as
select
  b.id, b.group_id, g.name as group_name, b.month_id, m.month_number, m.month_date, m.due_date,
  b.seat_id, s.seat_number, b.member_id, holder.name as member_name,
  p.payer_id, payer.name as payer_name,
  b.amount_paise,
  paid.paise as paid_paise,
  b.amount_paise - paid.paise as balance_paise,
  case
    when paid.paise >= b.amount_paise then 'paid'
    when paid.paise > 0 then 'part_paid'
    else 'pending'
  end as status
from public.bills b
join public.groups g on g.id = b.group_id
join public.months m on m.id = b.month_id
join public.seats s on s.id = b.seat_id
cross join lateral (
  -- "Pays through" follows the seat, except for bills of a former holder.
  select case when b.member_id = s.member_id
    then coalesce(s.collected_through, b.member_id) else b.member_id end as payer_id
) p
left join public.members holder on holder.id = b.member_id
left join public.members payer on payer.id = p.payer_id
cross join lateral (
  select coalesce(sum(pm.amount_paise), 0)::bigint as paise
  from public.payments pm join public.receipts r on r.id = pm.receipt_id
  where pm.bill_id = b.id and r.cancelled_at is null
) paid;

create view public.month_totals with (security_invoker = true) as
select month_id, group_id,
  sum(amount_paise)::bigint as billed_paise,
  sum(paid_paise)::bigint as collected_paise,
  sum(balance_paise)::bigint as pending_paise
from public.bill_status
group by month_id, group_id;

create view public.group_totals with (security_invoker = true) as
select group_id,
  sum(amount_paise)::bigint as billed_paise,
  sum(paid_paise)::bigint as collected_paise,
  sum(balance_paise)::bigint as pending_paise
from public.bill_status
group by group_id;

revoke all on public.bill_status, public.month_totals, public.group_totals from anon, authenticated;
grant select on public.bill_status, public.month_totals, public.group_totals to authenticated, service_role;

-- Helpers ---------------------------------------------------------------------

create function private.require_owner() returns void
language plpgsql set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'OWNER_ONLY' using errcode = '42501';
  end if;
end $$;

create function private.require_reason(p_reason text) returns void
language plpgsql set search_path = '' as $$
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'REASON_REQUIRED';
  end if;
  perform set_config('chitu.reason', btrim(p_reason), true);
end $$;

create function private.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

create function private.bill_paid(p_bill uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(p.amount_paise), 0)::bigint
  from public.payments p join public.receipts r on r.id = p.receipt_id
  where p.bill_id = p_bill and r.cancelled_at is null
$$;

create function private.payout_paid(p_month uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(amount_paise), 0)::bigint
  from public.payouts where month_id = p_month and cancelled_at is null
$$;

-- Auction ---------------------------------------------------------------------

-- Creates the month and every seat's bill. p_expected_due_paise is what the
-- owner saw on screen: if the database works out anything else, nothing is saved.
create function public.confirm_month(
  p_group uuid,
  p_month_number int,
  p_winner_seat uuid,
  p_auction_paise bigint,
  p_expected_due_paise bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
  f record;
  v_company boolean;
  v_bps int;
  v_date date;
  v_month uuid;
begin
  perform private.require_owner();
  select * into g from public.groups where id = p_group for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if p_month_number <> (select count(*) + 1 from public.months where group_id = p_group)
     or p_month_number > g.seat_count then
    raise exception 'WRONG_MONTH';
  end if;
  if exists (select 1 from public.seats where group_id = p_group and member_id is null) then
    raise exception 'SEATS_EMPTY';
  end if;
  if not exists (select 1 from public.seats where id = p_winner_seat and group_id = p_group) then
    raise exception 'NOT_FOUND';
  end if;
  if exists (select 1 from public.months where group_id = p_group and winner_seat_id = p_winner_seat) then
    raise exception 'ALREADY_WON';
  end if;

  v_company := g.company_month_number is not distinct from p_month_number;
  if v_company then
    if g.company_seat_id is null then raise exception 'NO_COMPANY_SEAT'; end if;
    if p_winner_seat <> g.company_seat_id or p_auction_paise is not null then
      raise exception 'COMPANY_MONTH';
    end if;
  else
    if p_auction_paise is null then raise exception 'AUCTION_AMOUNT_NEEDED'; end if;
    if g.company_month_number > p_month_number and p_winner_seat = g.company_seat_id then
      raise exception 'COMPANY_SEAT_RESERVED';
    end if;
  end if;

  select rate_bps into v_bps from public.commission_rates
  where group_id = p_group and from_month_number <= p_month_number
  order by from_month_number desc limit 1;

  select * into f from public.calc_month(g.chit_value_paise, g.seat_count, v_bps,
    p_auction_paise, g.rounding, g.rounding_unit_paise);
  if f.due_paise is distinct from p_expected_due_paise then
    raise exception 'DUE_MISMATCH';
  end if;

  v_date := (g.start_month + make_interval(months => p_month_number - 1))::date;

  insert into public.months (group_id, month_number, month_date, due_date, type,
    winner_seat_id, auction_paise, chit_value_paise, commission_bps, rounding,
    rounding_unit_paise, commission_paise, payout_paise, due_paise, kasir_paise,
    rounding_diff_paise)
  values (p_group, p_month_number, v_date,
    v_date + least(g.due_day,
      extract(day from v_date + interval '1 month' - interval '1 day')::int) - 1,
    case when v_company then 'company'::public.month_type else 'auction'::public.month_type end,
    p_winner_seat, coalesce(p_auction_paise, 0), g.chit_value_paise,
    case when v_company then 0 else v_bps end,
    g.rounding, g.rounding_unit_paise, f.commission_paise, f.payout_paise, f.due_paise,
    f.kasir_paise, f.rounding_diff_paise)
  returning id into v_month;

  insert into public.bills (group_id, month_id, seat_id, member_id, amount_paise)
  select p_group, v_month, s.id, s.member_id, f.due_paise
  from public.seats s where s.group_id = p_group;

  update public.groups set status = 'active' where id = p_group and status = 'draft';
  return v_month;
end $$;

-- Puts right a wrong winner or amount. The month must be open.
create function public.correct_month(
  p_month uuid,
  p_winner_seat uuid,
  p_auction_paise bigint,
  p_expected_due_paise bigint,
  p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.months;
  g public.groups;
  f record;
begin
  perform private.require_owner();
  perform private.require_reason(p_reason);
  select group_id into m.group_id from public.months where id = p_month;
  select * into g from public.groups where id = m.group_id for update;
  select * into m from public.months where id = p_month for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.status <> 'open' then raise exception 'MONTH_CLOSED'; end if;
  -- Holds off payments while the bills change.
  perform 1 from public.bills where month_id = p_month order by id for update;

  if not exists (select 1 from public.seats where id = p_winner_seat and group_id = m.group_id) then
    raise exception 'NOT_FOUND';
  end if;
  if exists (select 1 from public.months where group_id = m.group_id
      and winner_seat_id = p_winner_seat and id <> p_month) then
    raise exception 'ALREADY_WON';
  end if;
  if m.type = 'company' then
    if p_auction_paise is not null then raise exception 'COMPANY_MONTH'; end if;
  else
    if p_auction_paise is null then raise exception 'AUCTION_AMOUNT_NEEDED'; end if;
    if g.company_month_number > m.month_number and p_winner_seat = g.company_seat_id then
      raise exception 'COMPANY_SEAT_RESERVED';
    end if;
  end if;

  -- Same chit value, rate and rounding as when the month was confirmed.
  select * into f from public.calc_month(m.chit_value_paise, g.seat_count, m.commission_bps,
    p_auction_paise, m.rounding, m.rounding_unit_paise);
  if f.due_paise is distinct from p_expected_due_paise then
    raise exception 'DUE_MISMATCH';
  end if;

  if exists (select 1 from public.bills b where b.month_id = p_month
      and private.bill_paid(b.id) > f.due_paise) then
    raise exception 'PAID_MORE_THAN_NEW_DUE';
  end if;
  if private.payout_paid(p_month) > 0 and p_winner_seat <> m.winner_seat_id then
    raise exception 'PAYOUT_ALREADY_MADE';
  end if;
  if private.payout_paid(p_month) > f.payout_paise then
    raise exception 'PAID_MORE_THAN_NEW_PAYOUT';
  end if;

  update public.months set
    winner_seat_id = p_winner_seat, auction_paise = coalesce(p_auction_paise, 0),
    commission_paise = f.commission_paise, payout_paise = f.payout_paise,
    due_paise = f.due_paise, kasir_paise = f.kasir_paise,
    rounding_diff_paise = f.rounding_diff_paise
  where id = p_month;
  update public.bills set amount_paise = f.due_paise where month_id = p_month;

  if m.type = 'company' then
    perform set_config('chitu.correction', 'on', true);
    update public.groups set company_seat_id = p_winner_seat where id = g.id;
    perform set_config('chitu.correction', '', true);
  end if;
end $$;

-- Payments --------------------------------------------------------------------

-- One handover of money, split across bills: [{"bill_id": .., "amount_paise": ..}]
create function public.record_receipt(
  p_request_id uuid,
  p_allocations jsonb,
  p_paid_on date,
  p_mode public.payment_mode,
  p_reference text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_owner boolean := private.is_owner();
  v_count int;
  v_total bigint;
  v_receipt uuid;
  v_existing public.receipts;
begin
  if not (v_owner or private.is_collector()) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select count(*), sum(x.amount_paise) into v_count, v_total
  from jsonb_to_recordset(p_allocations) as x(bill_id uuid, amount_paise bigint);
  if v_count = 0 or exists (
    select 1 from jsonb_to_recordset(p_allocations) as x(bill_id uuid, amount_paise bigint)
    where x.bill_id is null or x.amount_paise is null or x.amount_paise <= 0
  ) then
    raise exception 'BAD_AMOUNT';
  end if;

  -- Locked in id order, so two people recording at once wait for each other.
  perform 1 from public.bills b
  where b.id in (select (e ->> 'bill_id')::uuid from jsonb_array_elements(p_allocations) e)
  order by b.id for update;

  -- The same tap sent twice returns the first receipt.
  select * into v_existing from public.receipts where request_id = p_request_id;
  if found then
    if v_existing.entered_by = auth.uid() and v_existing.amount_paise = v_total then
      return v_existing.id;
    end if;
    raise exception 'DUPLICATE_REQUEST';
  end if;

  if (select count(distinct b.id) from jsonb_to_recordset(p_allocations) as x(bill_id uuid)
      join public.bills b on b.id = x.bill_id) <> v_count then
    raise exception 'BAD_BILL';
  end if;
  if not v_owner and exists (
    select 1 from jsonb_to_recordset(p_allocations) as x(bill_id uuid)
    where not private.collects_bill(x.bill_id)
  ) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  -- All the bills must be one member's: held by them or paid through them.
  if not exists (
    select 1
    from jsonb_to_recordset(p_allocations) as x(bill_id uuid)
    join public.bills b on b.id = x.bill_id
    join public.seats s on s.id = b.seat_id
    cross join lateral unnest(array[b.member_id,
      case when b.member_id = s.member_id then s.collected_through end]) as party(id)
    where party.id is not null
    group by party.id
    having count(distinct b.id) = v_count
  ) then
    raise exception 'DIFFERENT_MEMBERS';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_allocations) as x(bill_id uuid, amount_paise bigint)
    join public.bills b on b.id = x.bill_id
    where x.amount_paise > b.amount_paise - private.bill_paid(b.id)
  ) then
    raise exception 'MORE_THAN_DUE';
  end if;
  if p_paid_on is null or p_paid_on > private.today() then
    raise exception 'FUTURE_DATE';
  end if;

  insert into public.receipts (request_id, amount_paise, paid_on, mode, reference, entered_by)
  values (p_request_id, v_total, p_paid_on, p_mode, nullif(btrim(p_reference), ''), auth.uid())
  returning id into v_receipt;

  insert into public.payments (receipt_id, bill_id, amount_paise)
  select v_receipt, x.bill_id, x.amount_paise
  from jsonb_to_recordset(p_allocations) as x(bill_id uuid, amount_paise bigint);

  return v_receipt;
end $$;

create function public.cancel_receipt(p_receipt uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  perform private.require_reason(p_reason);
  update public.receipts
  set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(p_reason)
  where id = p_receipt and cancelled_at is null;
  if not found then raise exception 'ALREADY_CANCELLED'; end if;
end $$;

-- Payouts and closing ---------------------------------------------------------

create function public.record_payout(
  p_request_id uuid,
  p_month uuid,
  p_amount_paise bigint,
  p_paid_on date,
  p_mode public.payment_mode,
  p_reference text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m public.months;
  v_existing public.payouts;
  v_id uuid;
begin
  perform private.require_owner();
  select * into m from public.months where id = p_month for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  select * into v_existing from public.payouts where request_id = p_request_id;
  if found then
    if v_existing.month_id = p_month and v_existing.amount_paise = p_amount_paise then
      return v_existing.id;
    end if;
    raise exception 'DUPLICATE_REQUEST';
  end if;

  if m.status <> 'open' then raise exception 'MONTH_CLOSED'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if p_amount_paise > m.payout_paise - private.payout_paid(p_month) then
    raise exception 'MORE_THAN_PAYOUT';
  end if;
  if p_paid_on is null or p_paid_on > private.today() then raise exception 'FUTURE_DATE'; end if;

  insert into public.payouts (request_id, month_id, amount_paise, paid_on, mode, reference, entered_by)
  values (p_request_id, p_month, p_amount_paise, p_paid_on, p_mode,
    nullif(btrim(p_reference), ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create function public.cancel_payout(p_payout uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.months;
begin
  perform private.require_owner();
  perform private.require_reason(p_reason);
  select * into m from public.months
  where id = (select month_id from public.payouts where id = p_payout) for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.status <> 'open' then raise exception 'MONTH_CLOSED'; end if;
  update public.payouts
  set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(p_reason)
  where id = p_payout and cancelled_at is null;
  if not found then raise exception 'ALREADY_CANCELLED'; end if;
end $$;

-- Closing needs the payout paid in full. Unpaid bills can still be collected.
create function public.close_month(p_month uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.months;
  g public.groups;
begin
  perform private.require_owner();
  select * into g from public.groups
  where id = (select group_id from public.months where id = p_month) for update;
  select * into m from public.months where id = p_month for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.status <> 'open' then raise exception 'MONTH_CLOSED'; end if;
  if private.payout_paid(p_month) <> m.payout_paise then raise exception 'PAYOUT_NOT_PAID'; end if;

  update public.months set status = 'closed', closed_at = now(), closed_by = auth.uid()
  where id = p_month;
  if (select count(*) from public.months where group_id = g.id and status = 'closed') = g.seat_count then
    update public.groups set status = 'completed' where id = g.id;
  end if;
end $$;

create function public.reopen_month(p_month uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
begin
  perform private.require_owner();
  perform private.require_reason(p_reason);
  update public.months set status = 'open', closed_at = null, closed_by = null
  where id = p_month and status = 'closed'
  returning group_id into v_group;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.groups set status = 'active' where id = v_group and status = 'completed';
end $$;

-- A seat moves to another member. Bills already raised stay with the old one.
create function public.transfer_seat(
  p_seat uuid, p_member uuid, p_collected_through uuid, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  perform private.require_reason(p_reason);
  if p_member is null then raise exception 'NOT_FOUND'; end if;
  perform 1 from public.groups
  where id = (select group_id from public.seats where id = p_seat) for update;
  perform set_config('chitu.transfer', 'on', true);
  update public.seats set member_id = p_member, collected_through = p_collected_through
  where id = p_seat;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform set_config('chitu.transfer', '', true);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'confirm_month(uuid, int, uuid, bigint, bigint)',
    'correct_month(uuid, uuid, bigint, bigint, text)',
    'record_receipt(uuid, jsonb, date, public.payment_mode, text)',
    'cancel_receipt(uuid, text)',
    'record_payout(uuid, uuid, bigint, date, public.payment_mode, text)',
    'cancel_payout(uuid, text)',
    'close_month(uuid)',
    'reopen_month(uuid, text)',
    'transfer_seat(uuid, uuid, uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
