-- Personal Expense Tracker — Phase 2 Wealth Platform Migration
-- Strictly additive migration: budgets, savings_goals, recurring_transactions,
-- subscriptions, and savings_challenges with integer-paise storage and RLS.

-- ============================================================================
-- 1. MONTHLY / CATEGORY BUDGETS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-\d{2}$'),
  limit_paise BIGINT NOT NULL CHECK (limit_paise > 0 AND limit_paise <= 100000000000),
  alert_threshold_percent INT NOT NULL DEFAULT 80 CHECK (alert_threshold_percent BETWEEN 10 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS budgets_user_month_category_unique_idx
  ON public.budgets (user_id, month_key, lower(btrim(category)));

CREATE INDEX IF NOT EXISTS budgets_user_month_idx
  ON public.budgets (user_id, month_key);

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON public.budgets;
CREATE TRIGGER trg_budgets_updated_at
  BEFORE UPDATE ON public.budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own budgets" ON public.budgets;
CREATE POLICY "Users can view their own budgets"
  ON public.budgets FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own budgets" ON public.budgets;
CREATE POLICY "Users can insert their own budgets"
  ON public.budgets FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own budgets" ON public.budgets;
CREATE POLICY "Users can update their own budgets"
  ON public.budgets FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own budgets" ON public.budgets;
CREATE POLICY "Users can delete their own budgets"
  ON public.budgets FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 2. SAVINGS GOALS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  target_paise BIGINT NOT NULL CHECK (target_paise > 0 AND target_paise <= 100000000000),
  saved_paise BIGINT NOT NULL DEFAULT 0 CHECK (saved_paise >= 0 AND saved_paise <= 100000000000),
  target_date DATE,
  category TEXT NOT NULL DEFAULT 'General' CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS savings_goals_user_status_idx
  ON public.savings_goals (user_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_savings_goals_updated_at ON public.savings_goals;
CREATE TRIGGER trg_savings_goals_updated_at
  BEFORE UPDATE ON public.savings_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can view their own savings goals"
  ON public.savings_goals FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can insert their own savings goals"
  ON public.savings_goals FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can update their own savings goals"
  ON public.savings_goals FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can delete their own savings goals"
  ON public.savings_goals FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 3. RECURRING TRANSACTIONS TABLE (INCOME & EXPENSE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.recurring_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
  next_run_on DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recurring_transactions_user_next_idx
  ON public.recurring_transactions (user_id, is_active, next_run_on ASC);

DROP TRIGGER IF EXISTS trg_recurring_transactions_updated_at ON public.recurring_transactions;
CREATE TRIGGER trg_recurring_transactions_updated_at
  BEFORE UPDATE ON public.recurring_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can view their own recurring transactions"
  ON public.recurring_transactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can insert their own recurring transactions"
  ON public.recurring_transactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can update their own recurring transactions"
  ON public.recurring_transactions FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own recurring transactions" ON public.recurring_transactions;
CREATE POLICY "Users can delete their own recurring transactions"
  ON public.recurring_transactions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 4. SUBSCRIPTIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
  category TEXT NOT NULL DEFAULT 'Entertainment' CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  next_billing_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_user_billing_idx
  ON public.subscriptions (user_id, status, next_billing_on ASC);

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can view their own subscriptions"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can insert their own subscriptions"
  ON public.subscriptions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can update their own subscriptions"
  ON public.subscriptions FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can delete their own subscriptions"
  ON public.subscriptions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 5. WEEKLY SAVINGS CHALLENGES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.savings_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  target_weekly_paise BIGINT NOT NULL CHECK (target_weekly_paise > 0 AND target_weekly_paise <= 100000000000),
  total_weeks INT NOT NULL DEFAULT 4 CHECK (total_weeks BETWEEN 1 AND 52),
  completed_weeks INT NOT NULL DEFAULT 0 CHECK (completed_weeks >= 0 AND completed_weeks <= 52),
  saved_paise BIGINT NOT NULL DEFAULT 0 CHECK (saved_paise >= 0 AND saved_paise <= 100000000000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS savings_challenges_user_status_idx
  ON public.savings_challenges (user_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_savings_challenges_updated_at ON public.savings_challenges;
CREATE TRIGGER trg_savings_challenges_updated_at
  BEFORE UPDATE ON public.savings_challenges
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.savings_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own savings challenges" ON public.savings_challenges;
CREATE POLICY "Users can view their own savings challenges"
  ON public.savings_challenges FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own savings challenges" ON public.savings_challenges;
CREATE POLICY "Users can insert their own savings challenges"
  ON public.savings_challenges FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own savings challenges" ON public.savings_challenges;
CREATE POLICY "Users can update their own savings challenges"
  ON public.savings_challenges FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own savings challenges" ON public.savings_challenges;
CREATE POLICY "Users can delete their own savings challenges"
  ON public.savings_challenges FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
