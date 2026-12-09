# Personal Expense Tracker

**Category:** AI-Assisted Personal Finance Management Platform  
**Currency:** Indian Rupees (`₹` / INR) with exact integer-paise persistence (`₹1 = 100 paise`)

A full-stack personal finance management web application enabling students and adults to track income and expenses, manage monthly category budgets and overspending alerts, track savings goals and weekly challenges, monitor recurring bills and subscriptions, inspect interactive reports, and query an AI-assisted finance assistant.

---

## Core Modules

- **Authentication & Isolation:** Supabase Auth (Signup, Login, Logout, Forgot/Reset Password, password validation checklist) with strict Row Level Security (`auth.uid() = user_id`).
- **Overview Dashboard:** Real-time Total Income, Total Expenses, Available Balance, Monthly Savings, **Financial Health Score (0–100)**, **Monthly Spending Forecast**, **Overspending Alerts**, 6-month Income vs Expense chart, Category-wise Donut chart, Monthly Spending Trend, and Recent Transactions.
- **Transactions Ledger:** Full ledger with search, type/category/date-range filters, sorting, inline category manager, edit modal, and delete confirmation dialog.
- **Budgets & Alerts:** Monthly category spending caps with configurable alert thresholds (`10%–100%`) and live utilization bars.
- **Goals & Weekly Challenges:** Savings goals with progress tracking & quick INR deposits, plus weekly savings challenges with week-by-week streak check-ins.
- **Recurring & Subscriptions:** Recurring income/expense scheduler with one-click **Log Now** posting into `transactions`, plus Subscription Manager with normalized monthly spend.
- **Reports:** Monthly KPIs, interactive Recharts visualizations, readable financial summary, **Export CSV**, and **Print / PDF** statement support.
- **AI Insights & Finance Assistant:** Server-side Gemini AI integration (`api/insights.js` on Vercel or Supabase Edge Function `expense-insights`) with interactive Q&A and a clearly labelled **Rule-Based Mode** fallback when `GEMINI_API_KEY` is not configured.

---

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Radix UI primitives, Lucide React, Recharts, Zod, React Router DOM.
- **Backend & Database:** Supabase Authentication, Supabase PostgreSQL, Row Level Security (RLS), PostgreSQL Analytics RPCs, and Vercel Serverless Function ([api/insights.js](api/insights.js)) / Supabase Edge Function ([supabase/functions/expense-insights/index.ts](supabase/functions/expense-insights/index.ts)).

---

## Database Schema & Migrations

All financial amounts are stored as integer paise (`BIGINT`, e.g., `₹1,000 = 100000`, `₹125 = 12500`) to avoid floating-point rounding errors. Every user-owned table has foreign keys to `auth.users(id) ON DELETE CASCADE`, constraints, indexes, `updated_at` triggers, and RLS policies enforcing `auth.uid() = user_id`.

1. **[supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql)**
   - `public.categories`, `public.transactions`
   - Triggers (`set_updated_at`, `handle_new_user` seeding 16 default INR categories)
   - RLS-enforced RPCs (`ensure_default_categories`, `get_financial_summary`, `get_category_breakdown`)
2. **[supabase/migrations/002_wealth_platform_tables.sql](supabase/migrations/002_wealth_platform_tables.sql)**
   - `public.budgets`, `public.savings_goals`, `public.recurring_transactions`, `public.subscriptions`, `public.savings_challenges`

### Setup Instructions (Supabase)
1. Open **Supabase Dashboard → SQL Editor → New Query**.
2. Execute `supabase/migrations/001_initial_schema.sql`.
3. Execute `supabase/migrations/002_wealth_platform_tables.sql`.
4. *(Optional)* To seed `₹1,000` income and `₹125` expense for your first registered user, run `supabase/seed.sql`.

---

## Environment Variables

Copy `.env.example` to `.env` for local development (never commit `.env`; it is listed in `.gitignore`):

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

# Server-side variables for Vercel /api/insights
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
GEMINI_API_KEY=
```

---

## Local Commands

```bash
npm install
npm run dev:client   # Start Vite frontend connected to Supabase
npm run build        # Typecheck + production bundle (dist/)
npm test             # Run Vitest suite
```

---

## GitHub & Vercel Deployment

### 1. Push to GitHub
```bash
git init
git add .
git commit -m "Initial production release: Personal Expense Tracker"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 2. Deploy on Vercel
1. Import the GitHub repository in [vercel.com/new](https://vercel.com/new).
2. Confirm build settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variables** in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY` *(optional; server-only)*
4. Deploy.
5. In **Supabase Dashboard → Authentication → URL Configuration**, set **Site URL** to `https://<your-app>.vercel.app` and add `https://<your-app>.vercel.app/**` under **Redirect URLs**.
