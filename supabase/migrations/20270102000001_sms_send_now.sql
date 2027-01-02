-- A message sent by hand has no slot. Empty slots never clash, so it can be sent again,
-- while the timer's messages stay limited to one per person in each slot.
alter table public.sms_reminders alter column slot drop not null;
