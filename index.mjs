import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createDatabase, hashPassword, seedDefaultCategories, verifyPassword } from './db.mjs';
import { answerFinanceQuestion, generateInsights } from './insights.mjs';
import vercelInsightsHandler from '../api/insights.js';

const AUTH_SECRET = process.env.LOCAL_AUTH_SECRET || 'personal-expense-tracker-dev-secret-change-me';

function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${body}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) {
      throw new Error('Request payload too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain uppercase, lowercase, and at least one number';
  }
  return null;
}

function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validateTransactionPayload(body) {
  const type = body?.type;
  if (type !== 'income' && type !== 'expense') {
    return { error: 'Transaction type must be income or expense' };
  }
  const amountPaise = Number(body?.amount_paise);
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > 100000000000) {
    return { error: 'Amount must be a positive integer in paise (greater than ₹0)' };
  }
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  if (category.length < 1 || category.length > 50) {
    return { error: 'Category must be between 1 and 50 characters' };
  }
  const occurredOn = typeof body?.occurred_on === 'string' ? body.occurred_on.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    return { error: 'Date must be in YYYY-MM-DD format' };
  }
  const note = typeof body?.note === 'string' ? body.note.trim() : '';
  if (note.length > 500) {
    return { error: 'Note must be 500 characters or fewer' };
  }
  return {
    data: { type, amount_paise: amountPaise, category, occurred_on: occurredOn, note },
  };
}

export function createAppServer({ dbPath } = {}) {
  const db = createDatabase(dbPath);

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 200, { ok: true });
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readBody(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
        const password = body.password;

        if (!validateEmail(email)) {
          sendJson(res, 400, { error: 'Please enter a valid email address' });
          return;
        }
        const pwError = validatePassword(password);
        if (pwError) {
          sendJson(res, 400, { error: pwError });
          return;
        }

        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
          sendJson(res, 409, { error: 'An account with this email already exists' });
          return;
        }

        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare('INSERT INTO users (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
          userId,
          email,
          fullName || email.split('@')[0],
          hashPassword(password),
          now,
        );
        seedDefaultCategories(db, userId);

        const user = { id: userId, email, fullName: fullName || email.split('@')[0] };
        const token = signToken({ sub: userId, email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
        sendJson(res, 201, { user, token });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readBody(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        const userRow = db.prepare('SELECT id, email, full_name, password_hash FROM users WHERE email = ?').get(email);
        if (!userRow || !verifyPassword(password, userRow.password_hash)) {
          sendJson(res, 401, { error: 'Invalid email or password' });
          return;
        }

        const user = { id: userRow.id, email: userRow.email, fullName: userRow.full_name };
        const token = signToken({ sub: userRow.id, email: userRow.email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
        sendJson(res, 200, { user, token });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
        const body = await readBody(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (!validateEmail(email)) {
          sendJson(res, 400, { error: 'Please enter a valid email address' });
          return;
        }
        const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        let resetCode = null;
        if (userRow) {
          resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
          db.prepare('UPDATE users SET reset_token = ?, reset_token_expires_at = ? WHERE id = ?').run(
            resetCode,
            expiresAt,
            userRow.id,
          );
        }
        sendJson(res, 200, {
          message: 'If an account matches that email, a password reset code has been generated.',
          devResetCode: resetCode,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
        const body = await readBody(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
        const newPassword = body.newPassword;

        const pwError = validatePassword(newPassword);
        if (pwError) {
          sendJson(res, 400, { error: pwError });
          return;
        }

        const userRow = db
          .prepare('SELECT id, reset_token, reset_token_expires_at FROM users WHERE email = ?')
          .get(email);

        if (
          !userRow ||
          !userRow.reset_token ||
          userRow.reset_token !== code ||
          !userRow.reset_token_expires_at ||
          Date.now() > Date.parse(userRow.reset_token_expires_at)
        ) {
          sendJson(res, 400, { error: 'Invalid or expired reset code' });
          return;
        }

        db.prepare(
          'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL WHERE id = ?',
        ).run(hashPassword(newPassword), userRow.id);

        sendJson(res, 200, { message: 'Password updated successfully. You can now log in.' });
        return;
      }

      // Authenticated routes
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const claims = verifyToken(token);

      // If caller presents a Supabase JWT on /api/insights, delegate to the serverless insights handler
      if (
        !claims?.sub &&
        req.method === 'POST' &&
        pathname === '/api/insights' &&
        token &&
        (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
        (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY)
      ) {
        const body = await readBody(req);
        const mockRes = {
          status(code) {
            return {
              json(payload) {
                sendJson(res, code, payload);
              },
            };
          },
        };
        await vercelInsightsHandler({ method: req.method, headers: req.headers, body }, mockRes);
        return;
      }

      if (!claims?.sub) {
        sendJson(res, 401, { error: 'Authentication required' });
        return;
      }
      const userId = claims.sub;

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const userRow = db.prepare('SELECT id, email, full_name FROM users WHERE id = ?').get(userId);
        if (!userRow) {
          sendJson(res, 401, { error: 'User not found' });
          return;
        }
        sendJson(res, 200, { user: { id: userRow.id, email: userRow.email, fullName: userRow.full_name } });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/categories') {
        const rows = db
          .prepare('SELECT id, user_id, name, type, created_at FROM categories WHERE user_id = ? ORDER BY type, name')
          .all(userId);
        sendJson(res, 200, { categories: rows });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/categories') {
        const body = await readBody(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const type = body.type;
        if (name.length < 1 || name.length > 50) {
          sendJson(res, 400, { error: 'Category name must be 1 to 50 characters' });
          return;
        }
        if (type !== 'income' && type !== 'expense') {
          sendJson(res, 400, { error: 'Category type must be income or expense' });
          return;
        }
        const existing = db
          .prepare('SELECT id FROM categories WHERE user_id = ? AND lower(trim(name)) = lower(?) AND type = ?')
          .get(userId, name, type);
        if (existing) {
          sendJson(res, 409, { error: 'This category already exists' });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare('INSERT INTO categories (id, user_id, name, type, created_at) VALUES (?, ?, ?, ?, ?)').run(
          id,
          userId,
          name,
          type,
          now,
        );
        const created = db.prepare('SELECT id, user_id, name, type, created_at FROM categories WHERE id = ?').get(id);
        sendJson(res, 201, { category: created });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/categories/')) {
        const id = pathname.slice('/api/categories/'.length);
        const result = db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Category not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/transactions') {
        const rows = db
          .prepare(
            'SELECT id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC, created_at DESC',
          )
          .all(userId);
        sendJson(res, 200, { transactions: rows });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/transactions') {
        const body = await readBody(req);
        const validated = validateTransactionPayload(body);
        if (validated.error) {
          sendJson(res, 400, { error: validated.error });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const d = validated.data;
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, d.type, d.amount_paise, d.category, d.occurred_on, d.note, now, now);

        const created = db
          .prepare(
            'SELECT id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at FROM transactions WHERE id = ?',
          )
          .get(id);
        sendJson(res, 201, { transaction: created });
        return;
      }

      if (req.method === 'PATCH' && pathname.startsWith('/api/transactions/')) {
        const id = pathname.slice('/api/transactions/'.length);
        const existing = db
          .prepare('SELECT id FROM transactions WHERE id = ? AND user_id = ?')
          .get(id, userId);
        if (!existing) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        const body = await readBody(req);
        const validated = validateTransactionPayload(body);
        if (validated.error) {
          sendJson(res, 400, { error: validated.error });
          return;
        }
        const d = validated.data;
        const now = new Date().toISOString();
        db.prepare(
          'UPDATE transactions SET type = ?, amount_paise = ?, category = ?, occurred_on = ?, note = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        ).run(d.type, d.amount_paise, d.category, d.occurred_on, d.note, now, id, userId);

        const updated = db
          .prepare(
            'SELECT id, user_id, type, amount_paise, category, occurred_on, note, created_at, updated_at FROM transactions WHERE id = ?',
          )
          .get(id);
        sendJson(res, 200, { transaction: updated });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/transactions/')) {
        const id = pathname.slice('/api/transactions/'.length);
        const result = db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/insights') {
        const body = await readBody(req);
        const month =
          typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month)
            ? body.month
            : new Date().toISOString().slice(0, 7);

        const rows = db
          .prepare(
            'SELECT type, amount_paise, category, occurred_on, note FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC LIMIT 500',
          )
          .all(userId);
        const insights = await generateInsights(rows, month);
        sendJson(res, 200, insights);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/assistant') {
        const body = await readBody(req);
        const month =
          typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month)
            ? body.month
            : new Date().toISOString().slice(0, 7);
        const question = typeof body.question === 'string' ? body.question.trim() : '';
        const rows = db
          .prepare('SELECT type, amount_paise, category, occurred_on, note FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC LIMIT 500')
          .all(userId);
        const budgets = db.prepare('SELECT * FROM budgets WHERE user_id = ?').all(userId);
        const goals = db.prepare('SELECT * FROM savings_goals WHERE user_id = ?').all(userId);
        const subscriptions = db.prepare('SELECT * FROM subscriptions WHERE user_id = ?').all(userId);
        const reply = await answerFinanceQuestion(rows, month, question, { budgets, goals, subscriptions });
        sendJson(res, 200, reply);
        return;
      }

      // Budgets CRUD
      if (req.method === 'GET' && pathname === '/api/budgets') {
        const rows = db.prepare('SELECT * FROM budgets WHERE user_id = ? ORDER BY month_key DESC, category ASC').all(userId);
        sendJson(res, 200, { budgets: rows });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/budgets') {
        const body = await readBody(req);
        const category = typeof body.category === 'string' ? body.category.trim() : '';
        const monthKey = typeof body.month_key === 'string' ? body.month_key.trim() : '';
        const limitPaise = Number(body.limit_paise);
        const threshold = Number(body.alert_threshold_percent ?? 80);
        if (!category || !/^\d{4}-\d{2}$/.test(monthKey) || !Number.isInteger(limitPaise) || limitPaise <= 0) {
          sendJson(res, 400, { error: 'Invalid budget payload' });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO budgets (id, user_id, category, month_key, limit_paise, alert_threshold_percent, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, category, monthKey, limitPaise, Math.min(100, Math.max(10, Math.round(threshold))), now, now);
        sendJson(res, 201, { budget: db.prepare('SELECT * FROM budgets WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'PATCH' && pathname.startsWith('/api/budgets/')) {
        const id = pathname.slice('/api/budgets/'.length);
        const body = await readBody(req);
        const limitPaise = Number(body.limit_paise);
        const threshold = Number(body.alert_threshold_percent ?? 80);
        if (!Number.isInteger(limitPaise) || limitPaise <= 0) {
          sendJson(res, 400, { error: 'Invalid limit_paise' });
          return;
        }
        const resUpdate = db
          .prepare('UPDATE budgets SET limit_paise = ?, alert_threshold_percent = ?, updated_at = ? WHERE id = ? AND user_id = ?')
          .run(limitPaise, Math.min(100, Math.max(10, Math.round(threshold))), new Date().toISOString(), id, userId);
        if (resUpdate.changes === 0) {
          sendJson(res, 404, { error: 'Budget not found' });
          return;
        }
        sendJson(res, 200, { budget: db.prepare('SELECT * FROM budgets WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'DELETE' && pathname.startsWith('/api/budgets/')) {
        const id = pathname.slice('/api/budgets/'.length);
        const result = db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Budget not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      // Savings Goals CRUD
      if (req.method === 'GET' && pathname === '/api/goals') {
        const rows = db.prepare('SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC').all(userId);
        sendJson(res, 200, { goals: rows });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/goals') {
        const body = await readBody(req);
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const targetPaise = Number(body.target_paise);
        const savedPaise = Number(body.saved_paise ?? 0);
        const targetDate = typeof body.target_date === 'string' && body.target_date ? body.target_date : null;
        const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'General';
        if (!title || !Number.isInteger(targetPaise) || targetPaise <= 0 || !Number.isInteger(savedPaise) || savedPaise < 0) {
          sendJson(res, 400, { error: 'Invalid savings goal payload' });
          return;
        }
        const status = savedPaise >= targetPaise ? 'completed' : (body.status || 'active');
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO savings_goals (id, user_id, title, target_paise, saved_paise, target_date, category, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, title, targetPaise, savedPaise, targetDate, category, status, now, now);
        sendJson(res, 201, { goal: db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'PATCH' && pathname.startsWith('/api/goals/')) {
        const id = pathname.slice('/api/goals/'.length);
        const existing = db.prepare('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?').get(id, userId);
        if (!existing) {
          sendJson(res, 404, { error: 'Goal not found' });
          return;
        }
        const body = await readBody(req);
        const title = typeof body.title === 'string' ? body.title.trim() : existing.title;
        const targetPaise = body.target_paise !== undefined ? Number(body.target_paise) : existing.target_paise;
        const savedPaise = body.saved_paise !== undefined ? Number(body.saved_paise) : existing.saved_paise;
        const targetDate = body.target_date !== undefined ? (body.target_date || null) : existing.target_date;
        const category = typeof body.category === 'string' ? body.category.trim() : existing.category;
        const status = body.status || (savedPaise >= targetPaise ? 'completed' : existing.status);
        db.prepare(
          'UPDATE savings_goals SET title = ?, target_paise = ?, saved_paise = ?, target_date = ?, category = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        ).run(title, targetPaise, savedPaise, targetDate, category, status, new Date().toISOString(), id, userId);
        sendJson(res, 200, { goal: db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'DELETE' && pathname.startsWith('/api/goals/')) {
        const id = pathname.slice('/api/goals/'.length);
        const result = db.prepare('DELETE FROM savings_goals WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Goal not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      // Recurring Transactions CRUD
      if (req.method === 'GET' && pathname === '/api/recurring') {
        const rows = db.prepare('SELECT * FROM recurring_transactions WHERE user_id = ? ORDER BY next_run_on ASC').all(userId);
        sendJson(res, 200, { recurring: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })) });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/recurring') {
        const body = await readBody(req);
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const type = body.type;
        const amountPaise = Number(body.amount_paise);
        const category = typeof body.category === 'string' ? body.category.trim() : '';
        const frequency = body.frequency;
        const nextRunOn = typeof body.next_run_on === 'string' ? body.next_run_on.trim() : '';
        const note = typeof body.note === 'string' ? body.note.trim() : '';
        if (!title || (type !== 'income' && type !== 'expense') || !Number.isInteger(amountPaise) || amountPaise <= 0 || !category || !nextRunOn) {
          sendJson(res, 400, { error: 'Invalid recurring transaction payload' });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO recurring_transactions (id, user_id, title, type, amount_paise, category, frequency, next_run_on, is_active, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, title, type, amountPaise, category, frequency || 'monthly', nextRunOn, body.is_active === false ? 0 : 1, note, now, now);
        const created = db.prepare('SELECT * FROM recurring_transactions WHERE id = ?').get(id);
        sendJson(res, 201, { item: { ...created, is_active: Boolean(created.is_active) } });
        return;
      }
      if (req.method === 'PATCH' && pathname.startsWith('/api/recurring/')) {
        const id = pathname.slice('/api/recurring/'.length);
        const existing = db.prepare('SELECT * FROM recurring_transactions WHERE id = ? AND user_id = ?').get(id, userId);
        if (!existing) {
          sendJson(res, 404, { error: 'Recurring entry not found' });
          return;
        }
        const body = await readBody(req);
        const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;
        const nextRunOn = typeof body.next_run_on === 'string' ? body.next_run_on : existing.next_run_on;
        const amountPaise = body.amount_paise !== undefined ? Number(body.amount_paise) : existing.amount_paise;
        const title = typeof body.title === 'string' ? body.title.trim() : existing.title;
        db.prepare(
          'UPDATE recurring_transactions SET title = ?, amount_paise = ?, next_run_on = ?, is_active = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        ).run(title, amountPaise, nextRunOn, isActive, new Date().toISOString(), id, userId);
        const updated = db.prepare('SELECT * FROM recurring_transactions WHERE id = ?').get(id);
        sendJson(res, 200, { item: { ...updated, is_active: Boolean(updated.is_active) } });
        return;
      }
      if (req.method === 'DELETE' && pathname.startsWith('/api/recurring/')) {
        const id = pathname.slice('/api/recurring/'.length);
        const result = db.prepare('DELETE FROM recurring_transactions WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Recurring entry not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      // Subscriptions CRUD
      if (req.method === 'GET' && pathname === '/api/subscriptions') {
        const rows = db.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY next_billing_on ASC').all(userId);
        sendJson(res, 200, { subscriptions: rows });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/subscriptions') {
        const body = await readBody(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const amountPaise = Number(body.amount_paise);
        const billingCycle = body.billing_cycle || 'monthly';
        const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'Entertainment';
        const nextBillingOn = typeof body.next_billing_on === 'string' ? body.next_billing_on.trim() : '';
        const note = typeof body.note === 'string' ? body.note.trim() : '';
        if (!name || !Number.isInteger(amountPaise) || amountPaise <= 0 || !nextBillingOn) {
          sendJson(res, 400, { error: 'Invalid subscription payload' });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO subscriptions (id, user_id, name, amount_paise, billing_cycle, category, next_billing_on, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, name, amountPaise, billingCycle, category, nextBillingOn, body.status || 'active', note, now, now);
        sendJson(res, 201, { subscription: db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'PATCH' && pathname.startsWith('/api/subscriptions/')) {
        const id = pathname.slice('/api/subscriptions/'.length);
        const existing = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(id, userId);
        if (!existing) {
          sendJson(res, 404, { error: 'Subscription not found' });
          return;
        }
        const body = await readBody(req);
        const status = body.status || existing.status;
        const amountPaise = body.amount_paise !== undefined ? Number(body.amount_paise) : existing.amount_paise;
        const nextBillingOn = typeof body.next_billing_on === 'string' ? body.next_billing_on : existing.next_billing_on;
        db.prepare(
          'UPDATE subscriptions SET status = ?, amount_paise = ?, next_billing_on = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        ).run(status, amountPaise, nextBillingOn, new Date().toISOString(), id, userId);
        sendJson(res, 200, { subscription: db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'DELETE' && pathname.startsWith('/api/subscriptions/')) {
        const id = pathname.slice('/api/subscriptions/'.length);
        const result = db.prepare('DELETE FROM subscriptions WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Subscription not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      // Weekly Savings Challenges CRUD
      if (req.method === 'GET' && pathname === '/api/challenges') {
        const rows = db.prepare('SELECT * FROM savings_challenges WHERE user_id = ? ORDER BY created_at DESC').all(userId);
        sendJson(res, 200, { challenges: rows });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/challenges') {
        const body = await readBody(req);
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const targetWeeklyPaise = Number(body.target_weekly_paise);
        const totalWeeks = Number(body.total_weeks ?? 4);
        if (!title || !Number.isInteger(targetWeeklyPaise) || targetWeeklyPaise <= 0 || !Number.isInteger(totalWeeks) || totalWeeks < 1) {
          sendJson(res, 400, { error: 'Invalid challenge payload' });
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO savings_challenges (id, user_id, title, target_weekly_paise, total_weeks, completed_weeks, saved_paise, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)',
        ).run(id, userId, title, targetWeeklyPaise, totalWeeks, 'active', now, now);
        sendJson(res, 201, { challenge: db.prepare('SELECT * FROM savings_challenges WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'PATCH' && pathname.startsWith('/api/challenges/')) {
        const id = pathname.slice('/api/challenges/'.length);
        const existing = db.prepare('SELECT * FROM savings_challenges WHERE id = ? AND user_id = ?').get(id, userId);
        if (!existing) {
          sendJson(res, 404, { error: 'Challenge not found' });
          return;
        }
        const body = await readBody(req);
        const completedWeeks = body.completed_weeks !== undefined ? Number(body.completed_weeks) : existing.completed_weeks;
        const savedPaise = body.saved_paise !== undefined ? Number(body.saved_paise) : existing.saved_paise;
        const status = completedWeeks >= existing.total_weeks ? 'completed' : (body.status || existing.status);
        db.prepare(
          'UPDATE savings_challenges SET completed_weeks = ?, saved_paise = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        ).run(completedWeeks, savedPaise, status, new Date().toISOString(), id, userId);
        sendJson(res, 200, { challenge: db.prepare('SELECT * FROM savings_challenges WHERE id = ?').get(id) });
        return;
      }
      if (req.method === 'DELETE' && pathname.startsWith('/api/challenges/')) {
        const id = pathname.slice('/api/challenges/'.length);
        const result = db.prepare('DELETE FROM savings_challenges WHERE id = ? AND user_id = ?').run(id, userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: 'Challenge not found' });
          return;
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      sendJson(res, 404, { error: 'Endpoint not found' });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
    }
  });

  return { server, db };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile('.env');
    } catch {
      // Ignore optional .env load error
    }
  }
  const port = Number(process.env.PORT || 4000);
  const { server } = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Local Expense Tracker API listening on http://127.0.0.1:${port}`);
  });
}
