import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  FilterX,
  Tag,
  AlertCircle,
  RefreshCw,
  Loader2,
  Receipt,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatINR } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/utils';
import type { Category, Transaction, TransactionType } from '@/types/finance';

interface TransactionsPageProps {
  transactions: Transaction[];
  categories: Category[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAdd: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
  onCreateCategory: (name: string, type: TransactionType) => Promise<Category>;
  onDeleteCategory: (id: string) => Promise<void>;
}

type SortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export function TransactionsPage({
  transactions,
  categories,
  loading,
  error,
  onRetry,
  onOpenAdd,
  onEditTransaction,
  onRequestDelete,
  onCreateCategory,
  onDeleteCategory,
}: TransactionsPageProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');

  const [showCategories, setShowCategories] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  const uniqueCategoryNames = useMemo(() => {
    const names = new Set<string>();
    for (const c of categories) {
      if (typeFilter === 'all' || c.type === typeFilter) {
        names.add(c.name);
      }
    }
    for (const tx of transactions) {
      if (typeFilter === 'all' || tx.type === typeFilter) {
        names.add(tx.category);
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [categories, transactions, typeFilter]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (fromDate && tx.occurred_on < fromDate) return false;
      if (toDate && tx.occurred_on > toDate) return false;
      if (q) {
        const amountText = (tx.amount_paise / 100).toString();
        const hay = `${tx.category} ${tx.note} ${tx.occurred_on} ${amountText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') {
        return b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at);
      }
      if (sortBy === 'date_asc') {
        return a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at);
      }
      if (sortBy === 'amount_desc') {
        return b.amount_paise - a.amount_paise;
      }
      return a.amount_paise - b.amount_paise;
    });

    return list;
  }, [transactions, search, typeFilter, categoryFilter, fromDate, toDate, sortBy]);

  const filteredTotals = useMemo(() => {
    let incomePaise = 0;
    let expensePaise = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'income') incomePaise += tx.amount_paise;
      else expensePaise += tx.amount_paise;
    }
    return {
      incomePaise,
      expensePaise,
      netPaise: incomePaise - expensePaise,
    };
  }, [filteredTransactions]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setFromDate('');
    setToDate('');
  };

  const handleAddCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setCatError('Enter a category name');
      return;
    }
    setCatBusy(true);
    setCatError(null);
    try {
      await onCreateCategory(trimmed, newCatType);
      setNewCatName('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setCatBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-rose-200 dark:border-rose-900/60">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="h-10 w-10 text-[#E04F5F]" />
          <h2 className="mt-3 font-display text-lg font-bold">Could not load transactions</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{error}</p>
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
      {/* Filter & Search Toolbar */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-r from-[#E8F5EF]/50 via-white to-violet-50/50 dark:border-slate-800 dark:from-[#0D2C23]/40 dark:via-[#0F1E2B] dark:to-violet-950/20 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Transaction Ledger</CardTitle>
            <CardDescription>
              Search, filter by type, category, or date range, and sort by amount or date
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCategories((prev) => !prev)}
            >
              <Tag className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              {showCategories ? 'Hide Categories' : 'Manage Categories'}
            </Button>
            <Button onClick={onOpenAdd} size="sm">
              <Plus className="h-4 w-4" />
              Add Transaction
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search note, category, amount..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                aria-label="Search transactions"
              />
            </div>

            <Select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | TransactionType);
                setCategoryFilter('all');
              }}
              aria-label="Filter by type"
            >
              <option value="all">All Types</option>
              <option value="income">Income Only</option>
              <option value="expense">Expense Only</option>
            </Select>

            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All Categories</option>
              {uniqueCategoryNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>

            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort transactions"
            >
              <option value="date_desc">Sort: Newest Date</option>
              <option value="date_asc">Sort: Oldest Date</option>
              <option value="amount_desc">Sort: Highest Amount</option>
              <option value="amount_asc">Sort: Lowest Amount</option>
            </Select>

            <div className="flex gap-2">
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearFilters}
                  className="w-full"
                >
                  <FilterX className="h-4 w-4" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-lg">
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">From</span>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">To</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
              />
            </div>
          </div>

          {/* Filtered Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-gradient-to-r from-slate-50 via-[#E8F5EF]/40 to-violet-50/40 px-4 py-2.5 text-xs dark:border-slate-800 dark:from-[#0B1620] dark:via-[#0D2C23]/30 dark:to-violet-950/20 sm:text-sm">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Showing <strong>{filteredTransactions.length}</strong> of {transactions.length} transactions
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-[#087F5B] dark:text-[#34D399]">
                Income: <strong>{formatINR(filteredTotals.incomePaise)}</strong>
              </span>
              <span className="text-[#E04F5F] dark:text-rose-400">
                Expense: <strong>{formatINR(filteredTotals.expensePaise)}</strong>
              </span>
              <span>
                Net: <strong>{formatINR(filteredTotals.netPaise)}</strong>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Optional Category Manager */}
      {showCategories && (
        <Card>
          <CardHeader>
            <CardTitle>Custom Categories</CardTitle>
            <CardDescription>Add or remove your personal income and expense categories</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {catError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                {catError}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder="New category name (e.g. Subscriptions)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="sm:max-w-xs"
              />
              <Select
                value={newCatType}
                onChange={(e) => setNewCatType(e.target.value as TransactionType)}
                className="sm:w-40"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
              <Button type="button" onClick={handleAddCategory} disabled={catBusy}>
                {catBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add Category
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 px-3 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-[#0B1620]"
                >
                  <span
                    className={
                      cat.type === 'income'
                        ? 'h-2 w-2 rounded-full bg-[#087F5B]'
                        : 'h-2 w-2 rounded-full bg-[#E04F5F]'
                    }
                  />
                  <span>{cat.name}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    className="ml-0.5 text-slate-400 hover:text-[#E04F5F] cursor-pointer"
                    aria-label={`Remove category ${cat.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Transactions List / Table */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E8F5EF] to-violet-100 text-[#087F5B] dark:from-[#0D2C23] dark:to-violet-950/60 dark:text-[#34D399]">
                <Receipt className="h-7 w-7" />
              </div>
              <p className="mt-4 font-display text-base font-bold">
                {transactions.length === 0
                  ? 'No transactions recorded yet'
                  : 'No transactions match your current filters'}
              </p>
              <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {transactions.length === 0
                  ? 'Add your first income or expense to start building your ledger.'
                  : 'Try clearing the search query or adjusting the date and category filters.'}
              </p>
              <div className="mt-5 flex gap-2">
                {hasActiveFilters ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Button onClick={onOpenAdd}>
                    <Plus className="h-4 w-4" />
                    Add Transaction
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/90 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#0B1620] dark:text-slate-400">
                      <th className="px-6 py-3.5">Date</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">Description</th>
                      <th className="px-4 py-3.5">Type</th>
                      <th className="px-4 py-3.5 text-right">Amount</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredTransactions.map((tx) => (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-[#E8F5EF]/30 dark:hover:bg-slate-800/35"
                      >
                        <td className="whitespace-nowrap px-6 py-3.5 font-medium text-slate-600 dark:text-slate-300">
                          {formatDisplayDate(tx.occurred_on)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <Badge variant="lavender">{tx.category}</Badge>
                        </td>
                        <td className="max-w-xs truncate px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {tx.note || '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <Badge variant={tx.type === 'income' ? 'default' : 'expense'}>
                            {tx.type === 'income' ? (
                              <ArrowDownLeft className="h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" />
                            )}
                            {tx.type}
                          </Badge>
                        </td>
                        <td
                          className={
                            tx.type === 'income'
                              ? 'whitespace-nowrap px-4 py-3.5 text-right font-extrabold text-[#087F5B] dark:text-[#34D399]'
                              : 'whitespace-nowrap px-4 py-3.5 text-right font-extrabold text-[#E04F5F] dark:text-rose-400'
                          }
                        >
                          {formatINR(tx.type === 'income' ? tx.amount_paise : -tx.amount_paise, {
                            showSign: tx.type === 'income',
                          })}
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEditTransaction(tx)}
                              aria-label={`Edit ${tx.category}`}
                            >
                              <Pencil className="h-4 w-4 text-slate-500" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onRequestDelete(tx)}
                              aria-label={`Delete ${tx.category}`}
                            >
                              <Trash2 className="h-4 w-4 text-[#E04F5F]" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {filteredTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="lavender">{tx.category}</Badge>
                        <Badge variant={tx.type === 'income' ? 'default' : 'expense'}>
                          {tx.type}
                        </Badge>
                      </div>
                      {tx.note && (
                        <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                          {tx.note}
                        </p>
                      )}
                      <p className="text-xs text-slate-400">{formatDisplayDate(tx.occurred_on)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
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
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Edit ${tx.category}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(tx)}
                          className="rounded-lg p-1 text-[#E04F5F] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label={`Delete ${tx.category}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
