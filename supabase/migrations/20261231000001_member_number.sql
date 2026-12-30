-- Every person gets their own ID number. It is given automatically, never changes
-- and is never used again. Existing members are numbered in the order they were added.
alter table public.members add column member_no integer;

update public.members m set member_no = n.n
from (select id, row_number() over (order by created_at, name, id) as n from public.members) n
where n.id = m.id;

alter table public.members
  alter column member_no set not null,
  alter column member_no add generated always as identity,
  add constraint members_member_no_key unique (member_no);

select setval(pg_get_serial_sequence('public.members', 'member_no'),
  coalesce((select max(member_no) from public.members), 0) + 1, false);
