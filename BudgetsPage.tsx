import { useMemo, useState, type FormEvent } from 'react';
import {
  Target,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { computeCategoryBreakdown } from '@/lib/analytics';
import { formatINR, rupeesToPaise } from '@/lib/currency';
import { cn, formatMonthLabel, getCurrentMonthKey } from '@/lib/utils';
import type { Budget, BudgetInput, Category, Transaction } from '@/types/finance';

interface BudgetsPageProps {
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  error: string | null;
  onCreateBudget: (input: BudgetInput) => Promise<void>;
  onDeleteBudget: (id: string) => Promise<void>;
}

export function BudgetsPage({
  transactions,
  categories,
  budgets,
  error,
  onCreateBudget,
  onDeleteBudget,
}: BudgetsPageProps) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense').map((c) => c.name),
    [categories],
  );

  const [category, setCategory] = useState('Food & Dining');
  const [limitAmount, setLimitAmount] = useState('');
  const [threshold, setThreshold] = useState('80');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month_key === selectedMonth),
    [budgets, selectedMonth],
  );

  const spentMap = useMemo(() => {
    const breakdown = computeCategoryBreakdown(transactions, 'expense', selectedMonth);
    return new Map(breakdown.map((b) => [b.category.toLowerCase(), b.amountPaise]));
  }, [transactions, selectedMonth]);

  const totals = useMemo(() => {
    let limitPaise = 0;
    let spentPaise = 0;
    let alertCount = 0;
    for (const b of monthBudgets) {
      limitPaise += b.limit_paise;
      const s = spentMap.get(b.category.toLowerCase()) ?? 0;
      spentPaise += s;
      const pct = b.limit_paise > 0 ? Math.round((s / b.limit_paise) * 100) : 0;
      if (pct >= b.alert_threshold_percent) alertCount += 1;
    }
    return { limitPaise, spentPaise, alertCount };
  }, [monthBudgets, spentMap]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let limitPaise: number;
    try {
      limitPaise = rupeesToPaise(limitAmount);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Enter a valid INR budget limit');
      return;
    }
    const thresholdNum = Math.min(100, Math.max(10, Number(threshold) || 80));
    setSubmitting(true);
    try {
      await onCreateBudget({
        category,
        month_key: selectedMonth,
        limit_paise: limitPaise,
        alert_threshold_percent: thresholdNum,
      });
      setLimitAmount('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save budget');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-fade-up space-y-6">
      {/* Header Banner */}
      <Card className="border-emerald-200/70 bg-gradient-to-r from-[#E8F5EF]/80 via-white to-violet-50/80 dark:border-emerald-800/40 dark:from-[#0D2C23]/60 dark:via-[#0F1E2B] dark:to-violet-950/30">
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#087F5B] dark:bg-[#0B1620] dark:text-[#34D399]">
              <Target className="h-3.5 w-3.5" />
              Smart Budget Planner
            </div>
            <h2 className="font-display text-xl font-extrabold">
              {formatMonthLabel(selectedMonth)} Category Budgets
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
              Set monthly spending caps per category and receive real-time overspending alerts.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/85 p-2 dark:border-slate-800 dark:bg-[#0B1620]/80">
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthKey())}
              className="w-44 border-0 bg-transparent shadow-none"
              aria-label="Select budget month"
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Budgeted</span>
            <p className="mt-2 font-display text-2xl font-extrabold text-[#087F5B] dark:text-[#34D399]">
              {formatINR(totals.limitPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Tracked Spending</span>
            <p className="mt-2 font-display text-2xl font-extrabold text-[#E04F5F] dark:text-rose-400">
              {formatINR(totals.spentPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Alerts</span>
            <div className="mt-2 flex items-center gap-2">
              <p className="font-display text-2xl font-extrabold">{totals.alertCount}</p>
              <Badge variant={totals.alertCount > 0 ? 'expense' : 'default'}>
                {totals.alertCount > 0 ? 'Attention needed' : 'All healthy'}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add Budget Form + Active Budgets List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Add Monthly Budget</CardTitle>
            <CardDescription>Cap spending for {formatMonthLabel(selectedMonth)}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="budget-cat">Expense Category</Label>
                <Select
                  id="budget-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {(expenseCategories.length > 0
                    ? expenseCategories
                    : ['Food & Dining', 'Transport', 'Groceries', 'Shopping', 'Utilities', 'Entertainment']
                  ).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="budget-limit">Monthly Limit (INR)</Label>
                <Input
                  id="budget-limit"
                  type="number"
                  min="1"
                  step="0.01"
                  placeholder="e.g. 2500"
                  value={limitAmount}
                  onChange={(e) => setLimitAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="budget-threshold">Overspending Alert Threshold (%)</Label>
                <Input
                  id="budget-threshold"
                  type="number"
                  min="10"
                  max="100"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Set Category Budget
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Budget Progress &amp; Overspending Alerts</CardTitle>
            <CardDescription>Live usage computed from your {formatMonthLabel(selectedMonth)} transactions</CardDescription>
          </CardHeader>
          <CardContent>
            {monthBudgets.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
                <Target className="h-8 w-8 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold">No budgets configured for {formatMonthLabel(selectedMonth)}</p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Add a monthly limit on the left (e.g., Food &amp; Dining ₹2,000) to track utilization and get overspending alerts.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {monthBudgets.map((b) => {
                  const spent = spentMap.get(b.category.toLowerCase()) ?? 0;
                  const pct = b.limit_paise > 0 ? Math.round((spent / b.limit_paise) * 100) : 0;
                  const isOver = pct >= 100;
                  const isWarn = !isOver && pct >= b.alert_threshold_percent;
                  const remaining = b.limit_paise - spent;

                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B1620]/70"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold">{b.category}</span>
                          {isOver ? (
                            <Badge variant="expense">
                              <AlertTriangle className="h-3 w-3" />
                              Overspent ({pct}%)
                            </Badge>
                          ) : isWarn ? (
                            <Badge variant="gold">
                              <AlertTriangle className="h-3 w-3" />
                              Near Limit ({pct}%)
                            </Badge>
                          ) : (
                            <Badge variant="default">
                              <CheckCircle2 className="h-3 w-3" />
                              On Track ({pct}%)
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold sm:text-sm">
                            {formatINR(spent)} / {formatINR(b.limit_paise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteBudget(b.id)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-[#E04F5F] cursor-pointer"
                            aria-label={`Delete budget for ${b.category}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-300',
                            isOver
                              ? 'bg-[#E04F5F]'
                              : isWarn
                                ? 'bg-[#D9A441]'
                                : 'bg-gradient-to-r from-[#087F5B] to-[#34D399]',
                          )}
                          style={{ width: `${Math.min(100, Math.max(pct, 2))}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {remaining >= 0
                          ? `${formatINR(remaining)} remaining before hitting your ${formatINR(b.limit_paise)} cap (alert at ${b.alert_threshold_percent}%).`
                          : `Exceeded budget by ${formatINR(Math.abs(remaining))}.`}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
