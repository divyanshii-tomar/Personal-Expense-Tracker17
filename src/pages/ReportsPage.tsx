import { useMemo, useState } from 'react';
import {
  BarChart3,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Calendar,
  Download,
  Printer,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  computeCategoryBreakdown,
  computeFinancialSummary,
  computeMonthlySeries,
} from '@/lib/analytics';
import { formatINR } from '@/lib/currency';
import { formatMonthLabel, getCurrentMonthKey } from '@/lib/utils';
import type { Transaction } from '@/types/finance';

interface ReportsPageProps {
  transactions: Transaction[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAdd: () => void;
}

const CHART_COLORS = [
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

export function ReportsPage({
  transactions,
  loading,
  error,
  onRetry,
  onOpenAdd,
}: ReportsPageProps) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());

  const monthSummary = useMemo(
    () => computeFinancialSummary(transactions, selectedMonth),
    [transactions, selectedMonth],
  );

  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.occurred_on.startsWith(selectedMonth)),
    [transactions, selectedMonth],
  );

  const expenseCategories = useMemo(
    () => computeCategoryBreakdown(transactions, 'expense', selectedMonth),
    [transactions, selectedMonth],
  );

  const incomeCategories = useMemo(
    () => computeCategoryBreakdown(transactions, 'income', selectedMonth),
    [transactions, selectedMonth],
  );

  const monthlyTrends = useMemo(
    () => computeMonthlySeries(transactions, 6, selectedMonth),
    [transactions, selectedMonth],
  );

  const comparisonData = useMemo(
    () => [
      {
        name: formatMonthLabel(selectedMonth),
        Income: Number((monthSummary.monthlyIncomePaise / 100).toFixed(2)),
        Expenses: Number((monthSummary.monthlyExpensePaise / 100).toFixed(2)),
      },
    ],
    [selectedMonth, monthSummary],
  );

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Category', 'Amount (INR)', 'Note'];
    const rows = monthTransactions.map((tx) => [
      tx.occurred_on,
      tx.type,
      `"${tx.category.replace(/"/g, '""')}"`,
      (tx.amount_paise / 100).toFixed(2),
      `"${(tx.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-report-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-rose-200 dark:border-rose-900/60">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="h-10 w-10 text-[#E04F5F]" />
          <h2 className="mt-3 font-display text-lg font-bold">Failed to load reports</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{error}</p>
          <Button onClick={onRetry} variant="outline" className="mt-4">
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const topExpenseCat = expenseCategories[0] ?? null;

  return (
    <div className="animate-fade-up space-y-6">
      {/* Report Controls */}
      <Card className="overflow-hidden border-emerald-200/70 bg-gradient-to-r from-[#E8F5EF]/70 via-white to-violet-50/70 dark:border-emerald-800/40 dark:from-[#0D2C23]/60 dark:via-[#0F1E2B] dark:to-violet-950/30">
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#087F5B] dark:border-emerald-800/50 dark:bg-[#0B1620]/80 dark:text-[#34D399]">
              <Calendar className="h-3.5 w-3.5" />
              Monthly Financial Report
            </div>
            <h2 className="font-display text-xl font-extrabold">{formatMonthLabel(selectedMonth)}</h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">
              {monthTransactions.length} transaction{monthTransactions.length === 1 ? '' : 's'} recorded in this period
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/75 bg-white/85 p-2 shadow-2xs dark:border-slate-800 dark:bg-[#0B1620]/80">
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthKey())}
              className="w-44 border-0 bg-transparent shadow-none focus:ring-0"
              aria-label="Select report month"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={monthTransactions.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              Print / PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Monthly KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="relative overflow-hidden hover:-translate-y-0.5">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#087F5B] to-[#34D399]" />
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Income
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F5EF] text-[#087F5B] dark:bg-[#0D2C23] dark:text-[#34D399]">
                <ArrowDownLeft className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="report-monthly-income"
              className="mt-3 font-display text-2xl font-extrabold text-[#087F5B] dark:text-[#34D399] sm:text-3xl"
            >
              {formatINR(monthSummary.monthlyIncomePaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {incomeCategories.length} income {incomeCategories.length === 1 ? 'category' : 'categories'}
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden hover:-translate-y-0.5">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#E04F5F] to-rose-400" />
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Expenses
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-[#E04F5F] dark:bg-rose-950/60 dark:text-rose-400">
                <ArrowUpRight className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="report-monthly-expenses"
              className="mt-3 font-display text-2xl font-extrabold text-[#E04F5F] dark:text-rose-400 sm:text-3xl"
            >
              {formatINR(monthSummary.monthlyExpensePaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {expenseCategories.length} expense {expenseCategories.length === 1 ? 'category' : 'categories'}
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-emerald-200/90 bg-gradient-to-br from-[#087F5B] via-[#099268] to-[#0F766E] text-white shadow-[0_16px_38px_-14px_rgba(8,127,91,0.5)] hover:-translate-y-0.5 dark:border-emerald-700/50">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Net Balance
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white">
                <Wallet className="h-5 w-5" />
              </span>
            </div>
            <p
              data-testid="report-net-balance"
              className="mt-3 font-display text-2xl font-extrabold text-white sm:text-3xl"
            >
              {formatINR(monthSummary.monthlySavingsPaise)}
            </p>
            <p className="mt-1.5 text-xs font-medium text-emerald-100/90">
              {monthSummary.monthlyIncomePaise > 0
                ? `${monthSummary.savingsRatePercent}% savings rate this month`
                : 'Add income to compute savings rate'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Readable Financial Summary */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Readable Report Summary</CardTitle>
            <CardDescription>
              Plain-language summary computed from {formatMonthLabel(selectedMonth)} database entries
            </CardDescription>
          </div>
          {monthSummary.monthlyIncomePaise > 0 && (
            <Badge variant="lavender">{monthSummary.savingsRatePercent}% Retained</Badge>
          )}
        </CardHeader>
        <CardContent>
          {monthTransactions.length === 0 ? (
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No transactions were found for {formatMonthLabel(selectedMonth)}. Select another month or add a transaction.
              </p>
              <Button size="sm" onClick={onOpenAdd}>
                Add Transaction
              </Button>
            </div>
          ) : (
            <p className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#0B1620] dark:text-slate-200">
              In <strong>{formatMonthLabel(selectedMonth)}</strong>, your total income was{' '}
              <strong className="text-[#087F5B] dark:text-[#34D399]">
                {formatINR(monthSummary.monthlyIncomePaise)}
              </strong>{' '}
              and total expenses were{' '}
              <strong className="text-[#E04F5F] dark:text-rose-400">
                {formatINR(monthSummary.monthlyExpensePaise)}
              </strong>
              , resulting in a monthly net balance of{' '}
              <strong>{formatINR(monthSummary.monthlySavingsPaise)}</strong>
              {monthSummary.monthlyIncomePaise > 0
                ? ` (${monthSummary.savingsRatePercent}% of income retained)`
                : ''}
              .
              {topExpenseCat
                ? ` Your largest expense category was ${topExpenseCat.category} at ${formatINR(topExpenseCat.amountPaise)} (${topExpenseCat.percentage}% of monthly expenses).`
                : ' No expenses were logged in this month.'}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Income vs Expense Comparison + Category Spending */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Income vs Expense Comparison</CardTitle>
            <CardDescription>{formatMonthLabel(selectedMonth)} cashflow balance</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="repIncomeBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" />
                      <stop offset="100%" stopColor="#087F5B" />
                    </linearGradient>
                    <linearGradient id="repExpenseBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FB7185" />
                      <stop offset="100%" stopColor="#E04F5F" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={formatRupeeAxis}
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: number) => formatINR(Math.round(Number(value) * 100))}
                  />
                  <Bar dataKey="Income" fill="url(#repIncomeBar)" radius={[10, 10, 0, 0]} maxBarSize={72} />
                  <Bar dataKey="Expenses" fill="url(#repExpenseBar)" radius={[10, 10, 0, 0]} maxBarSize={72} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Category-wise Spending</CardTitle>
            <CardDescription>Breakdown of expenses in {formatMonthLabel(selectedMonth)}</CardDescription>
          </CardHeader>
          <CardContent>
            {expenseCategories.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1620]/50 dark:text-slate-400">
                <BarChart3 className="mb-2 h-8 w-8 opacity-40" />
                <p>No expense categories recorded for {formatMonthLabel(selectedMonth)}.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
                <div className="relative h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={expenseCategories}
                        dataKey="amountRupees"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={84}
                        paddingAngle={4}
                      >
                        {expenseCategories.map((entry, idx) => (
                          <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatINR(Math.round(Number(value) * 100))}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Expenses
                    </span>
                    <span className="font-display text-sm font-extrabold">
                      {formatINR(monthSummary.monthlyExpensePaise)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {expenseCategories.map((item, idx) => (
                    <div key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span className="truncate font-semibold">{item.category}</span>
                        </div>
                        <span className="shrink-0 font-bold">
                          {formatINR(item.amountPaise)} ({item.percentage}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(item.percentage, 3)}%`,
                            backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6-Month Trends */}
      <Card>
        <CardHeader>
          <CardTitle>6-Month Financial Trends</CardTitle>
          <CardDescription>
            Income, expenses, and net balance trajectory leading up to {formatMonthLabel(selectedMonth)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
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
                    name === 'incomeRupees'
                      ? 'Income'
                      : name === 'expenseRupees'
                        ? 'Expenses'
                        : 'Net Balance',
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="incomeRupees"
                  stroke="#087F5B"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="expenseRupees"
                  stroke="#E04F5F"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="netRupees"
                  stroke="#7C3AED"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
