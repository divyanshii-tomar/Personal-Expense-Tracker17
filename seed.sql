-- Personal Expense Tracker — Seed Data Script
-- Usage:
--   1. Create or log in as a user via Supabase Auth (or find an existing user UUID in auth.users).
--   2. Replace '00000000-0000-0000-0000-000000000000' below with your target user's UUID,
--      OR run inside Supabase SQL Editor when testing with a specific auth.users.id.
--
-- Amounts are stored in integer paise:
--   ₹1,000.00 = 100000 paise
--   ₹125.00   = 12500 paise

DO $$
DECLARE
  v_user_id UUID := '00000000-0000-0000-0000-000000000000';
BEGIN
  IF v_user_id = '00000000-0000-0000-0000-000000000000' THEN
    SELECT id INTO v_user_id FROM auth.users ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No user found in auth.users. Register a user first before running seed.sql.';
  END IF;

  PERFORM public.seed_default_categories_for_user(v_user_id);

  -- Required core demonstration records: ₹1000 income + ₹125 expense = ₹875 balance
  INSERT INTO public.transactions (user_id, type, amount_paise, category, occurred_on, note)
  VALUES
    (v_user_id, 'income', 100000, 'Allowance', CURRENT_DATE, 'Monthly student allowance'),
    (v_user_id, 'expense', 12500, 'Food & Dining', CURRENT_DATE, 'Campus canteen lunch & chai');
END $$;
