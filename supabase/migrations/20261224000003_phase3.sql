-- Phase 3: import of old Excel history.
-- Old figures are kept as they were actually charged, even where they break the rules.

alter type public.payment_mode add value 'imported';

create type public.month_source as enum ('app', 'import');

alter table public.months
  add column source public.month_source not null default 'app',
  add column calculated_due_paise bigint; -- import only: what the formula gives

-- The calculation rules bind months made in the app. Imported history is exempt,
-- but can never pay out a negative amount.
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.months'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%company%';
  execute format('alter table public.months drop constraint %I', c);
end $$;

alter table public.months add constraint months_rules check (
  payout_paise >= 0 and (
    source = 'import'
    or (type = 'auction' and auction_paise >= commission_paise and auction_paise < chit_value_paise
      and payout_paise = chit_value_paise - auction_paise)
    or (type = 'company' and auction_paise = 0 and commission_paise = 0
      and payout_paise = chit_value_paise)
  )
);

-- The mode "imported" belongs to history only.
create function private.guard_imported_mode() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.mode::text = 'imported' and coalesce(current_setting('chitu.import', true), '') <> 'on' then
    raise exception 'BAD_MODE';
  end if;
  return new;
end $$;
create trigger receipts_mode before insert on public.receipts
  for each row execute function private.guard_imported_mode();
create trigger payouts_mode before insert on public.payouts
  for each row execute function private.guard_imported_mode();

-- One sheet, one transaction. See src/lib/import/analyse.ts for the shape of p.
create function public.import_group(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
  v_chit bigint := (p ->> 'chit_value_paise')::bigint;
  v_seats int := (p ->> 'seat_count')::int;
  v_start date := (p ->> 'start_month')::date;
  v_due_day int := (p ->> 'due_day')::int;
  v_rounding public.rounding_mode := (p ->> 'rounding')::public.rounding_mode;
  v_company int := (p ->> 'company_month_number')::int;
  v_member_ids jsonb := '{}';
  v_seat_ids uuid[] := '{}';
  v_id uuid;
  v_member uuid;
  item jsonb;
  m jsonb;
  f record;
  v_month uuid;
  v_bill uuid;
  v_receipt uuid;
  v_n int := 0;
  v_type public.month_type;
  v_bps int;
  v_commission bigint;
  v_auction bigint;
  v_due bigint;
  v_payout bigint;
  v_paid bigint;
  v_date date;
  v_due_date date;
  v_payout_done boolean;
  v_total_billed bigint := 0;
  v_total_paid bigint := 0;
  i int;
begin
  perform private.require_owner();
  if exists (select 1 from public.groups where lower(btrim(name)) = lower(btrim(p ->> 'name'))) then
    raise exception 'DUPLICATE_GROUP';
  end if;
  if jsonb_array_length(p -> 'seats') <> v_seats or jsonb_array_length(p -> 'months') > v_seats then
    raise exception 'BAD_IMPORT';
  end if;
  perform set_config('chitu.reason', 'Excel import', true);
  perform set_config('chitu.import', 'on', true);

  insert into public.groups (name, chit_value_paise, seat_count, start_month, due_day, rounding,
    company_month_number, status)
  values (btrim(p ->> 'name'), v_chit, v_seats, v_start, v_due_day, v_rounding, v_company, 'draft')
  returning id into v_group;

  insert into public.commission_rates (group_id, rate_bps, from_month_number)
  select v_group, (r ->> 'bps')::int, (r ->> 'from')::int from jsonb_array_elements(p -> 'rates') r;

  for item in select * from jsonb_array_elements(p -> 'members') loop
    v_member := (item ->> 'member_id')::uuid;
    if v_member is null then
      insert into public.members (name) values (btrim(item ->> 'name')) returning id into v_member;
    end if;
    v_member_ids := v_member_ids || jsonb_build_object(item ->> 'key', v_member);
  end loop;

  for i in 1 .. v_seats loop
    v_member := (v_member_ids ->> (p -> 'seats' ->> (i - 1)))::uuid;
    if v_member is null then raise exception 'BAD_IMPORT'; end if;
    insert into public.seats (group_id, seat_number, member_id) values (v_group, i, v_member)
    returning id into v_id;
    v_seat_ids := v_seat_ids || v_id;
  end loop;

  for m in select * from jsonb_array_elements(p -> 'months') loop
    v_n := v_n + 1;
    if (m ->> 'month_number')::int <> v_n or jsonb_array_length(m -> 'payments') <> v_seats then
      raise exception 'BAD_IMPORT';
    end if;
    v_type := case when v_company is not distinct from v_n then 'company' else 'auction' end;
    select rate_bps into v_bps from public.commission_rates
    where group_id = v_group and from_month_number <= v_n
    order by from_month_number desc limit 1;
    if v_bps is null then raise exception 'BAD_IMPORT'; end if;

    v_auction := case when v_type = 'company' then 0 else (m ->> 'auction_paise')::bigint end;
    v_commission := case when v_type = 'company' then 0 else (2 * v_chit * v_bps + 10000) / 20000 end;
    v_payout := v_chit - v_auction;
    v_due := (m ->> 'due_paise')::bigint;
    v_date := (m ->> 'month_date')::date;
    v_due_date := v_date + least(v_due_day,
      extract(day from v_date + interval '1 month' - interval '1 day')::int) - 1;
    v_payout_done := (m ->> 'payout_paid')::boolean or v_payout = 0;

    -- What the formula gives, where it can give anything at all.
    f := null;
    if v_type = 'company' or (v_auction >= v_commission and v_auction < v_chit) then
      select * into f from public.calc_month(v_chit, v_seats, v_bps,
        case when v_type = 'company' then null else v_auction end, v_rounding, 100);
    end if;

    insert into public.months (group_id, month_number, month_date, due_date, type, winner_seat_id,
      auction_paise, chit_value_paise, commission_bps, rounding, rounding_unit_paise,
      commission_paise, payout_paise, due_paise, kasir_paise, rounding_diff_paise,
      status, closed_at, closed_by, source, calculated_due_paise)
    values (v_group, v_n, v_date, v_due_date, v_type, v_seat_ids[(m ->> 'winner_seat')::int],
      v_auction, v_chit, case when v_type = 'company' then 0 else v_bps end, v_rounding, 100,
      v_commission, v_payout, v_due, (m ->> 'kasir_paise')::bigint,
      v_due * v_seats - (v_payout + v_commission),
      case when v_payout_done then 'closed' else 'open' end::public.month_status,
      case when v_payout_done then now() end, case when v_payout_done then auth.uid() end,
      'import', case when f is null then null else f.due_paise end)
    returning id into v_month;

    for i in 1 .. v_seats loop
      v_paid := (m -> 'payments' ->> (i - 1))::bigint;
      if v_paid < 0 or v_paid > v_due then raise exception 'MORE_THAN_DUE'; end if;
      insert into public.bills (group_id, month_id, seat_id, member_id, amount_paise)
      values (v_group, v_month, v_seat_ids[i],
        (v_member_ids ->> (p -> 'seats' ->> (i - 1)))::uuid, v_due)
      returning id into v_bill;
      v_total_billed := v_total_billed + v_due;
      if v_paid > 0 then
        insert into public.receipts (request_id, amount_paise, paid_on, mode, entered_by)
        values (gen_random_uuid(), v_paid, v_due_date, 'imported', auth.uid())
        returning id into v_receipt;
        insert into public.payments (receipt_id, bill_id, amount_paise) values (v_receipt, v_bill, v_paid);
        v_total_paid := v_total_paid + v_paid;
      end if;
    end loop;

    if (m ->> 'payout_paid')::boolean and v_payout > 0 then
      insert into public.payouts (request_id, month_id, amount_paise, paid_on, mode, reference, entered_by)
      values (gen_random_uuid(), v_month, v_payout, v_due_date, 'imported',
        nullif(btrim(m ->> 'paid_to'), ''), auth.uid());
    end if;
  end loop;

  -- The totals the owner approved on screen must be the totals saved.
  if v_total_billed <> (p ->> 'expected_billed_paise')::bigint
     or v_total_paid <> (p ->> 'expected_paid_paise')::bigint then
    raise exception 'TOTALS_MISMATCH';
  end if;

  perform set_config('chitu.correction', 'on', true);
  update public.groups set
    company_seat_id = (select winner_seat_id from public.months
      where group_id = v_group and month_number = v_company),
    status = case
      when (select count(*) from public.months where group_id = v_group and status = 'closed') = v_seats
        then 'completed'
      when v_n > 0 then 'active'
      else 'draft'
    end::public.group_status
  where id = v_group;

  perform set_config('chitu.correction', '', true);
  perform set_config('chitu.import', '', true);
  return v_group;
end $$;

revoke all on function public.import_group(jsonb) from public, anon;
grant execute on function public.import_group(jsonb) to authenticated;
