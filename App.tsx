import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2, Wallet } from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { TransactionModal } from '@/components/TransactionModal';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatINR } from '@/lib/currency';
import { getTodayDateString } from '@/lib/utils';
import { AuthPage } from '@/pages/AuthPage';
import { BudgetsPage } from '@/pages/BudgetsPage';
import { GoalsPage } from '@/pages/GoalsPage';
import { InsightsPage } from '@/pages/InsightsPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { RecurringPage } from '@/pages/RecurringPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { TransactionsPage } from '@/pages/TransactionsPage';
import {
  createBudget,
  createCategory,
  createRecurringTransaction,
  createSavingsChallenge,
  createSavingsGoal,
  createSubscription,
  createTransaction,
  deleteBudget,
  deleteCategory,
  deleteRecurringTransaction,
  deleteSavingsChallenge,
  deleteSavingsGoal,
  deleteSubscription,
  deleteTransaction,
  listBudgets,
  listCategories,
  listRecurringTransactions,
  listSavingsChallenges,
  listSavingsGoals,
  listSubscriptions,
  listTransactions,
  updateRecurringTransaction,
  updateSavingsChallenge,
  updateSavingsGoal,
  updateSubscription,
  updateTransaction,
} from '@/services/api';
import type {
  Budget,
  BudgetInput,
  Category,
  RecurringFrequency,
  RecurringTransaction,
  RecurringTransactionInput,
  SavingsChallenge,
  SavingsChallengeInput,
  SavingsGoal,
  SavingsGoalInput,
  Subscription,
  SubscriptionInput,
  Transaction,
  TransactionInput,
  TransactionType,
} from '@/types/finance';

function advanceScheduleDate(dateStr: string, frequency: RecurringFrequency): string {
  const base = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) return getTodayDateString();
  if (frequency === 'weekly') base.setDate(base.getDate() + 7);
  else if (frequency === 'monthly') base.setMonth(base.getMonth() + 1);
  else base.setFullYear(base.getFullYear() + 1);
  return getTodayDateString(base);
}

export default function App() {
  const { user, loading: authLoading, passwordRecovery } = useAuth();
  const { toast } = useToast();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [challenges, setChallenges] = useState<SavingsChallenge[]>([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [platformNotice, setPlatformNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadFinanceData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    setDataError(null);
    setPlatformNotice(null);
    try {
      const [txList, catList] = await Promise.all([listTransactions(), listCategories()]);
      setTransactions(txList);
      setCategories(catList);

      const extraResults = await Promise.allSettled([
        listBudgets(),
        listSavingsGoals(),
        listRecurringTransactions(),
        listSubscriptions(),
        listSavingsChallenges(),
      ]);

      const [bRes, gRes, rRes, sRes, cRes] = extraResults;
      if (bRes.status === 'fulfilled') setBudgets(bRes.value);
      if (gRes.status === 'fulfilled') setGoals(gRes.value);
      if (rRes.status === 'fulfilled') setRecurring(rRes.value);
      if (sRes.status === 'fulfilled') setSubscriptions(sRes.value);
      if (cRes.status === 'fulfilled') setChallenges(cRes.value);

      const firstRejected = extraResults.find((r) => r.status === 'rejected');
      if (firstRejected && firstRejected.status === 'rejected') {
        const msg = firstRejected.reason instanceof Error ? firstRejected.reason.message : '';
        if (msg.includes('002_wealth_platform_tables')) {
          setPlatformNotice(msg);
        }
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load financial records');
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadFinanceData();
    } else {
      setTransactions([]);
      setCategories([]);
      setBudgets([]);
      setGoals([]);
      setRecurring([]);
      setSubscriptions([]);
      setChallenges([]);
      setDataError(null);
      setPlatformNotice(null);
    }
  }, [user, loadFinanceData]);

  const handleOpenAdd = () => {
    setEditingTx(null);
    setModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleSaveTransaction = async (input: TransactionInput, editingId?: string) => {
    if (editingId) {
      const updated = await updateTransaction(editingId, input);
      setTransactions((prev) =>
        prev
          .map((item) => (item.id === editingId ? updated : item))
          .sort(
            (a, b) =>
              b.occurred_on.localeCompare(a.occurred_on) ||
              b.created_at.localeCompare(a.created_at),
          ),
      );
      toast({
        title: 'Transaction updated',
        description: `${updated.category} (${formatINR(updated.amount_paise)}) saved.`,
        variant: 'success',
      });
    } else {
      const created = await createTransaction(input);
      setTransactions((prev) =>
        [created, ...prev].sort(
          (a, b) =>
            b.occurred_on.localeCompare(a.occurred_on) ||
            b.created_at.localeCompare(a.created_at),
        ),
      );
      toast({
        title: `${created.type === 'income' ? 'Income' : 'Expense'} added`,
        description: `${formatINR(created.amount_paise)} recorded under ${created.category}.`,
        variant: 'success',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTransaction(deleteTarget.id);
      setTransactions((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast({
        title: 'Transaction deleted',
        description: `Removed ${deleteTarget.category} (${formatINR(deleteTarget.amount_paise)}).`,
        variant: 'info',
      });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete transaction',
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateCategory = async (name: string, type: TransactionType): Promise<Category> => {
    const created = await createCategory(name, type);
    setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    toast({
      title: 'Category added',
      description: `${created.name} (${created.type}) is now available.`,
      variant: 'success',
    });
    return created;
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await deleteCategory(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      toast({ title: 'Category removed', variant: 'info' });
    } catch (err) {
      toast({
        title: 'Could not remove category',
        description: err instanceof Error ? err.message : 'Delete failed',
        variant: 'error',
      });
    }
  };

  // Budgets handlers
  const handleCreateBudget = async (input: BudgetInput) => {
    const saved = await createBudget(input);
    setBudgets((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      return exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [saved, ...prev];
    });
    toast({ title: 'Budget saved', description: `${saved.category}: ${formatINR(saved.limit_paise)}`, variant: 'success' });
  };
  const handleDeleteBudget = async (id: string) => {
    try {
      await deleteBudget(id);
      setBudgets((prev) => prev.filter((b) => b.id !== id));
      toast({ title: 'Budget removed', variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not remove budget', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  // Goals & Challenges handlers
  const handleCreateGoal = async (input: SavingsGoalInput) => {
    const created = await createSavingsGoal(input);
    setGoals((prev) => [created, ...prev]);
    toast({ title: 'Savings goal created', description: created.title, variant: 'success' });
  };
  const handleUpdateGoal = async (id: string, patch: Partial<SavingsGoalInput>) => {
    try {
      const updated = await updateSavingsGoal(id, patch);
      setGoals((prev) => prev.map((g) => (g.id === id ? updated : g)));
      toast({ title: 'Goal progress updated', description: `${updated.title}: ${formatINR(updated.saved_paise)}`, variant: 'success' });
    } catch (err) {
      toast({ title: 'Could not update goal', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };
  const handleDeleteGoal = async (id: string) => {
    try {
      await deleteSavingsGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
      toast({ title: 'Goal removed', variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not remove goal', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  const handleCreateChallenge = async (input: SavingsChallengeInput) => {
    const created = await createSavingsChallenge(input);
    setChallenges((prev) => [created, ...prev]);
    toast({ title: 'Weekly challenge started', description: created.title, variant: 'success' });
  };
  const handleUpdateChallenge = async (id: string, patch: Partial<SavingsChallengeInput>) => {
    try {
      const updated = await updateSavingsChallenge(id, patch);
      setChallenges((prev) => prev.map((c) => (c.id === id ? updated : c)));
      toast({ title: 'Challenge week logged', description: `${updated.completed_weeks}/${updated.total_weeks} weeks`, variant: 'success' });
    } catch (err) {
      toast({ title: 'Could not update challenge', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };
  const handleDeleteChallenge = async (id: string) => {
    try {
      await deleteSavingsChallenge(id);
      setChallenges((prev) => prev.filter((c) => c.id !== id));
      toast({ title: 'Challenge removed', variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not remove challenge', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  // Recurring & Subscriptions handlers
  const handleCreateRecurring = async (input: RecurringTransactionInput) => {
    const created = await createRecurringTransaction(input);
    setRecurring((prev) => [...prev, created]);
    toast({ title: 'Recurring schedule saved', description: created.title, variant: 'success' });
  };
  const handleUpdateRecurring = async (id: string, patch: Partial<RecurringTransactionInput>) => {
    try {
      const updated = await updateRecurringTransaction(id, patch);
      setRecurring((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err) {
      toast({ title: 'Could not update schedule', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };
  const handleDeleteRecurring = async (id: string) => {
    try {
      await deleteRecurringTransaction(id);
      setRecurring((prev) => prev.filter((r) => r.id !== id));
      toast({ title: 'Recurring schedule deleted', variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not delete schedule', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };
  const handleLogRecurringNow = async (item: RecurringTransaction) => {
    try {
      await handleSaveTransaction({
        type: item.type,
        amount_paise: item.amount_paise,
        category: item.category,
        occurred_on: getTodayDateString(),
        note: item.note ? `${item.title} — ${item.note}` : item.title,
      });
      const nextDate = advanceScheduleDate(item.next_run_on, item.frequency);
      await handleUpdateRecurring(item.id, { next_run_on: nextDate });
    } catch (err) {
      toast({ title: 'Could not log occurrence', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  const handleCreateSubscription = async (input: SubscriptionInput) => {
    const created = await createSubscription(input);
    setSubscriptions((prev) => [...prev, created]);
    toast({ title: 'Subscription added', description: created.name, variant: 'success' });
  };
  const handleUpdateSubscription = async (id: string, patch: Partial<SubscriptionInput>) => {
    try {
      const updated = await updateSubscription(id, patch);
      setSubscriptions((prev) => prev.map((s) => (s.id === id ? updated : s)));
    } catch (err) {
      toast({ title: 'Could not update subscription', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };
  const handleDeleteSubscription = async (id: string) => {
    try {
      await deleteSubscription(id);
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
      toast({ title: 'Subscription removed', variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not remove subscription', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F8FAFC] text-[#172B3A] dark:bg-[#09131C] dark:text-slate-100">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#087F5B] text-white shadow-md">
          <Wallet className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#087F5B]" />
          Loading your financial workspace...
        </div>
      </div>
    );
  }

  if (!user || passwordRecovery) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage initialMode={passwordRecovery ? 'recovery' : 'login'} />} />
        <Route path="*" element={<AuthPage initialMode={passwordRecovery ? 'recovery' : 'login'} />} />
      </Routes>
    );
  }

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <AppLayout
              title="Overview Dashboard"
              subtitle="Real-time INR income, expenses, financial health & category breakdown"
              onOpenAddTransaction={handleOpenAdd}
            >
              <OverviewPage
                transactions={transactions}
                budgets={budgets}
                goals={goals}
                subscriptions={subscriptions}
                recurring={recurring}
                loading={dataLoading}
                error={dataError}
                onRetry={loadFinanceData}
                onOpenAdd={handleOpenAdd}
                onEditTransaction={handleEditTransaction}
                onRequestDelete={setDeleteTarget}
              />
            </AppLayout>
          }
        />
        <Route
          path="/transactions"
          element={
            <AppLayout
              title="Transactions"
              subtitle="Search, filter, sort, edit, and manage every transaction"
              onOpenAddTransaction={handleOpenAdd}
            >
              <TransactionsPage
                transactions={transactions}
                categories={categories}
                loading={dataLoading}
                error={dataError}
                onRetry={loadFinanceData}
                onOpenAdd={handleOpenAdd}
                onEditTransaction={handleEditTransaction}
                onRequestDelete={setDeleteTarget}
                onCreateCategory={handleCreateCategory}
                onDeleteCategory={handleDeleteCategory}
              />
            </AppLayout>
          }
        />
        <Route
          path="/budgets"
          element={
            <AppLayout
              title="Budgets & Alerts"
              subtitle="Smart monthly category caps and live overspending alerts"
              onOpenAddTransaction={handleOpenAdd}
            >
              <BudgetsPage
                transactions={transactions}
                categories={categories}
                budgets={budgets}
                error={platformNotice}
                onCreateBudget={handleCreateBudget}
                onDeleteBudget={handleDeleteBudget}
              />
            </AppLayout>
          }
        />
        <Route
          path="/goals"
          element={
            <AppLayout
              title="Goals & Challenges"
              subtitle="Savings goals progress tracking and weekly savings challenges"
              onOpenAddTransaction={handleOpenAdd}
            >
              <GoalsPage
                goals={goals}
                challenges={challenges}
                onCreateGoal={handleCreateGoal}
                onUpdateGoal={handleUpdateGoal}
                onDeleteGoal={handleDeleteGoal}
                onCreateChallenge={handleCreateChallenge}
                onUpdateChallenge={handleUpdateChallenge}
                onDeleteChallenge={handleDeleteChallenge}
              />
            </AppLayout>
          }
        />
        <Route
          path="/recurring"
          element={
            <AppLayout
              title="Recurring & Subscriptions"
              subtitle="Scheduled income, fixed bills, and active subscription renewals"
              onOpenAddTransaction={handleOpenAdd}
            >
              <RecurringPage
                categories={categories}
                recurring={recurring}
                subscriptions={subscriptions}
                onCreateRecurring={handleCreateRecurring}
                onUpdateRecurring={handleUpdateRecurring}
                onDeleteRecurring={handleDeleteRecurring}
                onLogRecurringNow={handleLogRecurringNow}
                onCreateSubscription={handleCreateSubscription}
                onUpdateSubscription={handleUpdateSubscription}
                onDeleteSubscription={handleDeleteSubscription}
              />
            </AppLayout>
          }
        />
        <Route
          path="/reports"
          element={
            <AppLayout
              title="Financial Reports"
              subtitle="Monthly comparisons, category spending, multi-month trends & PDF/CSV exports"
              onOpenAddTransaction={handleOpenAdd}
            >
              <ReportsPage
                transactions={transactions}
                loading={dataLoading}
                error={dataError}
                onRetry={loadFinanceData}
                onOpenAdd={handleOpenAdd}
              />
            </AppLayout>
          }
        />
        <Route
          path="/insights"
          element={
            <AppLayout
              title="AI Finance Insights"
              subtitle="Interactive Gemini AI / rule-based assistant, pattern analysis & recommendations"
              onOpenAddTransaction={handleOpenAdd}
            >
              <InsightsPage transactions={transactions} />
            </AppLayout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <TransactionModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        categories={categories}
        editingTransaction={editingTx}
        onSave={handleSaveTransaction}
        onCreateCategory={handleCreateCategory}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Delete Transaction?</AlertDialogTitle>
          <AlertDialogDescription>
            {deleteTarget ? (
              <>
                Are you sure you want to permanently remove this{' '}
                <strong>{deleteTarget.type}</strong> of{' '}
                <strong>{formatINR(deleteTarget.amount_paise)}</strong> in{' '}
                <strong>{deleteTarget.category}</strong>? This action cannot be undone.
              </>
            ) : (
              'This action cannot be undone.'
            )}
          </AlertDialogDescription>
          <div className="mt-6 flex justify-end gap-2.5">
            <AlertDialogCancel asChild>
              <Button variant="outline" disabled={deleting}>
                Cancel
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={(e) => {
                  e.preventDefault();
                  handleConfirmDelete();
                }}
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete Transaction
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
