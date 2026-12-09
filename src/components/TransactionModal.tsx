import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Loader2, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { paiseToRupeesInput, rupeesToPaise } from '@/lib/currency';
import { transactionFormSchema } from '@/lib/validation';
import { cn, getTodayDateString } from '@/lib/utils';
import type { Category, Transaction, TransactionInput, TransactionType } from '@/types/finance';

interface TransactionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  editingTransaction?: Transaction | null;
  onSave: (input: TransactionInput, editingId?: string) => Promise<void>;
  onCreateCategory: (name: string, type: TransactionType) => Promise<Category>;
}

export function TransactionModal({
  open,
  onOpenChange,
  categories,
  editingTransaction,
  onSave,
  onCreateCategory,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [occurredOn, setOccurredOn] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowNewCategory(false);
    setNewCategoryName('');

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(paiseToRupeesInput(editingTransaction.amount_paise));
      setCategory(editingTransaction.category);
      setOccurredOn(editingTransaction.occurred_on);
      setNote(editingTransaction.note);
    } else {
      setType('expense');
      setAmount('');
      const defaultExpense = categories.find((c) => c.type === 'expense')?.name ?? 'Food & Dining';
      setCategory(defaultExpense);
      setOccurredOn(getTodayDateString());
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTransaction]);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    setError(null);
    const matching = categories.filter((c) => c.type === nextType);
    if (!matching.some((c) => c.name === category)) {
      setCategory(matching[0]?.name ?? (nextType === 'income' ? 'Salary' : 'Food & Dining'));
    }
  };

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setError('Enter a name for the new category');
      return;
    }
    setCreatingCat(true);
    setError(null);
    try {
      const created = await onCreateCategory(trimmed, type);
      setCategory(created.name);
      setNewCategoryName('');
      setShowNewCategory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create category');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedForm = transactionFormSchema.safeParse({
      type,
      amount,
      category,
      occurred_on: occurredOn,
      note,
    });
    if (!parsedForm.success) {
      setError(parsedForm.error.issues[0]?.message ?? 'Please check the form fields');
      return;
    }

    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid amount');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          type,
          amount_paise: amountPaise,
          category: parsedForm.data.category,
          occurred_on: parsedForm.data.occurred_on,
          note: parsedForm.data.note,
        },
        editingTransaction?.id,
      );
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden border-slate-200/80 p-0 dark:border-slate-800">
        <div
          className={cn(
            'border-b px-6 py-5 transition-colors duration-300',
            type === 'income'
              ? 'border-emerald-200/60 bg-gradient-to-r from-[#E8F5EF] via-white to-violet-50/70 dark:border-emerald-900/40 dark:from-[#0D2C23] dark:via-[#0F1E2B] dark:to-violet-950/30'
              : 'border-rose-200/60 bg-gradient-to-r from-rose-50 via-white to-violet-50/70 dark:border-rose-900/40 dark:from-rose-950/35 dark:via-[#0F1E2B] dark:to-violet-950/30',
          )}
        >
          <DialogHeader className="mb-0">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs dark:bg-slate-900/70 dark:text-slate-300">
              <Sparkles className="h-3 w-3 text-[#087F5B] dark:text-[#34D399]" />
              Exact INR Paise Ledger
            </div>
            <DialogTitle className="mt-2 text-xl">
              {editingTransaction ? 'Edit Transaction' : 'Add New Transaction'}
            </DialogTitle>
            <DialogDescription>
              Record income or expenses in Indian Rupees (₹). Amounts are validated and stored securely.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {/* Visually Distinct Type Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleTypeSwitch('income')}
              className={cn(
                'flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 cursor-pointer',
                type === 'income'
                  ? 'border-[#087F5B] bg-gradient-to-br from-[#E8F5EF] to-emerald-50 text-[#087F5B] shadow-[0_8px_20px_-10px_rgba(8,127,91,0.55)] ring-1 ring-[#087F5B]/30 dark:border-[#12B886] dark:from-[#0D2C23] dark:to-emerald-950/50 dark:text-[#34D399]'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1620] dark:text-slate-400',
              )}
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                  type === 'income'
                    ? 'bg-[#087F5B] text-white dark:bg-[#12B886] dark:text-[#051B14]'
                    : 'bg-white text-slate-500 dark:bg-slate-800',
                )}
              >
                <ArrowDownLeft className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold leading-tight">Income</p>
                <p className="text-[11px] opacity-80">Money received</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTypeSwitch('expense')}
              className={cn(
                'flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 cursor-pointer',
                type === 'expense'
                  ? 'border-[#E04F5F] bg-gradient-to-br from-rose-50 to-orange-50/50 text-[#E04F5F] shadow-[0_8px_20px_-10px_rgba(224,79,95,0.5)] ring-1 ring-[#E04F5F]/30 dark:border-rose-500 dark:from-rose-950/60 dark:to-rose-950/30 dark:text-rose-300'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1620] dark:text-slate-400',
              )}
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                  type === 'expense'
                    ? 'bg-[#E04F5F] text-white dark:bg-rose-500'
                    : 'bg-white text-slate-500 dark:bg-slate-800',
                )}
              >
                <ArrowUpRight className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold leading-tight">Expense</p>
                <p className="text-[11px] opacity-80">Money spent</p>
              </div>
            </button>
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">Amount (INR)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-500">
                ₹
              </span>
              <Input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="e.g. 1000 or 125"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-12 pl-9 text-lg font-bold tracking-tight"
                required
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[100, 125, 250, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-semibold transition-all cursor-pointer',
                    amount === String(preset)
                      ? 'border-[#087F5B] bg-[#E8F5EF] text-[#087F5B] dark:border-[#12B886] dark:bg-[#0D2C23] dark:text-[#34D399]'
                      : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-700 dark:border-slate-700 dark:bg-[#0B1620] dark:text-slate-300',
                  )}
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          {/* Category + Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-category">Category</Label>
                <button
                  type="button"
                  onClick={() => setShowNewCategory((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-300 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {showNewCategory ? 'Cancel' : 'New'}
                </button>
              </div>
              <Select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {filteredCategories.length === 0 && (
                  <option value={type === 'income' ? 'Allowance' : 'Food & Dining'}>
                    {type === 'income' ? 'Allowance' : 'Food & Dining'}
                  </option>
                )}
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-date">Date</Label>
              <Input
                id="tx-date"
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                required
              />
            </div>
          </div>

          {showNewCategory && (
            <div className="flex gap-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-900/50 dark:bg-violet-950/30">
              <Input
                placeholder={`New ${type} category name`}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
              />
              <Button type="button" size="sm" variant="lavender" onClick={handleAddCategory} disabled={creatingCat}>
                {creatingCat ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
              </Button>
            </div>
          )}

          {/* Note */}
          <div className="space-y-1.5">
            <Label htmlFor="tx-note">Description / Note</Label>
            <Input
              id="tx-note"
              placeholder="e.g. Monthly allowance, Campus canteen lunch"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={type === 'expense' ? 'destructive' : 'default'}
              disabled={submitting}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingTransaction ? 'Save Changes' : `Add ${type === 'income' ? 'Income' : 'Expense'}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
