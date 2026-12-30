-- Automatic SMS reminders: an on/off switch and a record of every message.

alter table public.settings add column sms_enabled boolean not null default false;
grant update (sms_enabled) on public.settings to authenticated;

create table public.sms_reminders (
  id uuid primary key default gen_random_uuid(),
  run_date date not null,
  slot text not null check (slot in ('morning', 'evening')),
  member_id uuid not null references public.members (id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  status text not null default 'sending'
    check (status in ('sending', 'queued', 'sent', 'delivered', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  -- One message per person in each slot, however often the timer fires.
  unique (run_date, slot, member_id)
);

alter table public.sms_reminders enable row level security;
revoke all on public.sms_reminders from anon, authenticated;
grant select on public.sms_reminders to authenticated;
grant all on public.sms_reminders to service_role;
create policy sms_reminders_owner_read on public.sms_reminders for select to authenticated
  using (private.is_owner());

create or replace function public.export_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tables jsonb := '{}';
  v_rows jsonb;
  t text;
begin
  perform private.require_owner();
  foreach t in array array['profiles', 'members', 'groups', 'commission_rates', 'seats',
    'months', 'bills', 'receipts', 'payments', 'payouts', 'settings', 'member_bill_links',
    'change_log', 'sms_reminders'] loop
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
