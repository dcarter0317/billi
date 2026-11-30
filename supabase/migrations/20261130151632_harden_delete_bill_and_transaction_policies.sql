-- Follow up to the baseline (spec 0004), from review findings on PR 9.

-- 1. delete_bill: lock the bill row before detaching or deleting its payments, so a payment
--    committed by another session mid delete cannot be removed by the cascade without notice.
--    Same signature, language, search_path and invoker rights; create or replace keeps the grants.
create or replace function public.delete_bill (
  p_bill_id      uuid,
  p_keep_history boolean
)
  returns void
  language plpgsql
  set search_path to ''
as $function$
begin
  perform 1 from public.bills where id = p_bill_id for update;
  if not found then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;

  if p_keep_history then
    update public.transactions set bill_id = null where bill_id = p_bill_id;
  else
    delete from public.transactions where bill_id = p_bill_id;
  end if;

  delete from public.bills where id = p_bill_id;
  if not found then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
end;
$function$;

-- 2. requesting_user_id: treat an empty claims setting as no claims. After a rolled back
--    set_config in the same session the setting stays registered as '', and casting '' to jsonb fails.
create or replace function public.requesting_user_id()
  returns text
  language sql
  stable
as $function$
    SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::TEXT;
$function$;

-- 3. transactions: a payment may only point at a bill the same user owns.
--    Production had 0 cross owner links when this was written (checked 2026-11-30).
drop policy "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions" on public.transactions
  for insert to public
  with check (
    user_id = public.requesting_user_id()
    and (bill_id is null or exists (
      select 1 from public.bills b
      where b.id = transactions.bill_id
        and b.user_id = public.requesting_user_id()
    ))
  );

drop policy "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions" on public.transactions
  for update to public
  using (user_id = public.requesting_user_id())
  with check (
    user_id = public.requesting_user_id()
    and (bill_id is null or exists (
      select 1 from public.bills b
      where b.id = transactions.bill_id
        and b.user_id = public.requesting_user_id()
    ))
  );

-- Clear any cross owner links last, after the policy changes have waited for in flight inserts,
-- so a link committed during the migration cannot be missed. A safety net: expected to change 0 rows.
update public.transactions t
set bill_id = null
where t.bill_id is not null
  and not exists (
    select 1 from public.bills b
    where b.id = t.bill_id and b.user_id = t.user_id
  );
