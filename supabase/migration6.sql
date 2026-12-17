-- Automatic invoices. Run once in Supabase -> SQL Editor (safe to run again).
-- Adds invoice columns to bookings and a function that hands out the next invoice number atomically.
-- Numbers look like TTI/26-27/0415. Manual invoices went up to 0414 (0413 Vishal / Ekta, 0414 Pratham Dwivedi), so the sequence starts at 415.
alter table public.bookings add column if not exists invoice_no text;
alter table public.bookings add column if not exists invoice_date date;
alter table public.bookings add column if not exists invoice_sent_at timestamptz;

create sequence if not exists public.tti_invoice_seq start 415;

create or replace function public.assign_invoice(p_id text, p_fy text) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update public.bookings
     set invoice_no = 'TTI/' || p_fy || '/' || lpad(nextval('public.tti_invoice_seq')::text, 4, '0'),
         invoice_date = (now() at time zone 'Asia/Kolkata')::date
   where id::text = p_id and invoice_no is null
   returning invoice_no into v;
  if v is null then select invoice_no into v from public.bookings where id::text = p_id; end if;
  return v;
end $$;

-- Only the server (service role) may create invoice numbers; browsers cannot.
revoke all on function public.assign_invoice(text, text) from public, anon, authenticated;
grant execute on function public.assign_invoice(text, text) to service_role;

-- CHECK: should list invoice_no, invoice_date, invoice_sent_at
select column_name from information_schema.columns where table_name = 'bookings' and column_name like 'invoice%';
