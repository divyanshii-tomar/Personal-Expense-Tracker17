import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ArrowLeftRight,
  BarChart3,
  Sparkles,
  Plus,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Wallet,
  Database,
  Target,
  PiggyBank,
  Repeat,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

interface AppLayoutProps {
  title: string;
  subtitle?: string;
  onOpenAddTransaction: () => void;
  children: ReactNode;
}

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: Target },
  { to: '/goals', label: 'Goals', icon: PiggyBank },
  { to: '/recurring', label: 'Recurring', icon: Repeat },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/insights', label: 'AI Insights', icon: Sparkles },
];

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function AppLayout({ title, subtitle, onOpenAddTransaction, children }: AppLayoutProps) {
  const { user, logout, backendMode } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = getInitials(user?.fullName, user?.email);

  return (
    <div className="fintech-mesh min-h-screen text-[#0F2438] dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="glass-surface hidden w-68 shrink-0 flex-col border-r border-slate-200/75 px-4 py-6 dark:border-slate-800/80 lg:flex">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#087F5B] via-[#0CA678] to-violet-600 text-white shadow-[0_8px_20px_-6px_rgba(8,127,91,0.55)]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold tracking-tight leading-tight">
                Personal Expense Tracker
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Smart INR Finance
              </p>
            </div>
          </div>

          <Button onClick={onOpenAddTransaction} className="mt-6 w-full justify-center">
            <Plus className="h-4 w-4" />
            Add Transaction
          </Button>

          <nav className="mt-6 flex-1 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-gradient-to-r from-[#E8F5EF] via-[#E8F5EF]/80 to-violet-50 text-[#087F5B] font-semibold shadow-2xs ring-1 ring-[#087F5B]/15 dark:from-[#0D2C23] dark:via-[#0D2C23]/90 dark:to-violet-950/50 dark:text-[#34D399] dark:ring-[#12B886]/25'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#0F2438] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100',
                    )
                  }
                >
                  <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3 border-t border-slate-200/75 pt-4 dark:border-slate-800/80">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/60 bg-gradient-to-r from-[#E8F5EF]/70 to-violet-50/70 px-3 py-2 text-xs font-medium text-slate-700 dark:border-emerald-900/40 dark:from-[#0D2C23]/60 dark:to-violet-950/30 dark:text-slate-300">
              <Database className="h-3.5 w-3.5 shrink-0 text-[#087F5B] dark:text-[#34D399]" />
              <span className="truncate">
                {backendMode === 'supabase' ? 'Supabase PostgreSQL' : 'Local SQLite DB'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 p-2 dark:bg-[#0B1620]/70">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#087F5B] to-violet-600 text-xs font-bold text-white">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{user?.fullName}</p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{user?.email}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="shrink-0"
              >
                <LogOut className="h-4 w-4 text-slate-500 hover:text-[#E04F5F]" />
              </Button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="glass-surface fixed inset-y-0 left-0 z-50 flex w-72 flex-col p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#087F5B] to-violet-600 text-white shadow-sm">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <span className="font-display text-sm font-bold">Personal Expense Tracker</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="mt-6 flex-1 space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                          isActive
                            ? 'bg-gradient-to-r from-[#E8F5EF] to-violet-50 text-[#087F5B] font-semibold dark:from-[#0D2C23] dark:to-violet-950/50 dark:text-[#34D399]'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60',
                        )
                      }
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </NavLink>
                  );
                })}
              </nav>

              <div className="border-t border-slate-200/80 pt-4 dark:border-slate-800">
                <p className="text-sm font-semibold">{user?.fullName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                <Button variant="outline" className="mt-3 w-full" onClick={logout}>
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="glass-surface sticky top-0 z-30 border-b border-slate-200/75 px-4 py-3.5 dark:border-slate-800/80 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="rounded-xl border border-slate-200 bg-white/90 p-2 text-slate-700 lg:hidden dark:border-slate-700 dark:bg-[#0F1E2B] dark:text-slate-200"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div>
                  <h1 className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={toggleTheme}
                  title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                  aria-label="Toggle color theme"
                >
                  {theme === 'light' ? (
                    <Moon className="h-4 w-4 text-violet-600" />
                  ) : (
                    <Sun className="h-4 w-4 text-amber-400" />
                  )}
                </Button>
                <Button onClick={onOpenAddTransaction} size="sm" className="sm:h-10 sm:px-4">
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Add Transaction</span>
                  <span className="sm:hidden">Add</span>
                </Button>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
            {children}
          </main>

          {/* Mobile Bottom Navigation */}
          <nav className="glass-surface fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200/80 py-2 dark:border-slate-800/80 lg:hidden print:hidden">
            {navItems
              .filter((item) => ['/', '/transactions', '/budgets', '/goals', '/insights'].includes(item.to))
              .map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        isActive
                          ? 'text-[#087F5B] dark:text-[#34D399]'
                          : 'text-slate-500 dark:text-slate-400',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
          </nav>
        </div>
      </div>
    </div>
  );
}
