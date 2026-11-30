-- Local seed data (spec 0004). Fake users only, never real data.
-- Loaded by `npm run db:reset`. Two users, each with one profile, three bills
-- (one installment bill) and two payment records.

insert into public.profiles (id, email, full_name) values
  ('user_seed_a', 'seed.a@example.com', 'Seed User A'),
  ('user_seed_b', 'seed.b@example.com', 'Seed User B');

insert into public.bills
  (id, user_id, title, amount, due_date, is_paid, is_cleared, cleared_date, category, "order", occurrence, is_recurring,
   total_installments, paid_installments, total_installment_amount, installment_start_date, installment_end_date,
   installment_recurrence, remaining_balance)
values
  -- User A
  ('a0000000-0000-4000-8000-000000000001', 'user_seed_a', 'Rent', 1200.00, current_date + 5, false, false, null, 'Housing', 0, 'Every Month', true,
   null, null, null, null, null, null, null),
  ('a0000000-0000-4000-8000-000000000002', 'user_seed_a', 'Electric', 85.50, current_date - 3, true, false, null, 'Utilities', 1, 'Every Month', true,
   null, null, null, null, null, null, null),
  ('a0000000-0000-4000-8000-000000000003', 'user_seed_a', 'Laptop plan', 100.00, current_date + 10, false, false, null, 'Shopping', 2, 'Installments', false,
   6, 2, 600.00, current_date - 60, current_date + 120, 'Every Month', 400.00),
  -- User B
  ('b0000000-0000-4000-8000-000000000001', 'user_seed_b', 'Internet', 60.00, current_date + 2, false, false, null, 'Utilities', 0, 'Every Month', true,
   null, null, null, null, null, null, null),
  ('b0000000-0000-4000-8000-000000000002', 'user_seed_b', 'Gym', 30.00, current_date - 8, true, true, current_date - 7, 'Health', 1, 'Every Month', true,
   null, null, null, null, null, null, null),
  ('b0000000-0000-4000-8000-000000000003', 'user_seed_b', 'Car loan', 250.00, current_date + 14, false, false, null, 'Transport', 2, 'Installments', false,
   12, 4, 3000.00, current_date - 120, current_date + 240, 'Every Month', 2000.00);

insert into public.transactions
  (id, user_id, bill_id, title, amount, category, settlement_type, transaction_date)
values
  ('a1000000-0000-4000-8000-000000000001', 'user_seed_a', 'a0000000-0000-4000-8000-000000000002', 'Electric', 85.50, 'Utilities', 'PAID', now() - interval '3 days'),
  ('a1000000-0000-4000-8000-000000000002', 'user_seed_a', 'a0000000-0000-4000-8000-000000000003', 'Laptop plan', 100.00, 'Shopping', 'PAID', now() - interval '30 days'),
  ('b1000000-0000-4000-8000-000000000001', 'user_seed_b', 'b0000000-0000-4000-8000-000000000002', 'Gym', 30.00, 'Health', 'CLEARED', now() - interval '7 days'),
  ('b1000000-0000-4000-8000-000000000002', 'user_seed_b', 'b0000000-0000-4000-8000-000000000003', 'Car loan', 250.00, 'Transport', 'PAID', now() - interval '20 days');
