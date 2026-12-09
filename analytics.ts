import type {
  Budget,
  RecurringTransaction,
  SavingsGoal,
  Subscription,
  Transaction,
  TransactionType,
} from '@/types/finance';
import { formatMonthLabel, getCurrentMonthKey } from './utils';

export interface FinancialSummary {
  totalIncomePaise: number;
  totalExpensePaise: number;
  balancePaise: number;
  monthlyIncomePaise: number;
  monthlyExpensePaise: number;
  monthlySavingsPaise: number;
  savingsRatePercent: number;
}

export interface MonthlyPoint {
  monthKey: string;
  label: string;
  incomePaise: number;
  expensePaise: number;
  netPaise: number;
  incomeRupees: number;
  expenseRupees: number;
  netRupees: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amountPaise: number;
  amountRupees: number;
  percentage: number;
  count: number;
}

export interface OverspendingAlert {
  id: string;
  severity: 'warning' | 'critical';
  category: string;
  spentPaise: number;
  limitPaise: number;
  usedPercent: number;
  message: string;
}

export interface SpendingForecast {
  monthKey: string;
  actualExpensePaise: number;
  projectedExpensePaise: number;
  monthlySubscriptionPaise: number;
  recurringExpensePaise: number;
  recurringIncomePaise: number;
  daysElapsed: number;
  daysInMonth: number;
}

export interface FinancialHealthReport {
  score: number; // 0-100
  grade: 'Excellent' | 'Strong' | 'Fair' | 'Needs Attention';
  factors: Array<{ label: string; score: number; maxScore: number; detail: string }>;
  overspendingAlerts: OverspendingAlert[];
  forecast: SpendingForecast;
}

export function computeFinancialSummary(
  transactions: Transaction[],
  monthKey = getCurrentMonthKey(),
): FinancialSummary {
  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  let monthlyIncomePaise = 0;
  let monthlyExpensePaise = 0;

  for (const tx of transactions) {
    const isCurrentMonth = tx.occurred_on.startsWith(monthKey);
    if (tx.type === 'income') {
      totalIncomePaise += tx.amount_paise;
      if (isCurrentMonth) monthlyIncomePaise += tx.amount_paise;
    } else {
      totalExpensePaise += tx.amount_paise;
      if (isCurrentMonth) monthlyExpensePaise += tx.amount_paise;
    }
  }

  const balancePaise = totalIncomePaise - totalExpensePaise;
  const monthlySavingsPaise = monthlyIncomePaise - monthlyExpensePaise;
  const savingsRatePercent =
    monthlyIncomePaise > 0 ? Math.round((monthlySavingsPaise / monthlyIncomePaise) * 100) : 0;

  return {
    totalIncomePaise,
    totalExpensePaise,
    balancePaise,
    monthlyIncomePaise,
    monthlyExpensePaise,
    monthlySavingsPaise,
    savingsRatePercent,
  };
}

export function computeMonthlySeries(
  transactions: Transaction[],
  monthsCount = 6,
  anchorMonthKey = getCurrentMonthKey(),
): MonthlyPoint[] {
  const [anchorYear, anchorMonth] = anchorMonthKey.split('-').map(Number);
  const monthKeys: string[] = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(anchorYear, anchorMonth - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthKeys.push(key);
  }

  const buckets = new Map<string, { incomePaise: number; expensePaise: number }>();
  for (const key of monthKeys) {
    buckets.set(key, { incomePaise: 0, expensePaise: 0 });
  }

  for (const tx of transactions) {
    const key = tx.occurred_on.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (tx.type === 'income') bucket.incomePaise += tx.amount_paise;
    else bucket.expensePaise += tx.amount_paise;
  }

  return monthKeys.map((key) => {
    const bucket = buckets.get(key) ?? { incomePaise: 0, expensePaise: 0 };
    const netPaise = bucket.incomePaise - bucket.expensePaise;
    return {
      monthKey: key,
      label: formatMonthLabel(key),
      incomePaise: bucket.incomePaise,
      expensePaise: bucket.expensePaise,
      netPaise,
      incomeRupees: Number((bucket.incomePaise / 100).toFixed(2)),
      expenseRupees: Number((bucket.expensePaise / 100).toFixed(2)),
      netRupees: Number((netPaise / 100).toFixed(2)),
    };
  });
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  type: TransactionType = 'expense',
  monthKey?: string,
): CategoryBreakdownItem[] {
  const filtered = transactions.filter(
    (tx) => tx.type === type && (!monthKey || tx.occurred_on.startsWith(monthKey)),
  );

  const grouped = new Map<string, { amountPaise: number; count: number }>();
  let totalPaise = 0;

  for (const tx of filtered) {
    totalPaise += tx.amount_paise;
    const prev = grouped.get(tx.category) ?? { amountPaise: 0, count: 0 };
    grouped.set(tx.category, {
      amountPaise: prev.amountPaise + tx.amount_paise,
      count: prev.count + 1,
    });
  }

  return [...grouped.entries()]
    .map(([category, info]) => ({
      category,
      amountPaise: info.amountPaise,
      amountRupees: Number((info.amountPaise / 100).toFixed(2)),
      percentage: totalPaise > 0 ? Math.round((info.amountPaise / totalPaise) * 100) : 0,
      count: info.count,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);
}

export function normalizeSubscriptionMonthlyPaise(sub: Subscription): number {
  if (sub.status !== 'active') return 0;
  if (sub.billing_cycle === 'monthly') return sub.amount_paise;
  if (sub.billing_cycle === 'quarterly') return Math.round(sub.amount_paise / 3);
  return Math.round(sub.amount_paise / 12);
}

export function normalizeRecurringMonthlyPaise(item: RecurringTransaction): number {
  if (!item.is_active) return 0;
  if (item.frequency === 'monthly') return item.amount_paise;
  if (item.frequency === 'weekly') return Math.round((item.amount_paise * 52) / 12);
  return Math.round(item.amount_paise / 12);
}

export function computeSpendingForecast(
  transactions: Transaction[],
  subscriptions: Subscription[] = [],
  recurring: RecurringTransaction[] = [],
  monthKey = getCurrentMonthKey(),
  referenceDate = new Date(),
): SpendingForecast {
  const [yr, mo] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const currentKey = getCurrentMonthKey(referenceDate);
  const daysElapsed =
    monthKey === currentKey
      ? Math.max(1, referenceDate.getDate())
      : monthKey < currentKey
        ? daysInMonth
        : 1;

  const summary = computeFinancialSummary(transactions, monthKey);
  const monthlySubscriptionPaise = subscriptions.reduce(
    (acc, s) => acc + normalizeSubscriptionMonthlyPaise(s),
    0,
  );
  const recurringExpensePaise = recurring
    .filter((r) => r.type === 'expense')
    .reduce((acc, r) => acc + normalizeRecurringMonthlyPaise(r), 0);
  const recurringIncomePaise = recurring
    .filter((r) => r.type === 'income')
    .reduce((acc, r) => acc + normalizeRecurringMonthlyPaise(r), 0);

  const runRateProjected =
    monthKey === currentKey && summary.monthlyExpensePaise > 0
      ? Math.round((summary.monthlyExpensePaise / daysElapsed) * daysInMonth)
      : summary.monthlyExpensePaise;

  const committedFloor = monthlySubscriptionPaise + recurringExpensePaise;
  const projectedExpensePaise = Math.max(runRateProjected, committedFloor);

  return {
    monthKey,
    actualExpensePaise: summary.monthlyExpensePaise,
    projectedExpensePaise,
    monthlySubscriptionPaise,
    recurringExpensePaise,
    recurringIncomePaise,
    daysElapsed,
    daysInMonth,
  };
}

export function computeFinancialHealth(
  transactions: Transaction[],
  budgets: Budget[] = [],
  goals: SavingsGoal[] = [],
  subscriptions: Subscription[] = [],
  recurring: RecurringTransaction[] = [],
  monthKey = getCurrentMonthKey(),
): FinancialHealthReport {
  const summary = computeFinancialSummary(transactions, monthKey);
  const breakdown = computeCategoryBreakdown(transactions, 'expense', monthKey);
  const spentByCategory = new Map(breakdown.map((b) => [b.category.toLowerCase(), b.amountPaise]));
  const monthBudgets = budgets.filter((b) => b.month_key === monthKey);

  // Overspending alerts from user budgets
  const overspendingAlerts: OverspendingAlert[] = [];
  let underLimitCount = 0;

  for (const b of monthBudgets) {
    const spentPaise = spentByCategory.get(b.category.toLowerCase()) ?? 0;
    const usedPercent = b.limit_paise > 0 ? Math.round((spentPaise / b.limit_paise) * 100) : 0;
    if (usedPercent < 100) underLimitCount += 1;

    if (usedPercent >= 100) {
      overspendingAlerts.push({
        id: b.id,
        severity: 'critical',
        category: b.category,
        spentPaise,
        limitPaise: b.limit_paise,
        usedPercent,
        message: `${b.category} exceeded its budget (${usedPercent}% used).`,
      });
    } else if (usedPercent >= b.alert_threshold_percent) {
      overspendingAlerts.push({
        id: b.id,
        severity: 'warning',
        category: b.category,
        spentPaise,
        limitPaise: b.limit_paise,
        usedPercent,
        message: `${b.category} has reached ${usedPercent}% of its monthly budget.`,
      });
    }
  }

  // Factor 1: Savings Rate (max 35)
  let savingsScore = 0;
  if (summary.monthlyIncomePaise > 0) {
    const clampedRate = Math.max(0, Math.min(summary.savingsRatePercent, 50));
    savingsScore = Math.round((clampedRate / 35) * 35);
    savingsScore = Math.min(35, savingsScore);
  } else if (transactions.length > 0 && summary.balancePaise > 0) {
    savingsScore = 18;
  }

  // Factor 2: Budget Discipline (max 25)
  let budgetScore = 15; // neutral baseline if no budgets set yet
  if (monthBudgets.length > 0) {
    budgetScore = Math.round((underLimitCount / monthBudgets.length) * 25);
  }

  // Factor 3: Cashflow & Balance Cushion (max 20)
  let cushionScore = 0;
  if (summary.balancePaise > 0) {
    cushionScore = summary.monthlyExpensePaise > 0
      ? Math.min(20, Math.round((summary.balancePaise / Math.max(summary.monthlyExpensePaise, 1)) * 10) + 10)
      : 20;
  }

  // Factor 4: Savings Goals Momentum (max 20)
  let goalScore = 10; // baseline if no goals created yet
  const activeGoals = goals.filter((g) => g.status !== 'paused');
  if (activeGoals.length > 0) {
    const avgRatio =
      activeGoals.reduce((acc, g) => acc + Math.min(1, g.saved_paise / Math.max(1, g.target_paise)), 0) /
      activeGoals.length;
    goalScore = Math.max(8, Math.round(avgRatio * 20));
  }

  const score =
    transactions.length === 0 && monthBudgets.length === 0 && goals.length === 0
      ? 0
      : Math.max(0, Math.min(100, savingsScore + budgetScore + cushionScore + goalScore));

  const grade: FinancialHealthReport['grade'] =
    score >= 80 ? 'Excellent' : score >= 60 ? 'Strong' : score >= 40 ? 'Fair' : 'Needs Attention';

  const forecast = computeSpendingForecast(transactions, subscriptions, recurring, monthKey);

  return {
    score,
    grade,
    factors: [
      {
        label: 'Savings Rate',
        score: savingsScore,
        maxScore: 35,
        detail:
          summary.monthlyIncomePaise > 0
            ? `${summary.savingsRatePercent}% retained this month`
            : 'Add monthly income to measure',
      },
      {
        label: 'Budget Adherence',
        score: budgetScore,
        maxScore: 25,
        detail:
          monthBudgets.length > 0
            ? `${underLimitCount}/${monthBudgets.length} budgets within limit`
            : 'Set category budgets to track',
      },
      {
        label: 'Balance Cushion',
        score: cushionScore,
        maxScore: 20,
        detail: summary.balancePaise >= 0 ? 'Positive net reserve' : 'Negative net balance',
      },
      {
        label: 'Goal Progress',
        score: goalScore,
        maxScore: 20,
        detail:
          activeGoals.length > 0
            ? `${activeGoals.length} active savings goal${activeGoals.length === 1 ? '' : 's'}`
            : 'Create a goal to build momentum',
      },
    ],
    overspendingAlerts,
    forecast,
  };
}
