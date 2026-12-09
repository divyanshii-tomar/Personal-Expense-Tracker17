-- Personal Expense Tracker — Initial PostgreSQL Schema, Indexes, Constraints & RLS
-- Production PostgreSQL database schema with integer-paise precision and RLS

-- Enable UUID generation extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. CATEGORIES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 50),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Prevent duplicate category names (case-insensitive) per user and type
CREATE UNIQUE INDEX IF NOT EXISTS categories_user_name_type_unique_idx
  ON public.categories (user_id, lower(btrim(name)), type);

CREATE INDEX IF NOT EXISTS categories_user_type_idx
  ON public.categories (user_id, type);

-- ============================================================================
-- 2. TRANSACTIONS TABLE (amounts stored in integer paise: ₹1 = 100 paise)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  occurred_on DATE NOT NULL,
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactions_user_occurred_idx
  ON public.transactions (user_id, occurred_on DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS transactions_user_type_idx
  ON public.transactions (user_id, type);

CREATE INDEX IF NOT EXISTS transactions_user_category_idx
  ON public.transactions (user_id, category);

-- ============================================================================
-- 3. UPDATED_AT TRIGGER FOR TRANSACTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. AUTO-SEED DEFAULT CATEGORIES ON USER SIGNUP
-- ============================================================================
CREATE OR REPLACE FUNCTION public.seed_default_categories_for_user(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.categories (user_id, name, type)
  VALUES
    (target_user_id, 'Salary', 'income'),
    (target_user_id, 'Allowance', 'income'),
    (target_user_id, 'Freelance', 'income'),
    (target_user_id, 'Scholarship', 'income'),
    (target_user_id, 'Investment', 'income'),
    (target_user_id, 'Other Income', 'income'),
    (target_user_id, 'Food & Dining', 'expense'),
    (target_user_id, 'Transport', 'expense'),
    (target_user_id, 'Groceries', 'expense'),
    (target_user_id, 'Hostel & Rent', 'expense'),
    (target_user_id, 'Education', 'expense'),
    (target_user_id, 'Shopping', 'expense'),
    (target_user_id, 'Utilities', 'expense'),
    (target_user_id, 'Entertainment', 'expense'),
    (target_user_id, 'Health', 'expense'),
    (target_user_id, 'Other Expense', 'expense')
  ON CONFLICT DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_default_categories_for_user(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Categories RLS Policies
DROP POLICY IF EXISTS "Users can view their own categories" ON public.categories;
CREATE POLICY "Users can view their own categories"
  ON public.categories
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own categories" ON public.categories;
CREATE POLICY "Users can insert their own categories"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own categories" ON public.categories;
CREATE POLICY "Users can update their own categories"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own categories" ON public.categories;
CREATE POLICY "Users can delete their own categories"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Transactions RLS Policies
DROP POLICY IF EXISTS "Users can view their own transactions" ON public.transactions;
CREATE POLICY "Users can view their own transactions"
  ON public.transactions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own transactions" ON public.transactions;
CREATE POLICY "Users can insert their own transactions"
  ON public.transactions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own transactions" ON public.transactions;
CREATE POLICY "Users can update their own transactions"
  ON public.transactions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own transactions" ON public.transactions;
CREATE POLICY "Users can delete their own transactions"
  ON public.transactions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 6. SERVER-SIDE ANALYTICS RPCs & CATEGORY SEEDING (RLS-ENFORCED)
-- ============================================================================
REVOKE ALL ON FUNCTION public.seed_default_categories_for_user(UUID) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.ensure_default_categories()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  PERFORM public.seed_default_categories_for_user(auth.uid());
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_default_categories() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_default_categories() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_financial_summary(p_month TEXT DEFAULT NULL)
RETURNS TABLE (
  total_income_paise BIGINT,
  total_expense_paise BIGINT,
  balance_paise BIGINT,
  monthly_income_paise BIGINT,
  monthly_expense_paise BIGINT,
  monthly_savings_paise BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH target AS (
    SELECT COALESCE(NULLIF(btrim(p_month), ''), to_char(CURRENT_DATE, 'YYYY-MM')) AS month_key
  ),
  agg AS (
    SELECT
      COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount_paise ELSE 0 END), 0)::BIGINT AS total_inc,
      COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount_paise ELSE 0 END), 0)::BIGINT AS total_exp,
      COALESCE(SUM(CASE WHEN t.type = 'income' AND to_char(t.occurred_on, 'YYYY-MM') = target.month_key THEN t.amount_paise ELSE 0 END), 0)::BIGINT AS month_inc,
      COALESCE(SUM(CASE WHEN t.type = 'expense' AND to_char(t.occurred_on, 'YYYY-MM') = target.month_key THEN t.amount_paise ELSE 0 END), 0)::BIGINT AS month_exp
    FROM public.transactions t
    CROSS JOIN target
    WHERE t.user_id = auth.uid()
  )
  SELECT
    agg.total_inc AS total_income_paise,
    agg.total_exp AS total_expense_paise,
    (agg.total_inc - agg.total_exp)::BIGINT AS balance_paise,
    agg.month_inc AS monthly_income_paise,
    agg.month_exp AS monthly_expense_paise,
    (agg.month_inc - agg.month_exp)::BIGINT AS monthly_savings_paise
  FROM agg;
$$;

REVOKE ALL ON FUNCTION public.get_financial_summary(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_financial_summary(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_category_breakdown(
  p_type TEXT DEFAULT 'expense',
  p_month TEXT DEFAULT NULL
)
RETURNS TABLE (
  category TEXT,
  amount_paise BIGINT,
  tx_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    t.category,
    SUM(t.amount_paise)::BIGINT AS amount_paise,
    COUNT(*)::BIGINT AS tx_count
  FROM public.transactions t
  WHERE t.user_id = auth.uid()
    AND t.type = COALESCE(NULLIF(btrim(p_type), ''), 'expense')
    AND (
      p_month IS NULL
      OR btrim(p_month) = ''
      OR to_char(t.occurred_on, 'YYYY-MM') = btrim(p_month)
    )
  GROUP BY t.category
  ORDER BY amount_paise DESC, t.category ASC;
$$;

REVOKE ALL ON FUNCTION public.get_category_breakdown(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_category_breakdown(TEXT, TEXT) TO authenticated;
