-- Run once in Supabase -> SQL Editor, AFTER the website update that selects named columns has been deployed.
-- Customers can already only read THEIR OWN booking rows (row level security by verified email).
-- This also hides internal columns (admin notes, Razorpay order id, reminder log, user id) from the customer's browser.
revoke select on public.bookings from anon, authenticated;
grant select (id, trek, trek_name, name, email, phone, travellers, sharing, travel_date, total_amount, advance_paid,
              balance_due, balance_paid_amount, balance_payment_id, razorpay_payment_id, status, cancel_requested_at, created_at)
  on public.bookings to authenticated;
-- (Row level security stays on; the policy "own bookings by email" still limits rows to the logged-in customer.)

-- CHECK: every row below should show rls_enabled = true
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by 1;
-- CHECK: list of who can read what
select tablename, policyname, cmd, qual from pg_policies where schemaname = 'public' order by 1;
