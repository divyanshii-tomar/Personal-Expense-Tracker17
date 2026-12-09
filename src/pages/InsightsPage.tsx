import { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Lightbulb,
  TrendingUp,
  Bot,
  Cpu,
  AlertCircle,
  CheckCircle2,
  Send,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { askFinanceAssistant, fetchExpenseInsights } from '@/services/api';
import { formatINR } from '@/lib/currency';
import { formatMonthLabel, getCurrentMonthKey } from '@/lib/utils';
import type { AssistantReply, InsightsReport, Transaction } from '@/types/finance';

interface InsightsPageProps {
  transactions: Transaction[];
}

export function InsightsPage({ transactions }: InsightsPageProps) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [report, setReport] = useState<InsightsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [assistantReply, setAssistantReply] = useState<AssistantReply | null>(null);

  const handleAskAssistant = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q) return;
    if (!promptText) setQuestion(q);
    setAsking(true);
    try {
      const reply = await askFinanceAssistant(q, selectedMonth);
      setAssistantReply(reply);
    } catch (err) {
      setAssistantReply({
        mode: 'rule-based',
        providerLabel: 'Assistant Error',
        answer: err instanceof Error ? err.message : 'Unable to answer right now.',
        highlights: [],
      });
    } finally {
      setAsking(false);
    }
  };

  const loadInsights = useCallback(async (month: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchExpenseInsights(month);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate insights');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInsights(selectedMonth);
  }, [selectedMonth, transactions.length, loadInsights]);

  return (
    <div className="animate-fade-up space-y-6">
      {/* Premium AI Assistant Header */}
      <Card className="relative overflow-hidden border-violet-200/80 bg-gradient-to-r from-[#E8F5EF]/80 via-white to-violet-50/90 dark:border-violet-900/50 dark:from-[#0D2C23]/70 dark:via-[#0F1E2B] dark:to-violet-950/50">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-violet-400/15 blur-2xl" />
        <CardContent className="relative flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087F5B] to-violet-600 text-white shadow-md">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                  AI Financial Assistant
                </span>
                {report && (
                  <Badge variant={report.mode === 'ai' ? 'default' : 'lavender'}>
                    {report.mode === 'ai' ? <Bot className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
                    {report.mode === 'ai' ? 'Live AI Mode' : 'Rule-Based Demo Mode'}
                  </Badge>
                )}
              </div>
              <h2 className="font-display text-xl font-extrabold">
                {formatMonthLabel(selectedMonth)} Financial Analysis
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
                {report?.providerLabel ??
                  'Analyzes your database records for spending patterns, top categories, and budgeting tips.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/85 p-2 shadow-2xs dark:border-slate-800 dark:bg-[#0B1620]/80">
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthKey())}
              className="w-44 border-0 bg-transparent shadow-none focus:ring-0"
              aria-label="Select month for insights"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadInsights(selectedMonth)}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Transparent Mode Disclosure */}
      {report && report.mode === 'rule-based' && (
        <div className="flex items-start gap-3 rounded-2xl border border-violet-200/80 bg-gradient-to-r from-violet-50/90 to-amber-50/70 p-4 text-xs text-slate-800 dark:border-violet-900/50 dark:from-violet-950/40 dark:to-amber-950/25 dark:text-slate-200 sm:text-sm">
          <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" />
          <div>
            <p className="font-bold">Rule-Based Demonstration Mode Active</p>
            <p className="mt-0.5 opacity-90">
              No external AI API key is configured on the server. All insights, anomaly checks,
              and budgeting suggestions below are computed transparently from your real database
              records using our server-side deterministic rules engine.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Skeleton className="h-48 w-full rounded-2xl" />
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
        </div>
      ) : error ? (
        <Card className="border-rose-200 dark:border-rose-900/60">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <AlertCircle className="h-10 w-10 text-[#E04F5F]" />
            <h3 className="mt-3 font-display text-lg font-bold">Could not load insights</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{error}</p>
            <Button onClick={() => loadInsights(selectedMonth)} variant="outline" className="mt-4">
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : report ? (
        <>
          {/* Natural Language Summary */}
          <Card className="border-emerald-200/70 dark:border-emerald-800/40">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Natural-Language Summary</CardTitle>
                <CardDescription>
                  Generated for {formatMonthLabel(report.month)} ({report.metrics.transactionCount}{' '}
                  transaction{report.metrics.transactionCount === 1 ? '' : 's'})
                </CardDescription>
              </div>
              <Badge variant="default">Verified Ledger</Badge>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-2xl border border-emerald-200/60 bg-gradient-to-r from-[#E8F5EF]/60 via-white to-violet-50/50 p-4 dark:border-emerald-900/40 dark:from-[#0D2C23]/40 dark:via-[#0B1620] dark:to-violet-950/30">
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 sm:text-base">
                  {report.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B1620]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Month Income
                  </span>
                  <p className="mt-1 font-display text-xl font-extrabold text-[#087F5B] dark:text-[#34D399]">
                    {formatINR(report.metrics.incomePaise)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B1620]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Month Expenses
                  </span>
                  <p className="mt-1 font-display text-xl font-extrabold text-[#E04F5F] dark:text-rose-400">
                    {formatINR(report.metrics.expensePaise)}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-[#E8F5EF]/80 to-violet-50/70 p-4 dark:border-emerald-900/40 dark:from-[#0D2C23]/60 dark:to-violet-950/30">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Net Balance
                  </span>
                  <p className="mt-1 font-display text-xl font-extrabold">
                    {formatINR(report.metrics.netPaise)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Highest Spending Category */}
            <Card className="hover:-translate-y-0.5">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8F5EF] text-[#087F5B] dark:bg-[#0D2C23] dark:text-[#34D399]">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>Highest Spending Category</CardTitle>
                    <CardDescription>Primary driver of your monthly outflow</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {report.highestCategory ? (
                  <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-[#E8F5EF]/80 via-white to-violet-50/60 p-5 dark:border-emerald-800/40 dark:from-[#0D2C23]/70 dark:via-[#0B1620] dark:to-violet-950/30">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-extrabold">
                        {report.highestCategory.category}
                      </span>
                      <Badge variant="default">{report.highestCategory.sharePercent}% of spend</Badge>
                    </div>
                    <p className="mt-2 font-display text-3xl font-extrabold text-[#087F5B] dark:text-[#34D399]">
                      {formatINR(report.highestCategory.amountPaise)}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No expense entries recorded for {formatMonthLabel(report.month)}.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Unusual Spending Increases */}
            <Card className="hover:-translate-y-0.5">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-[#D9A441] dark:bg-amber-950/60">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>Unusual Spending Increases</CardTitle>
                    <CardDescription>
                      Month-over-month spike detection (&gt;25% total or &gt;35% category)
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {report.unusualIncreases.length === 0 ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/70 bg-[#E8F5EF]/50 p-4 text-sm text-slate-700 dark:border-emerald-900/40 dark:bg-[#0D2C23]/40 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#087F5B] dark:text-[#34D399]" />
                    <p>
                      No unusual spending spikes detected compared to the previous month. Your spending pace looks steady.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {report.unusualIncreases.map((item) => (
                      <li
                        key={item}
                        className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Interactive AI Finance Assistant */}
          <Card className="border-violet-200/75 dark:border-violet-900/50">
            <CardHeader>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#087F5B] to-violet-600 text-white">
                  <Bot className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle>Ask AI Finance Assistant</CardTitle>
                  <CardDescription>
                    Ask questions about your {formatMonthLabel(selectedMonth)} spending, budgets, goals, or subscriptions
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  'How can I save more this month?',
                  'Am I overspending in any budget category?',
                  'Summarize my savings goals & subscriptions',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setQuestion(chip);
                      handleAskAssistant(chip);
                    }}
                    className="rounded-full border border-violet-200 bg-violet-50/70 px-3 py-1 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAssistant();
                }}
                className="flex gap-2"
              >
                <Input
                  placeholder="Ask e.g. Where did most of my money go this month?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  aria-label="Ask AI Finance Assistant"
                />
                <Button type="submit" disabled={asking || !question.trim()}>
                  {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Ask
                </Button>
              </form>

              {assistantReply && (
                <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-[#E8F5EF]/60 via-white to-violet-50/60 p-4 dark:border-emerald-900/40 dark:from-[#0D2C23]/50 dark:via-[#0B1620] dark:to-violet-950/30">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge variant={assistantReply.mode === 'ai' ? 'default' : 'lavender'}>
                      {assistantReply.providerLabel}
                    </Badge>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {assistantReply.answer}
                  </p>
                  {assistantReply.highlights.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {assistantReply.highlights.map((h) => (
                        <li key={h}>• {h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Budgeting Suggestions */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
                  <Lightbulb className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle>Budgeting Recommendations</CardTitle>
                  <CardDescription>Actionable steps tailored to your current INR ledger</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {report.suggestions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Add more transactions to receive personalized budgeting suggestions.
                </p>
              ) : (
                <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {report.suggestions.map((tip) => (
                    <li
                      key={tip}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-violet-50/30 p-4 text-sm transition-colors hover:border-violet-200 dark:border-slate-800 dark:from-[#0B1620] dark:to-violet-950/20"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F5EF] to-violet-100 text-[#087F5B] dark:from-[#0D2C23] dark:to-violet-950/60 dark:text-[#34D399]">
                        <Lightbulb className="h-3.5 w-3.5" />
                      </span>
                      <span className="leading-relaxed text-slate-700 dark:text-slate-200">{tip}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
