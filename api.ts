import {
  computeCategoryBreakdown,
  computeFinancialSummary,
  type CategoryBreakdownItem,
  type FinancialSummary,
} from '@/lib/analytics';
import { formatINR } from '@/lib/currency';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getCurrentMonthKey } from '@/lib/utils';
import type {
  AssistantReply,
  BackendMode,
  Budget,
  BudgetInput,
  Category,
  InsightsReport,
  RecurringTransaction,
  RecurringTransactionInput,
  SavingsChallenge,
  SavingsChallengeInput,
  SavingsGoal,
  SavingsGoalInput,
  Subscription,
  SubscriptionInput,
  Transaction,
  TransactionInput,
  TransactionType,
  UserProfile,
} from '@/types/finance';

const LOCAL_TOKEN_KEY = 'pet_local_auth_token';

export const backendMode: BackendMode = isSupabaseConfigured ? 'supabase' : 'local-sqlite';

function getLocalToken(): string | null {
  return localStorage.getItem(LOCAL_TOKEN_KEY);
}

function setLocalToken(token: string | null) {
  if (token) localStorage.setItem(LOCAL_TOKEN_KEY, token);
  else localStorage.removeItem(LOCAL_TOKEN_KEY);
}

async function localFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getLocalToken();
  const headers = new Headers(init.headers || {});
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(path, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed with status ${response.status}`);
  }
  return payload as T;
}

export async function getSessionUser(): Promise<UserProfile | null> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const metaName = (data.user.user_metadata?.full_name as string | undefined) || '';
    return {
      id: data.user.id,
      email: data.user.email || '',
      fullName: metaName || (data.user.email?.split('@')[0] ?? 'User'),
    };
  }

  const token = getLocalToken();
  if (!token) return null;
  try {
    const data = await localFetch<{ user: UserProfile }>('/api/auth/me');
    return data.user;
  } catch {
    setLocalToken(null);
    return null;
  }
}

export async function registerUser(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{ user: UserProfile | null; requiresEmailConfirmation: boolean }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: params.password,
      options: {
        data: { full_name: params.fullName.trim() },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('rate limit') || error.code === 'over_email_send_rate_limit') {
        throw new Error(
          'Supabase email rate limit exceeded (default SMTP allows 2 confirmation emails/hour). Please wait or configure Custom SMTP in Supabase Auth Settings.',
        );
      }
      throw new Error(error.message);
    }
    if (!data.user) throw new Error('Registration failed');
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }
    const requiresEmailConfirmation = !data.session;
    return {
      user: data.session
        ? {
            id: data.user.id,
            email: data.user.email || normalizedEmail,
            fullName: params.fullName.trim(),
          }
        : null,
      requiresEmailConfirmation,
    };
  }

  const data = await localFetch<{ user: UserProfile; token: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  setLocalToken(data.token);
  return { user: data.user, requiresEmailConfirmation: false };
}

export async function loginUser(params: { email: string; password: string }): Promise<UserProfile> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: params.password,
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Login failed');
    const metaName = (data.user.user_metadata?.full_name as string | undefined) || '';
    return {
      id: data.user.id,
      email: data.user.email || params.email,
      fullName: metaName || params.email.split('@')[0],
    };
  }

  const data = await localFetch<{ user: UserProfile; token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  setLocalToken(data.token);
  return data.user;
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
    return;
  }
  setLocalToken(null);
}

export async function requestPasswordReset(email: string): Promise<{
  message: string;
  devResetCode?: string | null;
}> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth?mode=reset`,
    });
    if (error) throw new Error(error.message);
    return { message: 'Password reset link sent to your email address.' };
  }

  return localFetch<{ message: string; devResetCode?: string | null }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function confirmLocalPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return localFetch<{ message: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function updateSupabasePassword(newPassword: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function listCategories(): Promise<Category[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('categories')
      .select('id, user_id, name, type, created_at')
      .order('type', { ascending: true })
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);

    if ((data?.length ?? 0) === 0) {
      const { error: rpcError } = await supabase.rpc('ensure_default_categories');
      if (!rpcError) {
        const { data: seeded, error: retryErr } = await supabase
          .from('categories')
          .select('id, user_id, name, type, created_at')
          .order('type', { ascending: true })
          .order('name', { ascending: true });
        if (retryErr) throw new Error(retryErr.message);
        return (seeded ?? []) as Category[];
      }
    }

    return (data ?? []) as Category[];
  }

  const data = await localFetch<{ categories: Category[] }>('/api/categories');
  return data.categories;
}

export async function createCategory(name: string, type: TransactionType): Promise<Category> {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('categories')
      .insert({ user_id: userData.user.id, name: name.trim(), type })
      .select('id, user_id, name, type, created_at')
      .single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  const data = await localFetch<{ category: Category }>('/api/categories', {
    method: 'POST',
    body: JSON.stringify({ name: name.trim(), type }),
  });
  return data.category;
}

export async function deleteCategory(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }

  await localFetch(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listTransactions(): Promise<Transaction[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at')
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Transaction[];
  }

  const data = await localFetch<{ transactions: Transaction[] }>('/api/transactions');
  return data.transactions;
}

function assertValidTransactionInput(input: TransactionInput) {
  if (!Number.isInteger(input.amount_paise) || input.amount_paise <= 0) {
    throw new Error('Amount must be a positive integer in paise');
  }
}

export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  assertValidTransactionInput(input);
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('transactions')
      .insert({
        user_id: userData.user.id,
        type: input.type,
        amount_paise: input.amount_paise,
        category: input.category,
        occurred_on: input.occurred_on,
        note: input.note,
      })
      .select('id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at')
      .single();
    if (error) throw new Error(error.message);
    return data as Transaction;
  }

  const data = await localFetch<{ transaction: Transaction }>('/api/transactions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.transaction;
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<Transaction> {
  assertValidTransactionInput(input);
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('transactions')
      .update({
        type: input.type,
        amount_paise: input.amount_paise,
        category: input.category,
        occurred_on: input.occurred_on,
        note: input.note,
      })
      .eq('id', id)
      .select('id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at')
      .single();
    if (error) throw new Error(error.message);
    return data as Transaction;
  }

  const data = await localFetch<{ transaction: Transaction }>(`/api/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.transaction;
}

export async function deleteTransaction(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }

  await localFetch(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchFinancialSummaryFromDb(
  monthKey = getCurrentMonthKey(),
): Promise<FinancialSummary> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_financial_summary', { p_month: monthKey });
    if (!error && Array.isArray(data) && data.length > 0) {
      const row = data[0] as {
        total_income_paise: number;
        total_expense_paise: number;
        balance_paise: number;
        monthly_income_paise: number;
        monthly_expense_paise: number;
        monthly_savings_paise: number;
      };
      const totalIncomePaise = Number(row.total_income_paise) || 0;
      const totalExpensePaise = Number(row.total_expense_paise) || 0;
      const balancePaise = Number(row.balance_paise) || 0;
      const monthlyIncomePaise = Number(row.monthly_income_paise) || 0;
      const monthlyExpensePaise = Number(row.monthly_expense_paise) || 0;
      const monthlySavingsPaise = Number(row.monthly_savings_paise) || 0;
      return {
        totalIncomePaise,
        totalExpensePaise,
        balancePaise,
        monthlyIncomePaise,
        monthlyExpensePaise,
        monthlySavingsPaise,
        savingsRatePercent:
          monthlyIncomePaise > 0 ? Math.round((monthlySavingsPaise / monthlyIncomePaise) * 100) : 0,
      };
    }
  }
  const txs = await listTransactions();
  return computeFinancialSummary(txs, monthKey);
}

export async function fetchCategoryBreakdownFromDb(
  type: TransactionType = 'expense',
  monthKey?: string,
): Promise<CategoryBreakdownItem[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_category_breakdown', {
      p_type: type,
      p_month: monthKey ?? null,
    });
    if (!error && Array.isArray(data)) {
      const rows = data as Array<{ category: string; amount_paise: number; tx_count: number }>;
      const totalPaise = rows.reduce((acc, r) => acc + Number(r.amount_paise), 0);
      return rows.map((r) => {
        const amountPaise = Number(r.amount_paise);
        return {
          category: r.category,
          amountPaise,
          amountRupees: Number((amountPaise / 100).toFixed(2)),
          percentage: totalPaise > 0 ? Math.round((amountPaise / totalPaise) * 100) : 0,
          count: Number(r.tx_count),
        };
      });
    }
  }
  const txs = await listTransactions();
  return computeCategoryBreakdown(txs, type, monthKey);
}

function buildInsightsFromDbTransactions(transactions: Transaction[], monthKey: string): InsightsReport {
  const summary = computeFinancialSummary(transactions, monthKey);
  const breakdown = computeCategoryBreakdown(transactions, 'expense', monthKey);
  const topCategory = breakdown[0] ?? null;

  const [yr, mo] = monthKey.split('-').map(Number);
  const prevDate = new Date(yr, mo - 2, 1);
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevSummary = computeFinancialSummary(transactions, prevKey);
  const prevBreakdown = computeCategoryBreakdown(transactions, 'expense', prevKey);

  const anomalies: string[] = [];
  if (
    prevSummary.monthlyExpensePaise > 0 &&
    summary.monthlyExpensePaise > prevSummary.monthlyExpensePaise * 1.25
  ) {
    const pct = Math.round(
      ((summary.monthlyExpensePaise - prevSummary.monthlyExpensePaise) /
        prevSummary.monthlyExpensePaise) *
        100,
    );
    anomalies.push(
      `Total monthly spending increased by ${pct}% compared to ${prevKey} (${formatINR(prevSummary.monthlyExpensePaise)} -> ${formatINR(summary.monthlyExpensePaise)}).`,
    );
  }

  const prevCatMap = new Map(prevBreakdown.map((c) => [c.category, c.amountPaise]));
  for (const item of breakdown) {
    const prevAmt = prevCatMap.get(item.category) ?? 0;
    if (prevAmt > 0 && item.amountPaise > prevAmt * 1.35) {
      const pct = Math.round(((item.amountPaise - prevAmt) / prevAmt) * 100);
      anomalies.push(
        `${item.category} rose by ${pct}% vs last month (${formatINR(prevAmt)} -> ${formatINR(item.amountPaise)}).`,
      );
    }
  }

  const suggestions: string[] = [];
  if (summary.monthlyIncomePaise > 0) {
    if (summary.savingsRatePercent < 20) {
      suggestions.push(
        `Your current savings rate is ${summary.savingsRatePercent}%. Aim to set aside at least 20% (${formatINR(Math.round(summary.monthlyIncomePaise * 0.2))}) early in the month.`,
      );
    } else {
      suggestions.push(
        `Healthy cashflow: you are retaining ${summary.savingsRatePercent}% of your income (${formatINR(summary.monthlySavingsPaise)}) in ${monthKey}.`,
      );
    }
  }
  if (topCategory) {
    suggestions.push(
      `${topCategory.category} is your largest expense category at ${formatINR(topCategory.amountPaise)} (${topCategory.percentage}% of monthly spending).`,
    );
  }

  const monthCount = transactions.filter((tx) => tx.occurred_on.startsWith(monthKey)).length;
  if (monthCount === 0) {
    suggestions.push('Add income and expense entries for this month to generate tailored insights.');
  }

  const summaryText =
    monthCount === 0
      ? `No transactions recorded for ${monthKey} yet.`
      : `In ${monthKey}, you earned ${formatINR(summary.monthlyIncomePaise)} and spent ${formatINR(summary.monthlyExpensePaise)}, resulting in a net balance of ${formatINR(summary.monthlySavingsPaise)}.${topCategory ? ` Your highest spending category is ${topCategory.category} (${formatINR(topCategory.amountPaise)}).` : ''}`;

  return {
    mode: 'rule-based',
    providerLabel: 'Rule-Based Analytical Engine (Computed from PostgreSQL Records)',
    month: monthKey,
    summary: summaryText,
    highestCategory: topCategory
      ? {
          category: topCategory.category,
          amountPaise: topCategory.amountPaise,
          sharePercent: topCategory.percentage,
        }
      : null,
    unusualIncreases: anomalies,
    suggestions,
    metrics: {
      incomePaise: summary.monthlyIncomePaise,
      expensePaise: summary.monthlyExpensePaise,
      netPaise: summary.monthlySavingsPaise,
      transactionCount: monthCount,
    },
  };
}

function mapSupabaseTableError(error: { code?: string; message: string }): never {
  if (error.code === 'PGRST205' || error.message.includes('schema cache')) {
    throw new Error(
      'This module requires migration 002_wealth_platform_tables.sql to be executed in Supabase SQL Editor.',
    );
  }
  throw new Error(error.message);
}

// ============================================================================
// BUDGETS CRUD
// ============================================================================
export async function listBudgets(): Promise<Budget[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('budgets')
      .select('*')
      .order('month_key', { ascending: false })
      .order('category', { ascending: true });
    if (error) mapSupabaseTableError(error);
    return (data ?? []) as Budget[];
  }
  const data = await localFetch<{ budgets: Budget[] }>('/api/budgets');
  return data.budgets;
}

export async function createBudget(input: BudgetInput): Promise<Budget> {
  if (!Number.isInteger(input.limit_paise) || input.limit_paise <= 0) {
    throw new Error('Budget limit must be a positive integer in paise');
  }
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('budgets')
      .insert({
        user_id: userData.user.id,
        category: input.category,
        month_key: input.month_key,
        limit_paise: input.limit_paise,
        alert_threshold_percent: input.alert_threshold_percent ?? 80,
      })
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505') {
        const { data: existingList } = await supabase
          .from('budgets')
          .select('id, category')
          .eq('month_key', input.month_key);
        const existing = (existingList ?? []).find(
          (row) => String(row.category).trim().toLowerCase() === input.category.trim().toLowerCase(),
        );
        if (existing) {
          return updateBudget(existing.id as string, {
            limit_paise: input.limit_paise,
            alert_threshold_percent: input.alert_threshold_percent ?? 80,
          });
        }
      }
      mapSupabaseTableError(error);
    }
    return data as Budget;
  }
  const data = await localFetch<{ budget: Budget }>('/api/budgets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.budget;
}

export async function updateBudget(id: string, patch: Partial<BudgetInput>): Promise<Budget> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('budgets')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as Budget;
  }
  const data = await localFetch<{ budget: Budget }>(`/api/budgets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.budget;
}

export async function deleteBudget(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('budgets').delete().eq('id', id);
    if (error) mapSupabaseTableError(error);
    return;
  }
  await localFetch(`/api/budgets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// SAVINGS GOALS CRUD
// ============================================================================
export async function listSavingsGoals(): Promise<SavingsGoal[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('savings_goals')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) mapSupabaseTableError(error);
    return (data ?? []) as SavingsGoal[];
  }
  const data = await localFetch<{ goals: SavingsGoal[] }>('/api/goals');
  return data.goals;
}

export async function createSavingsGoal(input: SavingsGoalInput): Promise<SavingsGoal> {
  if (!Number.isInteger(input.target_paise) || input.target_paise <= 0) {
    throw new Error('Goal target must be a positive integer in paise');
  }
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const status = input.saved_paise >= input.target_paise ? 'completed' : (input.status ?? 'active');
    const { data, error } = await supabase
      .from('savings_goals')
      .insert({
        user_id: userData.user.id,
        title: input.title,
        target_paise: input.target_paise,
        saved_paise: input.saved_paise,
        target_date: input.target_date,
        category: input.category,
        status,
      })
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as SavingsGoal;
  }
  const data = await localFetch<{ goal: SavingsGoal }>('/api/goals', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function updateSavingsGoal(id: string, patch: Partial<SavingsGoalInput>): Promise<SavingsGoal> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('savings_goals')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as SavingsGoal;
  }
  const data = await localFetch<{ goal: SavingsGoal }>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.goal;
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('savings_goals').delete().eq('id', id);
    if (error) mapSupabaseTableError(error);
    return;
  }
  await localFetch(`/api/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// RECURRING TRANSACTIONS CRUD
// ============================================================================
export async function listRecurringTransactions(): Promise<RecurringTransaction[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('recurring_transactions')
      .select('*')
      .order('next_run_on', { ascending: true });
    if (error) mapSupabaseTableError(error);
    return (data ?? []) as RecurringTransaction[];
  }
  const data = await localFetch<{ recurring: RecurringTransaction[] }>('/api/recurring');
  return data.recurring;
}

export async function createRecurringTransaction(
  input: RecurringTransactionInput,
): Promise<RecurringTransaction> {
  if (!Number.isInteger(input.amount_paise) || input.amount_paise <= 0) {
    throw new Error('Amount must be a positive integer in paise');
  }
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('recurring_transactions')
      .insert({
        user_id: userData.user.id,
        title: input.title,
        type: input.type,
        amount_paise: input.amount_paise,
        category: input.category,
        frequency: input.frequency,
        next_run_on: input.next_run_on,
        is_active: input.is_active ?? true,
        note: input.note,
      })
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as RecurringTransaction;
  }
  const data = await localFetch<{ item: RecurringTransaction }>('/api/recurring', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function updateRecurringTransaction(
  id: string,
  patch: Partial<RecurringTransactionInput>,
): Promise<RecurringTransaction> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('recurring_transactions')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as RecurringTransaction;
  }
  const data = await localFetch<{ item: RecurringTransaction }>(
    `/api/recurring/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return data.item;
}

export async function deleteRecurringTransaction(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('recurring_transactions').delete().eq('id', id);
    if (error) mapSupabaseTableError(error);
    return;
  }
  await localFetch(`/api/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// SUBSCRIPTIONS CRUD
// ============================================================================
export async function listSubscriptions(): Promise<Subscription[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('*')
      .order('next_billing_on', { ascending: true });
    if (error) mapSupabaseTableError(error);
    return (data ?? []) as Subscription[];
  }
  const data = await localFetch<{ subscriptions: Subscription[] }>('/api/subscriptions');
  return data.subscriptions;
}

export async function createSubscription(input: SubscriptionInput): Promise<Subscription> {
  if (!Number.isInteger(input.amount_paise) || input.amount_paise <= 0) {
    throw new Error('Subscription amount must be a positive integer in paise');
  }
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('subscriptions')
      .insert({
        user_id: userData.user.id,
        name: input.name,
        amount_paise: input.amount_paise,
        billing_cycle: input.billing_cycle,
        category: input.category,
        next_billing_on: input.next_billing_on,
        status: input.status ?? 'active',
        note: input.note,
      })
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as Subscription;
  }
  const data = await localFetch<{ subscription: Subscription }>('/api/subscriptions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.subscription;
}

export async function updateSubscription(
  id: string,
  patch: Partial<SubscriptionInput>,
): Promise<Subscription> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('subscriptions')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as Subscription;
  }
  const data = await localFetch<{ subscription: Subscription }>(
    `/api/subscriptions/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return data.subscription;
}

export async function deleteSubscription(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('subscriptions').delete().eq('id', id);
    if (error) mapSupabaseTableError(error);
    return;
  }
  await localFetch(`/api/subscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// WEEKLY SAVINGS CHALLENGES CRUD
// ============================================================================
export async function listSavingsChallenges(): Promise<SavingsChallenge[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('savings_challenges')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) mapSupabaseTableError(error);
    return (data ?? []) as SavingsChallenge[];
  }
  const data = await localFetch<{ challenges: SavingsChallenge[] }>('/api/challenges');
  return data.challenges;
}

export async function createSavingsChallenge(
  input: SavingsChallengeInput,
): Promise<SavingsChallenge> {
  if (!Number.isInteger(input.target_weekly_paise) || input.target_weekly_paise <= 0) {
    throw new Error('Weekly target must be a positive integer in paise');
  }
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Not authenticated');
    const { data, error } = await supabase
      .from('savings_challenges')
      .insert({
        user_id: userData.user.id,
        title: input.title,
        target_weekly_paise: input.target_weekly_paise,
        total_weeks: input.total_weeks,
        completed_weeks: input.completed_weeks ?? 0,
        saved_paise: input.saved_paise ?? 0,
        status: input.status ?? 'active',
      })
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as SavingsChallenge;
  }
  const data = await localFetch<{ challenge: SavingsChallenge }>('/api/challenges', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.challenge;
}

export async function updateSavingsChallenge(
  id: string,
  patch: Partial<SavingsChallengeInput>,
): Promise<SavingsChallenge> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('savings_challenges')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) mapSupabaseTableError(error);
    return data as SavingsChallenge;
  }
  const data = await localFetch<{ challenge: SavingsChallenge }>(
    `/api/challenges/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return data.challenge;
}

export async function deleteSavingsChallenge(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('savings_challenges').delete().eq('id', id);
    if (error) mapSupabaseTableError(error);
    return;
  }
  await localFetch(`/api/challenges/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// AI INSIGHTS & INTERACTIVE FINANCE ASSISTANT
// ============================================================================
export async function fetchExpenseInsights(month: string): Promise<InsightsReport> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (accessToken) {
        const res = await fetch('/api/insights', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ month }),
        });
        if (res.ok) {
          const payload = (await res.json()) as InsightsReport;
          if (payload && typeof payload.summary === 'string') return payload;
        }
      }
    } catch {
      // Fallback to Edge Function or PostgreSQL calculation below
    }

    if (import.meta.env.VITE_ENABLE_EDGE_INSIGHTS === 'true') {
      const { data, error } = await supabase.functions.invoke('expense-insights', {
        body: { month },
      });
      if (!error && data) {
        return data as InsightsReport;
      }
    }

    // Deterministic analysis directly from live PostgreSQL records (no console 401/404 in dev)
    const txs = await listTransactions();
    return buildInsightsFromDbTransactions(txs, month);
  }

  return localFetch<InsightsReport>('/api/insights', {
    method: 'POST',
    body: JSON.stringify({ month }),
  });
}

export async function askFinanceAssistant(
  question: string,
  month: string,
): Promise<AssistantReply> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (accessToken) {
        const res = await fetch('/api/insights', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ month, question }),
        });
        if (res.ok) {
          const payload = (await res.json()) as AssistantReply;
          if (payload && typeof payload.answer === 'string') return payload;
        }
      }
    } catch {
      // Fallback to Edge Function or PostgreSQL calculation below
    }

    if (import.meta.env.VITE_ENABLE_EDGE_INSIGHTS === 'true') {
      const { data, error } = await supabase.functions.invoke('expense-insights', {
        body: { month, question },
      });
      if (!error && data && typeof (data as AssistantReply).answer === 'string') {
        return data as AssistantReply;
      }
    }

    const [txs, budgets, goals, subs] = await Promise.all([
      listTransactions(),
      listBudgets().catch(() => [] as Budget[]),
      listSavingsGoals().catch(() => [] as SavingsGoal[]),
      listSubscriptions().catch(() => [] as Subscription[]),
    ]);
    const baseline = buildInsightsFromDbTransactions(txs, month);
    const lower = question.toLowerCase();
    let answer = baseline.summary;
    if (lower.includes('budget') || lower.includes('limit') || lower.includes('overspend')) {
      const monthBudgets = budgets.filter((b) => b.month_key === month);
      answer =
        monthBudgets.length > 0
          ? `You have ${monthBudgets.length} budget(s) configured for ${month}. ${baseline.highestCategory ? `${baseline.highestCategory.category} is your top expense at ${formatINR(baseline.highestCategory.amountPaise)}.` : ''}`
          : `No budgets are configured for ${month} yet. Create a category limit in Budgets to enable overspending alerts.`;
    } else if (lower.includes('goal') || lower.includes('save') || lower.includes('saving')) {
      const saved = goals.reduce((a, g) => a + g.saved_paise, 0);
      const target = goals.reduce((a, g) => a + g.target_paise, 0);
      answer =
        goals.length > 0
          ? `You have ${goals.length} savings goal(s) with ${formatINR(saved)} saved toward ${formatINR(target)}. Net ${month} cashflow: ${formatINR(baseline.metrics.netPaise)}.`
          : `Your ${month} net savings is ${formatINR(baseline.metrics.netPaise)}. Add a goal in the Goals tab to track your target.`;
    } else if (lower.includes('sub') || lower.includes('recur')) {
      const activeSubs = subs.filter((s) => s.status === 'active');
      const totalSub = activeSubs.reduce((a, s) => a + s.amount_paise, 0);
      answer =
        activeSubs.length > 0
          ? `You have ${activeSubs.length} active subscription(s) totalling ${formatINR(totalSub)} per billing cycle.`
          : 'No active subscriptions are currently tracked.';
    }
    return {
      mode: 'rule-based',
      providerLabel: 'Rule-Based Finance Assistant (Computed from PostgreSQL Records)',
      answer,
      highlights: baseline.suggestions,
    };
  }

  return localFetch<AssistantReply>('/api/assistant', {
    method: 'POST',
    body: JSON.stringify({ month, question }),
  });
}
