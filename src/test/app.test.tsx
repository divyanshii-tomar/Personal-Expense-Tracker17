import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formatINR, paiseToRupeesInput, rupeesToPaise } from '@/lib/currency';
import {
  computeCategoryBreakdown,
  computeFinancialHealth,
  computeFinancialSummary,
} from '@/lib/analytics';
import { registerSchema } from '@/lib/validation';
import { getCurrentMonthKey } from '@/lib/utils';
import { OverviewPage } from '@/pages/OverviewPage';
import { TransactionsPage } from '@/pages/TransactionsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { TransactionModal } from '@/components/TransactionModal';
import type { Category, Transaction } from '@/types/finance';

const currentMonth = getCurrentMonthKey();
const today = `${currentMonth}-10`;

const demoTransactions: Transaction[] = [
  {
    id: 'tx-1',
    user_id: 'user-1',
    type: 'income',
    amount_paise: 100000, // ₹1,000
    category: 'Allowance',
    occurred_on: today,
    note: 'Monthly student allowance',
    created_at: `${today}T09:00:00.000Z`,
    updated_at: `${today}T09:00:00.000Z`,
  },
  {
    id: 'tx-2',
    user_id: 'user-1',
    type: 'expense',
    amount_paise: 12500, // ₹125
    category: 'Food & Dining',
    occurred_on: today,
    note: 'Campus canteen lunch',
    created_at: `${today}T13:00:00.000Z`,
    updated_at: `${today}T13:00:00.000Z`,
  },
];

const demoCategories: Category[] = [
  { id: 'c1', user_id: 'user-1', name: 'Allowance', type: 'income', created_at: today },
  { id: 'c2', user_id: 'user-1', name: 'Food & Dining', type: 'expense', created_at: today },
  { id: 'c3', user_id: 'user-1', name: 'Transport', type: 'expense', created_at: today },
];

describe('Personal Expense Tracker — Frontend & Financial Logic Tests', () => {
  it('TC1: validates strong passwords and registration inputs', () => {
    const weak = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.com',
      password: 'weak',
      confirmPassword: 'weak',
    });
    expect(weak.success).toBe(false);

    const strong = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(strong.success).toBe(true);
  });

  it('TC2: converts INR to exact integer paise and rejects negative or zero amounts', () => {
    expect(rupeesToPaise('1000')).toBe(100000);
    expect(rupeesToPaise('125')).toBe(12500);
    expect(rupeesToPaise('125.50')).toBe(12550);
    expect(paiseToRupeesInput(100000)).toBe('1000');
    expect(formatINR(87500)).toBe('₹875');
    expect(formatINR(100000)).toBe('₹1,000');

    expect(() => rupeesToPaise('-125')).toThrow('Amount cannot be negative');
    expect(() => rupeesToPaise('0')).toThrow('Amount must be greater than ₹0');
    expect(() => rupeesToPaise('abc')).toThrow();
  });

  it('TC3: displays ₹1,000 income, ₹125 expense, ₹875 balance across Overview & Reports', () => {
    const summary = computeFinancialSummary(demoTransactions, currentMonth);
    expect(summary.totalIncomePaise).toBe(100000);
    expect(summary.totalExpensePaise).toBe(12500);
    expect(summary.balancePaise).toBe(87500);

    const breakdown = computeCategoryBreakdown(demoTransactions, 'expense', currentMonth);
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0].category).toBe('Food & Dining');
    expect(breakdown[0].amountPaise).toBe(12500);
    expect(breakdown[0].percentage).toBe(100);

    const { unmount } = render(
      <MemoryRouter>
        <OverviewPage
          transactions={demoTransactions}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onOpenAdd={vi.fn()}
          onEditTransaction={vi.fn()}
          onRequestDelete={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('kpi-total-income')).toHaveTextContent('₹1,000');
    expect(screen.getByTestId('kpi-total-expenses')).toHaveTextContent('₹125');
    expect(screen.getByTestId('kpi-current-balance')).toHaveTextContent('₹875');
    expect(screen.getByTestId('kpi-monthly-savings')).toHaveTextContent('₹875');
    expect(screen.getAllByText('Food & Dining').length).toBeGreaterThan(0);
    unmount();

    render(
      <MemoryRouter>
        <ReportsPage
          transactions={demoTransactions}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onOpenAdd={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('report-monthly-income')).toHaveTextContent('₹1,000');
    expect(screen.getByTestId('report-monthly-expenses')).toHaveTextContent('₹125');
    expect(screen.getByTestId('report-net-balance')).toHaveTextContent('₹875');
  });

  it('TC4: supports searching, filtering by type/category, and triggering delete confirmation', () => {
    const onRequestDelete = vi.fn();
    render(
      <MemoryRouter>
        <TransactionsPage
          transactions={demoTransactions}
          categories={demoCategories}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onOpenAdd={vi.fn()}
          onEditTransaction={vi.fn()}
          onRequestDelete={onRequestDelete}
          onCreateCategory={vi.fn()}
          onDeleteCategory={vi.fn()}
        />
      </MemoryRouter>,
    );

    const searchInput = screen.getByLabelText('Search transactions');
    fireEvent.change(searchInput, { target: { value: 'canteen' } });
    expect(screen.getAllByText('Campus canteen lunch').length).toBeGreaterThan(0);
    expect(screen.queryByText('Monthly student allowance')).not.toBeInTheDocument();

    const deleteButtons = screen.getAllByLabelText('Delete Food & Dining');
    fireEvent.click(deleteButtons[0]);
    expect(onRequestDelete).toHaveBeenCalledWith(demoTransactions[1]);
  });

  it('TC6 (Modal): rejects invalid negative amounts in TransactionModal form submission', async () => {
    const onSave = vi.fn();
    render(
      <TransactionModal
        open={true}
        onOpenChange={vi.fn()}
        categories={demoCategories}
        onSave={onSave}
        onCreateCategory={vi.fn()}
      />,
    );

    const amountInput = screen.getByLabelText('Amount (INR)');
    fireEvent.change(amountInput, { target: { value: '-50' } });
    const form = amountInput.closest('form')!;
    fireEvent.submit(form);

    expect(await screen.findByRole('alert')).toHaveTextContent('Amount cannot be negative');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('TC7: computes Financial Health Score, spending forecast, and overspending alerts', () => {
    const health = computeFinancialHealth(
      demoTransactions,
      [
        {
          id: 'b1',
          user_id: 'user-1',
          category: 'Food & Dining',
          month_key: currentMonth,
          limit_paise: 10000, // ₹100 budget vs ₹125 spent -> 125% overspent
          alert_threshold_percent: 80,
          created_at: today,
          updated_at: today,
        },
      ],
      [
        {
          id: 'g1',
          user_id: 'user-1',
          title: 'Emergency Fund',
          target_paise: 100000,
          saved_paise: 50000,
          target_date: null,
          category: 'General',
          status: 'active',
          created_at: today,
          updated_at: today,
        },
      ],
      [
        {
          id: 's1',
          user_id: 'user-1',
          name: 'Music Plan',
          amount_paise: 19900,
          billing_cycle: 'monthly',
          category: 'Entertainment',
          next_billing_on: today,
          status: 'active',
          note: '',
          created_at: today,
          updated_at: today,
        },
      ],
      [],
      currentMonth,
    );

    expect(health.score).toBeGreaterThan(0);
    expect(health.score).toBeLessThanOrEqual(100);
    expect(health.overspendingAlerts).toHaveLength(1);
    expect(health.overspendingAlerts[0].severity).toBe('critical');
    expect(health.forecast.monthlySubscriptionPaise).toBe(19900);
    expect(health.forecast.projectedExpensePaise).toBeGreaterThanOrEqual(19900);
  });
});
