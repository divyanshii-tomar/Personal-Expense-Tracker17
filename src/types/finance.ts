export type TransactionType = 'income' | 'expense';

export type BackendMode = 'supabase' | 'local-sqlite';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount_paise: number;
  category: string;
  occurred_on: string; // YYYY-MM-DD
  note: string;
  created_at: string;
  updated_at: string;
}

export interface TransactionInput {
  type: TransactionType;
  amount_paise: number;
  category: string;
  occurred_on: string;
  note: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category: string;
  month_key: string;
  limit_paise: number;
  alert_threshold_percent: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetInput {
  category: string;
  month_key: string;
  limit_paise: number;
  alert_threshold_percent?: number;
}

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface SavingsGoal {
  id: string;
  user_id: string;
  title: string;
  target_paise: number;
  saved_paise: number;
  target_date: string | null;
  category: string;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
}

export interface SavingsGoalInput {
  title: string;
  target_paise: number;
  saved_paise: number;
  target_date: string | null;
  category: string;
  status?: GoalStatus;
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface RecurringTransaction {
  id: string;
  user_id: string;
  title: string;
  type: TransactionType;
  amount_paise: number;
  category: string;
  frequency: RecurringFrequency;
  next_run_on: string;
  is_active: boolean;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface RecurringTransactionInput {
  title: string;
  type: TransactionType;
  amount_paise: number;
  category: string;
  frequency: RecurringFrequency;
  next_run_on: string;
  is_active?: boolean;
  note: string;
}

export type SubscriptionCycle = 'monthly' | 'quarterly' | 'yearly';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export interface Subscription {
  id: string;
  user_id: string;
  name: string;
  amount_paise: number;
  billing_cycle: SubscriptionCycle;
  category: string;
  next_billing_on: string;
  status: SubscriptionStatus;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionInput {
  name: string;
  amount_paise: number;
  billing_cycle: SubscriptionCycle;
  category: string;
  next_billing_on: string;
  status?: SubscriptionStatus;
  note: string;
}

export interface SavingsChallenge {
  id: string;
  user_id: string;
  title: string;
  target_weekly_paise: number;
  total_weeks: number;
  completed_weeks: number;
  saved_paise: number;
  status: 'active' | 'completed';
  created_at: string;
  updated_at: string;
}

export interface SavingsChallengeInput {
  title: string;
  target_weekly_paise: number;
  total_weeks: number;
  completed_weeks?: number;
  saved_paise?: number;
  status?: 'active' | 'completed';
}

export interface InsightsReport {
  mode: 'ai' | 'rule-based';
  providerLabel: string;
  month: string;
  summary: string;
  highestCategory: {
    category: string;
    amountPaise: number;
    sharePercent: number;
  } | null;
  unusualIncreases: string[];
  suggestions: string[];
  metrics: {
    incomePaise: number;
    expensePaise: number;
    netPaise: number;
    transactionCount: number;
  };
}

export interface AssistantReply {
  mode: 'ai' | 'rule-based';
  providerLabel: string;
  answer: string;
  highlights: string[];
}
