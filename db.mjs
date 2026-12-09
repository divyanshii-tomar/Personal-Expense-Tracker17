import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_CATEGORIES = [
  { name: 'Salary', type: 'income' },
  { name: 'Allowance', type: 'income' },
  { name: 'Freelance', type: 'income' },
  { name: 'Scholarship', type: 'income' },
  { name: 'Investment', type: 'income' },
  { name: 'Other Income', type: 'income' },
  { name: 'Food & Dining', type: 'expense' },
  { name: 'Transport', type: 'expense' },
  { name: 'Groceries', type: 'expense' },
  { name: 'Hostel & Rent', type: 'expense' },
  { name: 'Education', type: 'expense' },
  { name: 'Shopping', type: 'expense' },
  { name: 'Utilities', type: 'expense' },
  { name: 'Entertainment', type: 'expense' },
  { name: 'Health', type: 'expense' },
  { name: 'Other Expense', type: 'expense' },
];

export function createDatabase(dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'expense-tracker.db')) {
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      reset_token TEXT,
      reset_token_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 50),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS categories_user_name_type_unique_idx
      ON categories (user_id, lower(trim(name)), type);

    CREATE INDEX IF NOT EXISTS categories_user_type_idx
      ON categories (user_id, type);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
      category TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 50),
      occurred_on TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS transactions_user_occurred_idx
      ON transactions (user_id, occurred_on DESC, created_at DESC);

    CREATE INDEX IF NOT EXISTS transactions_user_type_idx
      ON transactions (user_id, type);

    CREATE INDEX IF NOT EXISTS transactions_user_category_idx
      ON transactions (user_id, category);

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 50),
      month_key TEXT NOT NULL,
      limit_paise INTEGER NOT NULL CHECK (limit_paise > 0 AND limit_paise <= 100000000000),
      alert_threshold_percent INTEGER NOT NULL DEFAULT 80 CHECK (alert_threshold_percent BETWEEN 10 AND 100),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS budgets_user_month_category_unique_idx
      ON budgets (user_id, month_key, lower(trim(category)));

    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
      target_paise INTEGER NOT NULL CHECK (target_paise > 0 AND target_paise <= 100000000000),
      saved_paise INTEGER NOT NULL DEFAULT 0 CHECK (saved_paise >= 0 AND saved_paise <= 100000000000),
      target_date TEXT,
      category TEXT NOT NULL DEFAULT 'General',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recurring_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
      category TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 50),
      frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
      next_run_on TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000000),
      billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
      category TEXT NOT NULL DEFAULT 'Entertainment',
      next_billing_on TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS savings_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
      target_weekly_paise INTEGER NOT NULL CHECK (target_weekly_paise > 0 AND target_weekly_paise <= 100000000000),
      total_weeks INTEGER NOT NULL DEFAULT 4 CHECK (total_weeks BETWEEN 1 AND 52),
      completed_weeks INTEGER NOT NULL DEFAULT 0 CHECK (completed_weeks >= 0 AND completed_weeks <= 52),
      saved_paise INTEGER NOT NULL DEFAULT 0 CHECK (saved_paise >= 0 AND saved_paise <= 100000000000),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  return db;
}

export function seedDefaultCategories(db, userId) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO categories (id, user_id, name, type, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  for (const cat of DEFAULT_CATEGORIES) {
    stmt.run(crypto.randomUUID(), userId, cat.name, cat.type, now);
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}
