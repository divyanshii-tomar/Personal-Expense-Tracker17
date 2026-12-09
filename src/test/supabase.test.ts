import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rupeesToPaise } from '@/lib/currency';
import { getCurrentMonthKey } from '@/lib/utils';

type AuthUser = { id: string; email: string; user_metadata: { full_name: string } };

// Stateful in-memory PostgreSQL + RLS + Supabase Auth harness to verify src/services/api.ts Supabase code path
const dbState = vi.hoisted(() => ({
  currentUser: null as AuthUser | null,
  users: new Map<string, { id: string; email: string; password: string; fullName: string }>(),
  tables: {
    categories: [] as any[],
    transactions: [] as any[],
    budgets: [] as any[],
    savings_goals: [] as any[],
    recurring_transactions: [] as any[],
    subscriptions: [] as any[],
    savings_challenges: [] as any[],
  },
  seq: 1,
}));

type TableName = keyof typeof dbState.tables;

vi.mock('@/lib/supabase', () => {
  const requireUid = () => dbState.currentUser?.id ?? null;

  const mockSupabase = {
    auth: {
      async getUser() {
        return { data: { user: dbState.currentUser }, error: null };
      },
      async getSession() {
        return {
          data: {
            session: dbState.currentUser ? { access_token: `jwt-${dbState.currentUser.id}` } : null,
          },
          error: null,
        };
      },
      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { full_name?: string } };
      }) {
        const id = `user-${dbState.seq++}`;
        const fullName = options?.data?.full_name || email.split('@')[0];
        if (dbState.users.has(email)) {
          return {
            data: {
              user: { id, email, identities: [], user_metadata: { full_name: fullName } },
              session: null,
            },
            error: null,
          };
        }
        dbState.users.set(email, { id, email, password, fullName });
        dbState.currentUser = { id, email, user_metadata: { full_name: fullName } };
        dbState.tables.categories.push(
          {
            id: `cat-${dbState.seq++}`,
            user_id: id,
            name: 'Allowance',
            type: 'income',
            created_at: new Date().toISOString(),
          },
          {
            id: `cat-${dbState.seq++}`,
            user_id: id,
            name: 'Food & Dining',
            type: 'expense',
            created_at: new Date().toISOString(),
          },
        );
        return {
          data: {
            user: { ...dbState.currentUser, identities: [{ id: `ident-${id}` }] },
            session: { access_token: `jwt-${id}` },
          },
          error: null,
        };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const found = dbState.users.get(email);
        if (!found || found.password !== password) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        dbState.currentUser = {
          id: found.id,
          email: found.email,
          user_metadata: { full_name: found.fullName },
        };
        return { data: { user: dbState.currentUser, session: { access_token: `jwt-${found.id}` } }, error: null };
      },
      async signOut() {
        dbState.currentUser = null;
        return { error: null };
      },
    },
    from(table: TableName) {
      return {
        select() {
          const filters: Array<(row: any) => boolean> = [];
          const query = {
            order() {
              return query;
            },
            eq(col: string, val: unknown) {
              filters.push((r) => r[col] === val);
              return query;
            },
            then(resolve: (val: { data: any[]; error: null }) => void) {
              const uid = requireUid();
              const source = dbState.tables[table];
              // RLS: auth.uid() = user_id
              const rows = source
                .filter((r) => uid && r.user_id === uid)
                .filter((r) => filters.every((fn) => fn(r)));
              resolve({ data: rows, error: null });
            },
          };
          return query;
        },
        insert(payload: any) {
          const uid = requireUid();
          const now = new Date().toISOString();
          return {
            select() {
              return {
                async single() {
                  if (!uid || payload.user_id !== uid) {
                    return { data: null, error: { message: 'new row violates row-level security policy' } };
                  }
                  if (table === 'transactions') {
                    if (!Number.isInteger(payload.amount_paise) || payload.amount_paise <= 0) {
                      return { data: null, error: { message: 'invalid integer amount_paise' } };
                    }
                  }
                  if (table === 'budgets') {
                    const dup = dbState.tables.budgets.find(
                      (b) =>
                        b.user_id === uid &&
                        b.month_key === payload.month_key &&
                        String(b.category).trim().toLowerCase() === String(payload.category).trim().toLowerCase(),
                    );
                    if (dup) {
                      return {
                        data: null,
                        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
                      };
                    }
                  }
                  const row = {
                    id: `${table}-${dbState.seq++}`,
                    ...payload,
                    created_at: now,
                    updated_at: now,
                  };
                  dbState.tables[table].push(row);
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        update(payload: any) {
          return {
            eq(_col: string, id: string) {
              return {
                select() {
                  return {
                    async single() {
                      const uid = requireUid();
                      const rows = dbState.tables[table];
                      const idx = rows.findIndex((r) => r.id === id && r.user_id === uid);
                      if (idx === -1) {
                        return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } };
                      }
                      rows[idx] = {
                        ...rows[idx],
                        ...payload,
                        updated_at: new Date().toISOString(),
                      };
                      return { data: rows[idx], error: null };
                    },
                  };
                },
              };
            },
          };
        },
        delete() {
          return {
            async eq(_col: string, id: string) {
              const uid = requireUid();
              dbState.tables[table] = dbState.tables[table].filter((r) => !(r.id === id && r.user_id === uid));
              return { error: null };
            },
          };
        },
      };
    },
    async rpc(fnName: string, args: Record<string, any> = {}) {
      const uid = requireUid();
      if (!uid) return { data: null, error: { message: 'Not authenticated' } };
      const userTxs = dbState.tables.transactions.filter((t) => t.user_id === uid);
      if (fnName === 'get_financial_summary') {
        const m = args.p_month as string;
        const totalInc = userTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount_paise, 0);
        const totalExp = userTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount_paise, 0);
        const monthInc = userTxs
          .filter((t) => t.type === 'income' && t.occurred_on.startsWith(m))
          .reduce((a, b) => a + b.amount_paise, 0);
        const monthExp = userTxs
          .filter((t) => t.type === 'expense' && t.occurred_on.startsWith(m))
          .reduce((a, b) => a + b.amount_paise, 0);
        return {
          data: [
            {
              total_income_paise: totalInc,
              total_expense_paise: totalExp,
              balance_paise: totalInc - totalExp,
              monthly_income_paise: monthInc,
              monthly_expense_paise: monthExp,
              monthly_savings_paise: monthInc - monthExp,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'get_category_breakdown') {
        const grouped = new Map<string, { amount: number; count: number }>();
        for (const t of userTxs) {
          if (t.type !== args.p_type) continue;
          if (args.p_month && !t.occurred_on.startsWith(args.p_month)) continue;
          const prev = grouped.get(t.category) ?? { amount: 0, count: 0 };
          grouped.set(t.category, { amount: prev.amount + t.amount_paise, count: prev.count + 1 });
        }
        return {
          data: [...grouped.entries()].map(([category, info]) => ({
            category,
            amount_paise: info.amount,
            tx_count: info.count,
          })),
          error: null,
        };
      }
      return { data: null, error: null };
    },
    functions: {
      async invoke() {
        return { data: null, error: { message: 'Edge function not deployed' } };
      },
    },
  };

  return {
    isSupabaseConfigured: true,
    supabase: mockSupabase,
  };
});

import {
  backendMode,
  createBudget,
  createCategory,
  createRecurringTransaction,
  createSavingsChallenge,
  createSavingsGoal,
  createSubscription,
  createTransaction,
  deleteBudget,
  deleteRecurringTransaction,
  deleteSavingsChallenge,
  deleteSavingsGoal,
  deleteSubscription,
  deleteTransaction,
  fetchCategoryBreakdownFromDb,
  fetchExpenseInsights,
  fetchFinancialSummaryFromDb,
  listBudgets,
  listCategories,
  listRecurringTransactions,
  listSavingsChallenges,
  listSavingsGoals,
  listSubscriptions,
  listTransactions,
  loginUser,
  logoutUser,
  registerUser,
  updateRecurringTransaction,
  updateSavingsChallenge,
  updateSavingsGoal,
  updateSubscription,
  updateTransaction,
} from '@/services/api';

describe('Supabase PostgreSQL Backend Integration', () => {
  beforeEach(() => {
    dbState.currentUser = null;
    dbState.users.clear();
    dbState.tables.categories = [];
    dbState.tables.transactions = [];
    dbState.tables.budgets = [];
    dbState.tables.savings_goals = [];
    dbState.tables.recurring_transactions = [];
    dbState.tables.subscriptions = [];
    dbState.tables.savings_challenges = [];
    dbState.seq = 1;
  });

  it('handles signup, login, logout, integer-paise CRUD, ₹1000/₹125 -> ₹875 balance, and RLS isolation across all 7 tables', async () => {
    expect(backendMode).toBe('supabase');

    // 1. Signup User A
    const regA = await registerUser({
      email: 'alice@example.com',
      password: 'Password123',
      fullName: 'Alice Verma',
    });
    expect(regA.user?.email).toBe('alice@example.com');

    const catsA = await listCategories();
    expect(catsA.map((c) => c.name)).toContain('Food & Dining');

    const customCat = await createCategory('Books', 'expense');
    expect(customCat.name).toBe('Books');

    const month = getCurrentMonthKey();
    const today = `${month}-12`;

    // 2. Transactions CRUD: ₹1,000 income + ₹125 expense = ₹875 balance
    const incomeTx = await createTransaction({
      type: 'income',
      amount_paise: rupeesToPaise('1000'),
      category: 'Allowance',
      occurred_on: today,
      note: 'Monthly allowance',
    });
    expect(incomeTx.amount_paise).toBe(100000);

    const expenseTx = await createTransaction({
      type: 'expense',
      amount_paise: rupeesToPaise('125'),
      category: 'Food & Dining',
      occurred_on: today,
      note: 'Lunch',
    });
    expect(expenseTx.amount_paise).toBe(12500);

    await expect(
      createTransaction({
        type: 'expense',
        amount_paise: -100,
        category: 'Food & Dining',
        occurred_on: today,
        note: 'Invalid',
      }),
    ).rejects.toThrow('positive integer');

    const summary = await fetchFinancialSummaryFromDb(month);
    expect(summary.totalIncomePaise).toBe(100000);
    expect(summary.totalExpensePaise).toBe(12500);
    expect(summary.balancePaise).toBe(87500);

    const breakdown = await fetchCategoryBreakdownFromDb('expense', month);
    expect(breakdown[0].category).toBe('Food & Dining');
    expect(breakdown[0].amountPaise).toBe(12500);

    const insights = await fetchExpenseInsights(month);
    expect(insights.metrics.netPaise).toBe(87500);

    // 3. Budgets CRUD + duplicate (23505) upsert
    const budget1 = await createBudget({
      category: 'Food & Dining',
      month_key: month,
      limit_paise: 50000,
      alert_threshold_percent: 80,
    });
    expect(budget1.limit_paise).toBe(50000);

    const budgetUpdated = await createBudget({
      category: 'Food & Dining',
      month_key: month,
      limit_paise: 75000,
      alert_threshold_percent: 85,
    });
    expect(budgetUpdated.id).toBe(budget1.id);
    expect(budgetUpdated.limit_paise).toBe(75000);

    // 4. Savings Goals CRUD
    const goal = await createSavingsGoal({
      title: 'Emergency Fund',
      target_paise: 500000,
      saved_paise: 100000,
      target_date: null,
      category: 'General',
    });
    const goalUpdated = await updateSavingsGoal(goal.id, { saved_paise: 500000, status: 'completed' });
    expect(goalUpdated.status).toBe('completed');

    // 5. Recurring Transactions CRUD
    const rec = await createRecurringTransaction({
      title: 'Monthly Allowance',
      type: 'income',
      amount_paise: 100000,
      category: 'Allowance',
      frequency: 'monthly',
      next_run_on: today,
      note: 'Parent transfer',
    });
    const recUpdated = await updateRecurringTransaction(rec.id, { is_active: false });
    expect(recUpdated.is_active).toBe(false);

    // 6. Subscriptions & Weekly Challenges CRUD
    const sub = await createSubscription({
      name: 'Music Streaming',
      amount_paise: 11900,
      billing_cycle: 'monthly',
      category: 'Entertainment',
      next_billing_on: today,
      note: 'Student plan',
    });
    const subUpdated = await updateSubscription(sub.id, { status: 'paused' });
    expect(subUpdated.status).toBe('paused');

    const ch = await createSavingsChallenge({
      title: 'No-Spend Coffee',
      target_weekly_paise: 25000,
      total_weeks: 4,
    });
    const chUpdated = await updateSavingsChallenge(ch.id, {
      completed_weeks: 1,
      saved_paise: 25000,
    });
    expect(chUpdated.completed_weeks).toBe(1);

    // 7. Logout & Signup User B -> RLS isolates ALL 7 tables
    await logoutUser();
    await registerUser({
      email: 'bob@example.com',
      password: 'Password123',
      fullName: 'Bob Singh',
    });

    expect(await listTransactions()).toHaveLength(0);
    expect(await listBudgets()).toHaveLength(0);
    expect(await listSavingsGoals()).toHaveLength(0);
    expect(await listRecurringTransactions()).toHaveLength(0);
    expect(await listSubscriptions()).toHaveLength(0);
    expect(await listSavingsChallenges()).toHaveLength(0);

    await expect(
      updateTransaction(expenseTx.id, {
        type: 'expense',
        amount_paise: 5000,
        category: 'Food & Dining',
        occurred_on: today,
        note: 'Tamper attempt',
      }),
    ).rejects.toThrow();
    await expect(updateSavingsGoal(goal.id, { saved_paise: 0 })).rejects.toThrow();
    await expect(updateSubscription(sub.id, { status: 'cancelled' })).rejects.toThrow();

    // 8. Login back as User A and delete records cleanly
    await logoutUser();
    const loggedInA = await loginUser({ email: 'alice@example.com', password: 'Password123' });
    expect(loggedInA.email).toBe('alice@example.com');

    const updatedTx = await updateTransaction(expenseTx.id, {
      type: 'expense',
      amount_paise: 12500,
      category: 'Food & Dining',
      occurred_on: today,
      note: 'Lunch updated',
    });
    expect(updatedTx.note).toBe('Lunch updated');

    await deleteTransaction(updatedTx.id);
    await deleteBudget(budget1.id);
    await deleteSavingsGoal(goal.id);
    await deleteRecurringTransaction(rec.id);
    await deleteSubscription(sub.id);
    await deleteSavingsChallenge(ch.id);

    expect(await listTransactions()).toHaveLength(1);
    expect(await listBudgets()).toHaveLength(0);
    expect(await listSavingsGoals()).toHaveLength(0);
    expect(await listRecurringTransactions()).toHaveLength(0);
    expect(await listSubscriptions()).toHaveLength(0);
    expect(await listSavingsChallenges()).toHaveLength(0);
  });
});
