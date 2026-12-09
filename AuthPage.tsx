import { useEffect, useState, type FormEvent } from 'react';
import { Wallet, ShieldCheck, TrendingUp, Sparkles, Check, Loader2, Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { getPasswordChecklist, loginSchema, passwordSchema, registerSchema } from '@/lib/validation';
import { confirmLocalPasswordReset, requestPasswordReset, updateSupabasePassword } from '@/services/api';
import { cn } from '@/lib/utils';

type AuthMode = 'login' | 'register' | 'forgot' | 'recovery';

export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const { login, register, backendMode, clearPasswordRecovery } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [mode, setMode] = useState<AuthMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Local reset flow state
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checklist = getPasswordChecklist(mode === 'forgot' || mode === 'recovery' ? newPassword : password);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfoMsg(null);
    setResetRequested(false);
    setDevResetHint(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (mode === 'login') {
      const parsed = loginSchema.safeParse({ email, password });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Invalid login details');
        return;
      }
      setSubmitting(true);
      try {
        await login(parsed.data.email, parsed.data.password);
        toast({ title: 'Welcome back', description: 'Signed in to your Personal Expense Tracker.', variant: 'success' });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Login failed');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      const parsed = registerSchema.safeParse({ fullName, email, password, confirmPassword });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Please check your registration details');
        return;
      }
      setSubmitting(true);
      try {
        const res = await register({
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (res.requiresEmailConfirmation) {
          setInfoMsg('Account created! Check your email inbox to confirm your address before logging in.');
          setMode('login');
        } else {
          toast({ title: 'Account created', description: 'Your default INR categories are ready.', variant: 'success' });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Supabase password recovery flow
    if (mode === 'recovery') {
      const pwCheck = passwordSchema.safeParse(newPassword);
      if (!pwCheck.success) {
        setError(pwCheck.error.issues[0]?.message ?? 'Invalid new password');
        return;
      }
      setSubmitting(true);
      try {
        await updateSupabasePassword(newPassword);
        toast({ title: 'Password updated', description: 'You are now signed in with your new password.', variant: 'success' });
        clearPasswordRecovery();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not update password');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Forgot password flow
    setSubmitting(true);
    try {
      if (!resetRequested || backendMode === 'supabase') {
        const res = await requestPasswordReset(email.trim());
        setInfoMsg(res.message);
        if (backendMode === 'local-sqlite') {
          setResetRequested(true);
          if (res.devResetCode) {
            setDevResetHint(res.devResetCode);
          }
        }
      } else {
        const pwCheck = passwordSchema.safeParse(newPassword);
        if (!pwCheck.success) {
          setError(pwCheck.error.issues[0]?.message ?? 'Invalid new password');
          return;
        }
        const res = await confirmLocalPasswordReset({
          email: email.trim(),
          code: resetCode.trim(),
          newPassword,
        });
        toast({ title: 'Password updated', description: res.message, variant: 'success' });
        switchMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process password reset');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fintech-mesh min-h-screen text-[#0F2438] dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-4 py-8 sm:px-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12">
        {/* Left Brand Panel */}
        <div className="animate-fade-up mb-8 space-y-6 lg:col-span-6 lg:mb-0">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-gradient-to-r from-[#E8F5EF] to-violet-50 px-3.5 py-1.5 text-xs font-semibold text-[#087F5B] shadow-2xs dark:border-emerald-800/60 dark:from-[#0D2C23] dark:to-violet-950/50 dark:text-[#34D399]">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Personal INR Finance</span>
              <span className="text-slate-400">•</span>
              <span className="text-violet-700 dark:text-violet-300">Smart Insights</span>
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4 text-violet-600" />
              ) : (
                <Sun className="h-4 w-4 text-amber-400" />
              )}
            </Button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087F5B] via-[#0CA678] to-violet-600 text-white shadow-[0_12px_28px_-8px_rgba(8,127,91,0.55)]">
                <Wallet className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Personal Expense Tracker
                </h1>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Modern INR budgeting &amp; cashflow intelligence
                </p>
              </div>
            </div>
            <p className="max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              Track every rupee with exact integer-paise precision, monitor monthly savings, explore
              interactive category reports, and understand your spending habits at a glance.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[
              {
                icon: ShieldCheck,
                title: 'Isolated User Accounts & RLS',
                desc: 'Your income and expense records are strictly scoped to your authenticated user ID.',
                tint: 'from-[#E8F5EF] to-emerald-50 text-[#087F5B] dark:from-[#0D2C23] dark:to-emerald-950/50 dark:text-[#34D399]',
              },
              {
                icon: TrendingUp,
                title: 'Exact INR Ledger & Reports',
                desc: 'Amounts are stored in integer paise (₹1 = 100 paise) to prevent rounding errors.',
                tint: 'from-violet-50 to-indigo-50 text-violet-600 dark:from-violet-950/60 dark:to-indigo-950/40 dark:text-violet-300',
              },
              {
                icon: Sparkles,
                title: 'AI & Rule-Based Insights',
                desc: 'Detects top categories, spending spikes, and monthly savings opportunities.',
                tint: 'from-amber-50 to-[#E8F5EF] text-[#B07E1D] dark:from-amber-950/50 dark:to-[#0D2C23] dark:text-amber-300',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="glass-surface flex items-start gap-3.5 rounded-2xl border border-slate-200/80 p-4 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/90"
                >
                  <div className={cn('rounded-xl bg-gradient-to-br p-2.5', feat.tint)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold">{feat.title}</h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="animate-fade-up lg:col-span-6">
          <Card className="glass-surface mx-auto max-w-md border-slate-200/90 shadow-[0_24px_60px_-20px_rgba(15,36,56,0.18)]">
            <CardHeader>
              <div className="mb-2 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100/90 p-1 dark:bg-[#0B1620]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={cn(
                    'rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer',
                    mode === 'login'
                      ? 'bg-white text-[#0F2438] shadow-xs dark:bg-[#101F2C] dark:text-white'
                      : 'text-slate-500 hover:text-[#0F2438] dark:text-slate-400',
                  )}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={cn(
                    'rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer',
                    mode === 'register'
                      ? 'bg-white text-[#0F2438] shadow-xs dark:bg-[#101F2C] dark:text-white'
                      : 'text-slate-500 hover:text-[#0F2438] dark:text-slate-400',
                  )}
                >
                  Create Account
                </button>
              </div>

              <CardTitle className="text-xl">
                {mode === 'login' && 'Welcome back'}
                {mode === 'register' && 'Create your free account'}
                {mode === 'forgot' && 'Reset your password'}
                {mode === 'recovery' && 'Set a new password'}
              </CardTitle>
              <CardDescription>
                {mode === 'login' && 'Sign in to access your private INR dashboard.'}
                {mode === 'register' && 'Get started with pre-configured income & expense categories.'}
                {mode === 'forgot' &&
                  (backendMode === 'supabase'
                    ? 'Enter your email to receive a secure password reset link.'
                    : 'Request a reset code to update your local account password.')}
                {mode === 'recovery' && 'Choose a strong password for your account.'}
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    {error}
                  </div>
                )}

                {infoMsg && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#087F5B]/30 bg-[#E8F5EF] px-3.5 py-2.5 text-sm text-[#087F5B] dark:border-[#12B886]/30 dark:bg-[#0D2C23] dark:text-[#6EE7B7]"
                  >
                    {infoMsg}
                    {devResetHint && (
                      <p className="mt-1 font-mono text-xs font-bold">
                        Local Dev Reset Code: {devResetHint}
                      </p>
                    )}
                  </div>
                )}

                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-name">Full Name</Label>
                    <Input
                      id="auth-name"
                      placeholder="e.g. Aarav Sharma"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                )}

                {mode !== 'recovery' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-email">Email Address</Label>
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                )}

                {mode !== 'forgot' && mode !== 'recovery' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="auth-password">Password</Label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs font-semibold text-[#087F5B] hover:underline dark:text-[#34D399] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <Input
                      id="auth-password"
                      type="password"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                )}

                {mode === 'register' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="auth-confirm">Confirm Password</Label>
                      <Input
                        id="auth-confirm"
                        type="password"
                        autoComplete="new-password"
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#0B1620]">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Password Requirements
                      </p>
                      <ul className="space-y-1">
                        {checklist.map((item) => (
                          <li
                            key={item.label}
                            className={cn(
                              'flex items-center gap-2 text-xs',
                              item.met ? 'text-[#087F5B] dark:text-[#34D399]' : 'text-slate-500',
                            )}
                          >
                            <Check className={cn('h-3.5 w-3.5', !item.met && 'opacity-30')} />
                            {item.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}

                {mode === 'forgot' && resetRequested && backendMode === 'local-sqlite' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="reset-code">Reset Code</Label>
                      <Input
                        id="reset-code"
                        placeholder="Enter 8-character code"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reset-new-pw">New Password</Label>
                      <Input
                        id="reset-new-pw"
                        type="password"
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                {mode === 'recovery' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="recovery-new-pw">New Password</Label>
                    <Input
                      id="recovery-new-pw"
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === 'login' && 'Sign In'}
                  {mode === 'register' && 'Create Account'}
                  {mode === 'forgot' && (resetRequested ? 'Update Password' : 'Send Reset Instructions')}
                  {mode === 'recovery' && 'Update Password'}
                </Button>

                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full text-center text-xs font-semibold text-slate-500 hover:text-[#0F2438] dark:hover:text-slate-200 cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
