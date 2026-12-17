-- Add every customer email from bookings to the mailing list (subscribers). Run once in Supabase -> SQL Editor. Safe to run again.
-- Anyone who already unsubscribed stays unsubscribed (their row is left untouched).
insert into public.subscribers (email, name, source)
select distinct on (lower(trim(email))) lower(trim(email)), nullif(trim(name), ''), 'booking'
from public.bookings
where email is not null and trim(email) like '%_@_%._%'
order by lower(trim(email)), created_at desc
on conflict (email) do nothing;

-- CHECK: how many people are on the list now
select count(*) as total, count(*) filter (where unsubscribed_at is null) as active, count(*) filter (where source = 'booking') as from_bookings from public.subscribers;
