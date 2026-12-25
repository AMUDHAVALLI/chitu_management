-- Phase 4: settings, private bill links, and the public bill page.

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  only_row boolean not null default true unique check (only_row),
  upi_id text not null default '',
  upi_payee_name text not null default '',
  whatsapp_template text not null default E'Hello {name},\nYour pending chit dues: {total}\n{details}\n\nView and pay: {link}'
);
insert into public.settings default values;

create table public.member_bill_links (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.members (id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);

create trigger settings_log after update on public.settings
  for each row execute function private.log_change();

alter table public.settings enable row level security;
alter table public.member_bill_links enable row level security;
revoke all on public.settings, public.member_bill_links from anon, authenticated;
grant select, update (upi_id, upi_payee_name, whatsapp_template) on public.settings to authenticated;
grant select on public.member_bill_links to authenticated;
grant all on public.settings, public.member_bill_links to service_role;

create policy settings_owner_read on public.settings for select to authenticated
  using (private.is_owner());
create policy settings_owner_update on public.settings for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy bill_links_owner_read on public.member_bill_links for select to authenticated
  using (private.is_owner());

-- 32 random bytes, safe to put in an address.
create function private.new_token() returns text
language sql volatile set search_path = '' as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=')
$$;

-- Gives every listed member a link if they have none yet.
create function public.ensure_bill_links(p_members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  insert into public.member_bill_links (member_id, token)
  select id, private.new_token() from public.members where id = any (p_members)
  on conflict (member_id) do nothing;
end $$;

-- A new address for one member; the old one stops working at once.
create function public.reset_bill_link(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  update public.member_bill_links set token = private.new_token(), created_at = now()
  where member_id = p_member;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- The only thing someone who is not signed in can call. It returns the unpaid
-- bills that one person pays, and nothing else: no phone numbers, no other members.
create function public.bill_page(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member_id', m.id,
    'name', m.name,
    'upi_id', s.upi_id,
    'upi_payee_name', s.upi_payee_name,
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object(
        'group_name', b.group_name, 'seat_number', b.seat_number, 'month_number', b.month_number,
        'month_date', b.month_date, 'due_date', b.due_date, 'member_id', b.member_id,
        'member_name', b.member_name, 'amount_paise', b.amount_paise,
        'paid_paise', b.paid_paise, 'balance_paise', b.balance_paise
      ) order by b.month_date, b.group_name, b.seat_number)
      from public.bill_status b
      where b.payer_id = m.id and b.balance_paise > 0), '[]'::jsonb)
  )
  from public.member_bill_links l
  join public.members m on m.id = l.member_id
  cross join public.settings s
  where l.token = p_token
$$;

revoke all on function public.ensure_bill_links(uuid[]), public.reset_bill_link(uuid),
  public.bill_page(text) from public, anon;
grant execute on function public.ensure_bill_links(uuid[]), public.reset_bill_link(uuid) to authenticated;
grant execute on function public.bill_page(text) to anon, authenticated;
