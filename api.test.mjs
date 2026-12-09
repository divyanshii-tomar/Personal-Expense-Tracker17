// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PassThrough } from 'node:stream';
import { createAppServer } from './index.mjs';

let appServer;
let appDb;

async function apiRequest(path, options = {}) {
  const req = new PassThrough();
  req.method = options.method ?? 'GET';
  req.url = path;
  req.headers = {
    host: '127.0.0.1',
    'content-type': 'application/json',
  };
  if (options.token) {
    req.headers.authorization = `Bearer ${options.token}`;
  }

  return new Promise((resolve) => {
    let statusCode = 200;
    const chunks = [];
    const res = {
      writeHead(code) {
        statusCode = code;
      },
      end(chunk) {
        if (chunk) chunks.push(chunk.toString());
        const raw = chunks.join('');
        resolve({
          status: statusCode,
          data: raw ? JSON.parse(raw) : {},
        });
      },
    };

    appServer.emit('request', req, res);
    if (options.body !== undefined) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

beforeAll(() => {
  const created = createAppServer({ dbPath: ':memory:' });
  appServer = created.server;
  appDb = created.db;
});

afterAll(() => {
  appDb.close();
});

describe('Personal Expense Tracker — Backend API, Isolation & Insights Tests', () => {
  it('TC5: enforces user isolation, persists ₹1,000 income & ₹125 expense, and handles edit/delete', async () => {
    const regA = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Student A', email: 'studenta@example.com', password: 'Password123' },
    });
    expect(regA.status).toBe(201);
    const tokenA = regA.data.token;

    const regB = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Student B', email: 'studentb@example.com', password: 'Password123' },
    });
    expect(regB.status).toBe(201);
    const tokenB = regB.data.token;

    const currentMonth = new Date().toISOString().slice(0, 7);
    const occurredOn = `${currentMonth}-10`;

    // User A adds ₹1,000 income (100000 paise)
    const addIncome = await apiRequest('/api/transactions', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'income',
        amount_paise: 100000,
        category: 'Allowance',
        occurred_on: occurredOn,
        note: 'Pocket money',
      },
    });
    expect(addIncome.status).toBe(201);
    expect(addIncome.data.transaction.amount_paise).toBe(100000);

    // User A adds ₹125 expense (12500 paise)
    const addExpense = await apiRequest('/api/transactions', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'expense',
        amount_paise: 12500,
        category: 'Food & Dining',
        occurred_on: occurredOn,
        note: 'Campus lunch',
      },
    });
    expect(addExpense.status).toBe(201);
    const expenseId = addExpense.data.transaction.id;

    // User B cannot see User A's transactions and cannot modify/delete them
    const listB = await apiRequest('/api/transactions', { token: tokenB });
    expect(listB.status).toBe(200);
    expect(listB.data.transactions).toHaveLength(0);

    const deleteByB = await apiRequest(`/api/transactions/${expenseId}`, {
      method: 'DELETE',
      token: tokenB,
    });
    expect(deleteByB.status).toBe(404);

    // User A sees both records and balance = 87500 paise (₹875)
    const listA = await apiRequest('/api/transactions', { token: tokenA });
    expect(listA.status).toBe(200);
    expect(listA.data.transactions).toHaveLength(2);
    const totalIncome = listA.data.transactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount_paise, 0);
    const totalExpense = listA.data.transactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount_paise, 0);
    expect(totalIncome - totalExpense).toBe(87500);

    // User A edits and deletes a temporary transaction
    const tempExpense = await apiRequest('/api/transactions', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'expense',
        amount_paise: 5000,
        category: 'Transport',
        occurred_on: occurredOn,
        note: 'Auto rickshaw',
      },
    });
    expect(tempExpense.status).toBe(201);
    const tempId = tempExpense.data.transaction.id;

    const patchRes = await apiRequest(`/api/transactions/${tempId}`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        type: 'expense',
        amount_paise: 7500,
        category: 'Transport',
        occurred_on: occurredOn,
        note: 'Auto rickshaw updated',
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.data.transaction.amount_paise).toBe(7500);

    const delRes = await apiRequest(`/api/transactions/${tempId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    expect(delRes.status).toBe(200);
  });

  it('TC6: generates clearly labelled rule-based insights from persisted transactions', async () => {
    const loginA = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'studenta@example.com', password: 'Password123' },
    });
    expect(loginA.status).toBe(200);
    const tokenA = loginA.data.token;
    const currentMonth = new Date().toISOString().slice(0, 7);

    const insights = await apiRequest('/api/insights', {
      method: 'POST',
      token: tokenA,
      body: { month: currentMonth },
    });
    expect(insights.status).toBe(200);
    expect(insights.data.mode).toBe('rule-based');
    expect(insights.data.providerLabel).toContain('Rule-Based');
    expect(insights.data.highestCategory.category).toBe('Food & Dining');
    expect(insights.data.highestCategory.amountPaise).toBe(12500);
    expect(insights.data.metrics.netPaise).toBe(87500);
    expect(insights.data.summary).toContain('₹1,000');
    expect(insights.data.summary).toContain('₹125');
    expect(insights.data.summary).toContain('₹875');
    expect(insights.data.suggestions.length).toBeGreaterThan(0);
  });

  it('TC7: persists budgets, goals, recurring schedules, subscriptions, challenges & assistant Q&A with isolation', async () => {
    const loginA = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'studenta@example.com', password: 'Password123' },
    });
    const tokenA = loginA.data.token;

    const loginB = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'studentb@example.com', password: 'Password123' },
    });
    const tokenB = loginB.data.token;
    const currentMonth = new Date().toISOString().slice(0, 7);

    // Budget CRUD
    const bCreate = await apiRequest('/api/budgets', {
      method: 'POST',
      token: tokenA,
      body: { category: 'Food & Dining', month_key: currentMonth, limit_paise: 50000, alert_threshold_percent: 80 },
    });
    expect(bCreate.status).toBe(201);
    expect((await apiRequest('/api/budgets', { token: tokenB })).data.budgets).toHaveLength(0);

    // Savings Goal CRUD
    const gCreate = await apiRequest('/api/goals', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Laptop Fund', target_paise: 500000, saved_paise: 100000, category: 'Education' },
    });
    expect(gCreate.status).toBe(201);

    // Recurring CRUD
    const rCreate = await apiRequest('/api/recurring', {
      method: 'POST',
      token: tokenA,
      body: {
        title: 'Monthly Allowance',
        type: 'income',
        amount_paise: 100000,
        category: 'Allowance',
        frequency: 'monthly',
        next_run_on: `${currentMonth}-01`,
      },
    });
    expect(rCreate.status).toBe(201);

    // Subscription CRUD
    const sCreate = await apiRequest('/api/subscriptions', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Cloud Storage',
        amount_paise: 13000,
        billing_cycle: 'monthly',
        category: 'Utilities',
        next_billing_on: `${currentMonth}-15`,
      },
    });
    expect(sCreate.status).toBe(201);

    // Weekly Challenge CRUD
    const cCreate = await apiRequest('/api/challenges', {
      method: 'POST',
      token: tokenA,
      body: { title: 'No-Spend Coffee', target_weekly_paise: 25000, total_weeks: 4 },
    });
    expect(cCreate.status).toBe(201);

    // Assistant Q&A
    const ask = await apiRequest('/api/assistant', {
      method: 'POST',
      token: tokenA,
      body: { month: currentMonth, question: 'How are my subscriptions?' },
    });
    expect(ask.status).toBe(200);
    expect(ask.data.answer).toContain('subscription');
  });
});
