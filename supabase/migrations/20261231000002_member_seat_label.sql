-- Screens name a seat by its holder's member ID, so bills carry that ID.
-- member_seat tells the seats apart when one person holds several in a group.
create or replace view public.bill_status with (security_invoker = true) as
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
  end as status,
  holder.member_no,
  nth.seat as member_seat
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
  select case when count(*) > 1 and bool_or(x.id = b.seat_id)
    then count(*) filter (where x.seat_number <= s.seat_number)::int end as seat
  from public.seats x
  where x.group_id = b.group_id and x.member_id = b.member_id
) nth
cross join lateral (
  select coalesce(sum(pm.amount_paise), 0)::bigint as paise
  from public.payments pm join public.receipts r on r.id = pm.receipt_id
  where pm.bill_id = b.id and r.cancelled_at is null
) paid;

create or replace function public.bill_page(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member_id', m.id,
    'name', m.name,
    'upi_id', s.upi_id,
    'upi_payee_name', s.upi_payee_name,
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object(
        'group_name', b.group_name, 'seat_number', b.seat_number, 'member_no', b.member_no, 'member_seat', b.member_seat, 'month_number', b.month_number,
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
