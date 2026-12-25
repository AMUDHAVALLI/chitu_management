-- Phase 5: backup export, and a guard so the business cannot lock itself out.

create function private.guard_last_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and old.active and not new.active and not exists (
    select 1 from public.profiles where role = 'owner' and active and id <> old.id
  ) then
    raise exception 'LAST_OWNER';
  end if;
  return new;
end $$;
create trigger profiles_last_owner before update of active on public.profiles
  for each row execute function private.guard_last_owner();

-- Everything, read in one snapshot so that the figures agree with each other.
-- "stable" makes every query inside see the same moment.
-- scripts/restore.mjs loads it back. Passwords are not included.
create function public.export_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tables jsonb := '{}';
  v_rows jsonb;
  t text;
begin
  perform private.require_owner();
  foreach t in array array['profiles', 'members', 'groups', 'commission_rates', 'seats',
    'months', 'bills', 'receipts', 'payments', 'payouts', 'settings', 'member_bill_links',
    'change_log'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t)
      into v_rows;
    v_tables := v_tables || jsonb_build_object(t, v_rows);
  end loop;

  return jsonb_build_object(
    'format', 1,
    'exported_at', now(),
    'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email) order by u.id), '[]')
      from auth.users u join public.profiles p on p.id = u.id),
    'tables', v_tables,
    -- Restoring compares these, so a short or damaged file cannot pass unnoticed.
    'checks', jsonb_build_object(
      'billed_paise', (select coalesce(sum(amount_paise), 0) from public.bills),
      'paid_paise', (select coalesce(sum(p.amount_paise), 0) from public.payments p
        join public.receipts r on r.id = p.receipt_id where r.cancelled_at is null),
      'payout_paise', (select coalesce(sum(amount_paise), 0) from public.payouts where cancelled_at is null))
  );
end $$;

revoke all on function public.export_backup() from public, anon;
grant execute on function public.export_backup() to authenticated;
