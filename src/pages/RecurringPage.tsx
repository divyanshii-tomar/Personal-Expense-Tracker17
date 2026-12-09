import { useMemo, useState, type FormEvent } from 'react';
import {
  Repeat,
  CreditCard,
  Plus,
  Trash2,
  Play,
  Pause,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  normalizeRecurringMonthlyPaise,
  normalizeSubscriptionMonthlyPaise,
} from '@/lib/analytics';
import { formatINR, rupeesToPaise } from '@/lib/currency';
import { formatDisplayDate, getTodayDateString } from '@/lib/utils';
import type {
  Category,
  RecurringFrequency,
  RecurringTransaction,
  RecurringTransactionInput,
  Subscription,
  SubscriptionCycle,
  SubscriptionInput,
  TransactionInput,
  TransactionType,
} from '@/types/finance';

interface RecurringPageProps {
  categories: Category[];
  recurring: RecurringTransaction[];
  subscriptions: Subscription[];
  onCreateRecurring: (input: RecurringTransactionInput) => Promise<void>;
  onUpdateRecurring: (id: string, patch: Partial<RecurringTransactionInput>) => Promise<void>;
  onDeleteRecurring: (id: string) => Promise<void>;
  onLogRecurringNow: (item: RecurringTransaction) => Promise<void>;
  onCreateSubscription: (input: SubscriptionInput) => Promise<void>;
  onUpdateSubscription: (id: string, patch: Partial<SubscriptionInput>) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onSaveTransaction?: (input: TransactionInput) => Promise<void>;
}

export function RecurringPage({
  categories,
  recurring,
  subscriptions,
  onCreateRecurring,
  onUpdateRecurring,
  onDeleteRecurring,
  onLogRecurringNow,
  onCreateSubscription,
  onUpdateSubscription,
  onDeleteSubscription,
}: RecurringPageProps) {
  // Recurring form
  const [recTitle, setRecTitle] = useState('');
  const [recType, setRecType] = useState<TransactionType>('expense');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState('Hostel & Rent');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recDate, setRecDate] = useState(getTodayDateString());
  const [recError, setRecError] = useState<string | null>(null);
  const [recBusy, setRecBusy] = useState(false);

  // Subscription form
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState<SubscriptionCycle>('monthly');
  const [subCategory, setSubCategory] = useState('Entertainment');
  const [subDate, setSubDate] = useState(getTodayDateString());
  const [subError, setSubError] = useState<string | null>(null);
  const [subBusy, setSubBusy] = useState(false);

  const summary = useMemo(() => {
    const recIncomeMonthly = recurring
      .filter((r) => r.type === 'income')
      .reduce((a, r) => a + normalizeRecurringMonthlyPaise(r), 0);
    const recExpenseMonthly = recurring
      .filter((r) => r.type === 'expense')
      .reduce((a, r) => a + normalizeRecurringMonthlyPaise(r), 0);
    const subsMonthly = subscriptions.reduce(
      (a, s) => a + normalizeSubscriptionMonthlyPaise(s),
      0,
    );
    return { recIncomeMonthly, recExpenseMonthly, subsMonthly };
  }, [recurring, subscriptions]);

  const handleAddRecurring = async (e: FormEvent) => {
    e.preventDefault();
    setRecError(null);
    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(recAmount);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Enter valid INR amount');
      return;
    }
    setRecBusy(true);
    try {
      await onCreateRecurring({
        title: recTitle.trim(),
        type: recType,
        amount_paise: amountPaise,
        category: recCategory,
        frequency: recFreq,
        next_run_on: recDate,
        note: '',
      });
      setRecTitle('');
      setRecAmount('');
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Failed to create recurring item');
    } finally {
      setRecBusy(false);
    }
  };

  const handleAddSub = async (e: FormEvent) => {
    e.preventDefault();
    setSubError(null);
    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(subAmount);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Enter valid INR amount');
      return;
    }
    setSubBusy(true);
    try {
      await onCreateSubscription({
        name: subName.trim(),
        amount_paise: amountPaise,
        billing_cycle: subCycle,
        category: subCategory,
        next_billing_on: subDate,
        note: '',
      });
      setSubName('');
      setSubAmount('');
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Failed to create subscription');
    } finally {
      setSubBusy(false);
    }
  };

  const matchingCats = useMemo(() => {
    const list = categories.filter((c) => c.type === recType).map((c) => c.name);
    return list.length > 0
      ? list
      : recType === 'income'
        ? ['Salary', 'Allowance', 'Freelance']
        : ['Hostel & Rent', 'Utilities', 'Food & Dining', 'Transport'];
  }, [categories, recType]);

  return (
    <div className="animate-fade-up space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recurring Income / Mo
            </span>
            <p className="mt-2 font-display text-2xl font-extrabold text-[#087F5B] dark:text-[#34D399]">
              {formatINR(summary.recIncomeMonthly)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recurring Expenses / Mo
            </span>
            <p className="mt-2 font-display text-2xl font-extrabold text-[#E04F5F] dark:text-rose-400">
              {formatINR(summary.recExpenseMonthly)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Subscriptions / Mo (Normalized)
            </span>
            <p className="mt-2 font-display text-2xl font-extrabold text-violet-700 dark:text-violet-300">
              {formatINR(summary.subsMonthly)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recurring Income & Expense Tracker */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Repeat className="h-5 w-5 text-[#087F5B] dark:text-[#34D399]" />
              <CardTitle>Add Recurring Cashflow</CardTitle>
            </div>
            <CardDescription>Track rent, salary, allowance, or bills</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddRecurring} className="space-y-3.5">
              {recError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {recError}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="rec-title">Title</Label>
                <Input
                  id="rec-title"
                  placeholder="e.g. Monthly Allowance or Hostel Rent"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-type">Type</Label>
                  <Select
                    id="rec-type"
                    value={recType}
                    onChange={(e) => {
                      const t = e.target.value as TransactionType;
                      setRecType(t);
                      setRecCategory(t === 'income' ? 'Allowance' : 'Hostel & Rent');
                    }}
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-amt">Amount (INR)</Label>
                  <Input
                    id="rec-amt"
                    type="number"
                    min="1"
                    placeholder="1000"
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-cat">Category</Label>
                  <Select
                    id="rec-cat"
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value)}
                  >
                    {matchingCats.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-freq">Frequency</Label>
                  <Select
                    id="rec-freq"
                    value={recFreq}
                    onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-date">Next Scheduled Date</Label>
                <Input
                  id="rec-date"
                  type="date"
                  value={recDate}
                  onChange={(e) => setRecDate(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={recBusy}>
                {recBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Save Recurring Schedule
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Scheduled Recurring Items</CardTitle>
            <CardDescription>Click &quot;Log Now&quot; to post an occurrence into your transaction ledger</CardDescription>
          </CardHeader>
          <CardContent>
            {recurring.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
                <Repeat className="h-8 w-8 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold">No recurring cashflows configured</p>
                <p className="mt-1 text-xs text-slate-500">Schedule your recurring income or expenses to track fixed monthly commitments.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recurring.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B1620]/70"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold">{r.title}</span>
                        <Badge variant={r.type === 'income' ? 'default' : 'expense'}>{r.type}</Badge>
                        <Badge variant="lavender">{r.frequency}</Badge>
                        {!r.is_active && <Badge variant="neutral">Paused</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">
                        {r.category} • Next due: {formatDisplayDate(r.next_run_on)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          r.type === 'income'
                            ? 'text-sm font-extrabold text-[#087F5B] dark:text-[#34D399]'
                            : 'text-sm font-extrabold text-[#E04F5F] dark:text-rose-400'
                        }
                      >
                        {formatINR(r.amount_paise)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => onLogRecurringNow(r)}
                      >
                        Log Now
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => onUpdateRecurring(r.id, { is_active: !r.is_active })}
                        aria-label={r.is_active ? `Pause ${r.title}` : `Resume ${r.title}`}
                      >
                        {r.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => onDeleteRecurring(r.id)}
                        aria-label={`Delete ${r.title}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#E04F5F]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Subscription Manager */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-violet-600 dark:text-violet-300" />
              <CardTitle>Add Subscription</CardTitle>
            </div>
            <CardDescription>Track OTT, cloud, music, or gym memberships</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddSub} className="space-y-3.5">
              {subError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {subError}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="sub-name">Service Name</Label>
                <Input
                  id="sub-name"
                  placeholder="e.g. Spotify Student, iCloud+"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sub-amt">Amount (INR)</Label>
                  <Input
                    id="sub-amt"
                    type="number"
                    min="1"
                    placeholder="199"
                    value={subAmount}
                    onChange={(e) => setSubAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sub-cycle">Billing Cycle</Label>
                  <Select
                    id="sub-cycle"
                    value={subCycle}
                    onChange={(e) => setSubCycle(e.target.value as SubscriptionCycle)}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sub-cat">Category</Label>
                  <Input
                    id="sub-cat"
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sub-date">Next Renewal</Label>
                  <Input
                    id="sub-date"
                    type="date"
                    value={subDate}
                    onChange={(e) => setSubDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" variant="lavender" className="w-full" disabled={subBusy}>
                {subBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add Subscription
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Subscription Manager</CardTitle>
            <CardDescription>Spot unused renewals and track normalized monthly subscription spend</CardDescription>
          </CardHeader>
          <CardContent>
            {subscriptions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                <CreditCard className="h-8 w-8 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold">No subscriptions tracked yet</p>
                <p className="mt-1 text-xs text-slate-500">Add your recurring plans to monitor upcoming renewals.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {subscriptions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-[#0B1620]/70"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm font-bold">{s.name}</h3>
                          <Badge
                            variant={
                              s.status === 'active'
                                ? 'default'
                                : s.status === 'paused'
                                  ? 'gold'
                                  : 'neutral'
                            }
                          >
                            {s.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {s.billing_cycle} • Renews {formatDisplayDate(s.next_billing_on)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSubscription(s.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-[#E04F5F] cursor-pointer"
                        aria-label={`Delete subscription ${s.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-display text-base font-extrabold">
                        {formatINR(s.amount_paise)}
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            onUpdateSubscription(s.id, {
                              status: s.status === 'active' ? 'paused' : 'active',
                            })
                          }
                        >
                          {s.status === 'active' ? 'Pause' : 'Resume'}
                        </Button>
                        {s.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onUpdateSubscription(s.id, { status: 'cancelled' })}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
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
