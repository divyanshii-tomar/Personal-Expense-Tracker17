import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  PiggyBank,
  Plus,
  Pencil,
  Trash2,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Calendar,
  Sparkles,
  HeartPulse,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  computeCategoryBreakdown,
  computeFinancialHealth,
  computeFinancialSummary,
  computeMonthlySeries,
} from '@/lib/analytics';
import { formatINR } from '@/lib/currency';
import { formatDisplayDate, formatMonthLabel, getCurrentMonthKey } from '@/lib/utils';
import type {
  Budget,
  RecurringTransaction,
  SavingsGoal,
  Subscription,
  Transaction,
} from '@/types/finance';

interface OverviewPageProps {
  transactions: Transaction[];
  budgets?: Budget[];
  goals?: SavingsGoal[];
  subscriptions?: Subscription[];
  recurring?: RecurringTransaction[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAdd: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
}

const PIE_COLORS = [
  '#087F5B',
  '#7C3AED',
  '#E04F5F',
  '#10B981',
  '#D9A441',
  '#6366F1',
  '#EC4899',
  '#0EA5E9',
];

function formatRupeeAxis(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${value}`;
}

export function OverviewPage({
  transactions,
  budgets = [],
  goals = [],
  subscriptions = [],
  recurring = [],
  loading,
  error,
  onRetry,
  onOpenAdd,
  onEditTransaction,
  onRequestDelete,
}: OverviewPageProps) {
  const currentMonthKey = getCurrentMonthKey();
  const currentMonthLabel = formatMonthLabel(currentMonthKey);

  const summary = useMemo(
    () => computeFinancialSummary(transactions, currentMonthKey),
    [transactions, currentMonthKey],
  );

  const health = useMemo(
    () =>
      computeFinancialHealth(
        transactions,
        budgets,
        goals,
        subscriptions,
        recurring,
        currentMonthKey,
      ),
    [transactions, budgets, goals, subscriptions, recurring, currentMonthKey],
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(transactions, 6, currentMonthKey),
    [transactions, currentMonthKey],
  );

  const currentMonthCategories = useMemo(
    () => computeCategoryBreakdown(transactions, 'expense', currentMonthKey),
    [transactions, currentMonthKey],
  );

  const allTimeCategories = useMemo(
    () => computeCategoryBreakdown(transactions, 'expense'),
    [transactions],
  );

  const categoryChartData =
    currentMonthCategories.length > 0 ? currentMonthCategories : allTimeCategories;
  const showingAllTimeCategories =
    currentMonthCategories.length === 0 && allTimeCategories.length > 0;

  const totalDisplayedExpensePaise = useMemo(
    () => categoryChartData.reduce((acc, item) => acc + item.amountPaise, 0),
    [categoryChartData],
  );

  const recentTransactions = useMemo(() => transactions.slice(0, 6), [transactions]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-rose-200 dark:border-rose-900/60">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="h-10 w-10 text-[#E04F5F]" />
          <h2 className="mt-3 font-display text-lg font-bold">Unable to load financial data</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{error}</p>
          <Button onClick={onRetry} variant="outline" className="mt-4">
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      {/* Hero Financial Summary Banner */}
      <Card className="relative overflow-hidden border-emerald-200/70 bg-gradient-to-r from-[#E8F5EF] via-white to-violet-50/90 dark:border-emerald-800/40 dark:from-[#0D2C23] dark:via-[#0F1E2B] dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-violet-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-36 w-36 rounded-full bg-emerald-400/15 blur-2xl" />
        <CardContent className="relative flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#087F5B] shadow-2xs dark:border-emerald-800/50 dark:bg-[#0B1620]/80 dark:text-[#34D399]">
              <Calendar className="h-3.5 w-3.5" />
              {currentMonthLabel} Financial Summary
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 sm:text-base">
              This month you recorded{' '}
              <span className="font-bold text-[#087F5B] dark:text-[#34D399]">
                {formatINR(summary.monthlyIncomePaise)}
              </span>{' '}
              in income and{' '}
              <span className="font-bold text-[#E04F5F] dark:text-rose-400">
                {formatINR(summary.monthlyExpensePaise)}
              </span>{' '}
              in expenses, leaving a monthly net of{' '}
              <span className="font-extrabold text-[#0F2438] dark:text-white">
                {formatINR(summary.monthlySavingsPaise)}
              </span>
              .
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Button onClick={onOpenAdd} size="sm">
              <Plus className="h-4 w-4" />
              Add Entry
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/insights">
                <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                AI Insights
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/reports">
                Full Reports
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Empty onboarding banner when zero records exist */}
      {transactions.length === 0 && (
        <Card className="border-dashed border-emerald-300/80 bg-gradient-to-br from-white via-[#E8F5EF]/30 to-violet-50/40 dark:border-emerald-800/50 dark:from-[#0F1E2B] dark:to-violet-950/20">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087F5B] to-violet-600 text-white shadow-lg">
              <Wallet className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold">Start tracking your INR finances</h2>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
              No transactions recorded yet. Add your income (e.g. ₹1,000) and expenses (e.g. ₹125)
              to see live balances, category charts, and personalized insights.
            </p>
            <Button onClick={onOpenAdd} className="mt-5">
              <Plus className="h-4 w-4" />
              Add First Transaction
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 4 Eye-Catching Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="group relative overflow-hidden hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(8,127,91,0.35)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#087F5B] to-[#34D399]" />
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Income
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F5EF] to-emerald-100 text-[#087F5B] transition-transform duration-200 group-hover:scale-105 dark:from-[#0D2C23] dark:to-emerald-950/60 dark:text-[#34D399]">
                <ArrowDownLeft className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="kpi-total-income"
              className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#087F5B] dark:text-[#34D399] sm:text-3xl"
            >
              {formatINR(summary.totalIncomePaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {currentMonthLabel}: {formatINR(summary.monthlyIncomePaise)}
            </p>
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(224,79,95,0.3)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#E04F5F] to-rose-400" />
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Expenses
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 to-rose-100 text-[#E04F5F] transition-transform duration-200 group-hover:scale-105 dark:from-rose-950/70 dark:to-rose-900/40 dark:text-rose-400">
                <ArrowUpRight className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="kpi-total-expenses"
              className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#E04F5F] dark:text-rose-400 sm:text-3xl"
            >
              {formatINR(summary.totalExpensePaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {currentMonthLabel}: {formatINR(summary.monthlyExpensePaise)}
            </p>
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden border-emerald-200/90 bg-gradient-to-br from-[#087F5B] via-[#099268] to-[#0F766E] text-white shadow-[0_16px_38px_-14px_rgba(8,127,91,0.55)] hover:-translate-y-0.5 dark:border-emerald-700/50 dark:from-[#0B5D44] dark:via-[#087F5B] dark:to-[#1E3A5F]">
          <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10 blur-xl" />
          <CardContent className="relative p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Available Balance
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white backdrop-blur-sm transition-transform duration-200 group-hover:scale-105">
                <Wallet className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="kpi-current-balance"
              className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
            >
              {formatINR(summary.balancePaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-emerald-100/90">
              {summary.balancePaise >= 0 ? 'Positive net balance' : 'Expenses exceed income'}
            </p>
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(124,58,237,0.3)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-500 to-indigo-500" />
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Savings
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-50 to-indigo-100 text-violet-600 transition-transform duration-200 group-hover:scale-105 dark:from-violet-950/60 dark:to-indigo-950/40 dark:text-violet-300">
                <PiggyBank className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="kpi-monthly-savings"
              className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F2438] dark:text-white sm:text-3xl"
            >
              {formatINR(summary.monthlySavingsPaise)}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              {summary.monthlyIncomePaise > 0 ? (
                <Badge variant="lavender">{summary.savingsRatePercent}% savings rate</Badge>
              ) : (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Net cashflow for {currentMonthLabel}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Financial Health Score + Monthly Forecast & Overspending Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F5EF] to-violet-100 text-[#087F5B] dark:from-[#0D2C23] dark:to-violet-950/60 dark:text-[#34D399]">
                <HeartPulse className="h-4 w-4" />
              </span>
              <div>
                <CardTitle>Financial Health Score</CardTitle>
                <CardDescription>Computed live from savings, budgets, reserve &amp; goals</CardDescription>
              </div>
            </div>
            <Badge
              variant={
                health.score >= 75 ? 'default' : health.score >= 45 ? 'lavender' : 'gold'
              }
            >
              {health.grade} ({health.score}/100)
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#087F5B] via-[#10B981] to-violet-600 transition-all duration-500"
                style={{ width: `${Math.max(health.score, 2)}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {health.factors.map((f) => (
                <div
                  key={f.label}
                  className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-[#0B1620]"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{f.label}</span>
                    <span className="text-[#087F5B] dark:text-[#34D399]">
                      {f.score}/{f.maxScore}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{f.detail}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div>
                <CardTitle>Spending Forecast &amp; Alerts</CardTitle>
                <CardDescription>
                  Projected {currentMonthLabel} outflow &amp; active budget warnings
                </CardDescription>
              </div>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/budgets">Manage Budgets</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1620]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Projected Spend
                </span>
                <p className="mt-1 font-display text-lg font-extrabold text-[#0F2438] dark:text-white">
                  {formatINR(health.forecast.projectedExpensePaise)}
                </p>
                <p className="text-[11px] text-slate-500">
                  Day {health.forecast.daysElapsed} of {health.forecast.daysInMonth} pace
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1620]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Subscriptions / Mo
                </span>
                <p className="mt-1 font-display text-lg font-extrabold text-violet-700 dark:text-violet-300">
                  {formatINR(health.forecast.monthlySubscriptionPaise)}
                </p>
                <p className="text-[11px] text-slate-500">
                  + {formatINR(health.forecast.recurringExpensePaise)} recurring bills
                </p>
              </div>
            </div>

            {health.overspendingAlerts.length > 0 ? (
              <div className="space-y-2">
                {health.overspendingAlerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className={
                      alert.severity === 'critical'
                        ? 'flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                        : 'flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                    }
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{alert.message}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No overspending alerts triggered for {currentMonthLabel}. Set category limits in Budgets to enable automated alerts.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 1: Income vs Expense + Category Donut */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Income vs Expense (6 Months)</CardTitle>
              <CardDescription>
                Monthly cashflow comparison calculated from your database ledger
              </CardDescription>
            </div>
            <div className="hidden items-center gap-3 text-xs font-semibold sm:flex">
              <span className="flex items-center gap-1.5 text-[#087F5B] dark:text-[#34D399]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#087F5B]" />
                Income
              </span>
              <span className="flex items-center gap-1.5 text-[#E04F5F] dark:text-rose-400">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E04F5F]" />
                Expenses
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ovIncomeBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" />
                      <stop offset="100%" stopColor="#087F5B" />
                    </linearGradient>
                    <linearGradient id="ovExpenseBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FB7185" />
                      <stop offset="100%" stopColor="#E04F5F" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={formatRupeeAxis}
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatINR(Math.round(Number(value) * 100)),
                      name === 'incomeRupees' ? 'Income' : 'Expenses',
                    ]}
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid rgba(148,163,184,0.25)',
                      boxShadow: '0 10px 25px -10px rgba(15,36,56,0.2)',
                    }}
                  />
                  <Bar dataKey="incomeRupees" name="incomeRupees" fill="url(#ovIncomeBar)" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="expenseRupees" name="expenseRupees" fill="url(#ovExpenseBar)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Category-wise Expense Breakdown</CardTitle>
            <CardDescription>
              {showingAllTimeCategories
                ? 'All-time expense distribution by category'
                : `${currentMonthLabel} expense distribution`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {categoryChartData.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1620]/50 dark:text-slate-400">
                <p>No expenses recorded yet.</p>
                <Button onClick={onOpenAdd} variant="secondary" size="sm" className="mt-3">
                  Record an Expense
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryChartData}
                        dataKey="amountRupees"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {categoryChartData.map((entry, idx) => (
                          <Cell key={entry.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatINR(Math.round(Number(value) * 100))}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Spent
                    </span>
                    <span className="font-display text-sm font-extrabold">
                      {formatINR(totalDisplayedExpensePaise)}
                    </span>
                  </div>
                </div>

                <div className="max-h-28 space-y-2 overflow-y-auto pr-1">
                  {categoryChartData.map((item, idx) => (
                    <div key={item.category} className="flex items-center justify-between text-xs sm:text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="truncate font-semibold">{item.category}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold">{formatINR(item.amountPaise)}</span>
                        <Badge variant="neutral" className="px-2 py-0 text-[11px]">
                          {item.percentage}%
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Monthly Spending Trend + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Monthly Spending Trend</CardTitle>
            <CardDescription>6-month expense trajectory in INR</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="expenseTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={formatRupeeAxis}
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatINR(Math.round(Number(value) * 100)), 'Expenses']}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenseRupees"
                    stroke="#7C3AED"
                    strokeWidth={2.5}
                    fill="url(#expenseTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest recorded income and expense entries</CardDescription>
            </div>
            <Button asChild variant="secondary" size="sm">
              <Link to="/transactions">
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1620]/50 dark:text-slate-400">
                <p>Your recent transactions will appear here.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-2.5 transition-colors hover:border-slate-200 hover:bg-white dark:border-slate-800/70 dark:bg-[#0B1620]/60 dark:hover:bg-[#142535]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={
                          tx.type === 'income'
                            ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EF] text-[#087F5B] dark:bg-[#0D2C23] dark:text-[#34D399]'
                            : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#E04F5F] dark:bg-rose-950/60 dark:text-rose-400'
                        }
                      >
                        {tx.type === 'income' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold">{tx.category}</span>
                          <Badge variant={tx.type === 'income' ? 'default' : 'expense'}>
                            {tx.type}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {formatDisplayDate(tx.occurred_on)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={
                          tx.type === 'income'
                            ? 'text-sm font-extrabold text-[#087F5B] dark:text-[#34D399]'
                            : 'text-sm font-extrabold text-[#E04F5F] dark:text-rose-400'
                        }
                      >
                        {formatINR(tx.type === 'income' ? tx.amount_paise : -tx.amount_paise, {
                          showSign: tx.type === 'income',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={`Edit ${tx.category} transaction`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(tx)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-[#E04F5F] dark:hover:bg-rose-950/50 cursor-pointer"
                        aria-label={`Delete ${tx.category} transaction`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
