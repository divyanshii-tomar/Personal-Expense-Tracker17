import { useState, type FormEvent } from 'react';
import {
  PiggyBank,
  Plus,
  Trash2,
  Trophy,
  CheckCircle2,
  Loader2,
  Flame,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { formatINR, rupeesToPaise } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/utils';
import type {
  SavingsChallenge,
  SavingsChallengeInput,
  SavingsGoal,
  SavingsGoalInput,
} from '@/types/finance';

interface GoalsPageProps {
  goals: SavingsGoal[];
  challenges: SavingsChallenge[];
  onCreateGoal: (input: SavingsGoalInput) => Promise<void>;
  onUpdateGoal: (id: string, patch: Partial<SavingsGoalInput>) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
  onCreateChallenge: (input: SavingsChallengeInput) => Promise<void>;
  onUpdateChallenge: (id: string, patch: Partial<SavingsChallengeInput>) => Promise<void>;
  onDeleteChallenge: (id: string) => Promise<void>;
}

export function GoalsPage({
  goals,
  challenges,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
  onCreateChallenge,
  onUpdateChallenge,
  onDeleteChallenge,
}: GoalsPageProps) {
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialSaved, setInitialSaved] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [goalCategory, setGoalCategory] = useState('Emergency Fund');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);

  const [challengeTitle, setChallengeTitle] = useState('');
  const [weeklyAmount, setWeeklyAmount] = useState('');
  const [totalWeeks, setTotalWeeks] = useState('4');
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [savingChallenge, setSavingChallenge] = useState(false);

  const handleGoalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGoalError(null);
    let targetPaise: number;
    let savedPaise = 0;
    try {
      targetPaise = rupeesToPaise(targetAmount);
      if (initialSaved.trim() && Number(initialSaved) > 0) {
        savedPaise = rupeesToPaise(initialSaved);
      }
    } catch (err) {
      setGoalError(err instanceof Error ? err.message : 'Enter valid INR amounts');
      return;
    }
    setSavingGoal(true);
    try {
      await onCreateGoal({
        title: title.trim(),
        target_paise: targetPaise,
        saved_paise: savedPaise,
        target_date: targetDate || null,
        category: goalCategory.trim() || 'General',
      });
      setTitle('');
      setTargetAmount('');
      setInitialSaved('0');
      setTargetDate('');
    } catch (err) {
      setGoalError(err instanceof Error ? err.message : 'Could not create savings goal');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleChallengeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setChallengeError(null);
    let targetWeeklyPaise: number;
    try {
      targetWeeklyPaise = rupeesToPaise(weeklyAmount);
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : 'Enter a valid weekly INR amount');
      return;
    }
    const weeks = Math.min(52, Math.max(1, Number(totalWeeks) || 4));
    setSavingChallenge(true);
    try {
      await onCreateChallenge({
        title: challengeTitle.trim(),
        target_weekly_paise: targetWeeklyPaise,
        total_weeks: weeks,
      });
      setChallengeTitle('');
      setWeeklyAmount('');
      setTotalWeeks('4');
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : 'Could not create challenge');
    } finally {
      setSavingChallenge(false);
    }
  };

  const handleContributeGoal = async (goal: SavingsGoal, addPaise: number) => {
    const nextSaved = Math.min(goal.target_paise, goal.saved_paise + addPaise);
    await onUpdateGoal(goal.id, {
      saved_paise: nextSaved,
      status: nextSaved >= goal.target_paise ? 'completed' : 'active',
    });
  };

  const handleCheckInChallenge = async (ch: SavingsChallenge) => {
    if (ch.completed_weeks >= ch.total_weeks) return;
    const nextWeeks = ch.completed_weeks + 1;
    const nextSaved = ch.saved_paise + ch.target_weekly_paise;
    await onUpdateChallenge(ch.id, {
      completed_weeks: nextWeeks,
      saved_paise: nextSaved,
      status: nextWeeks >= ch.total_weeks ? 'completed' : 'active',
    });
  };

  return (
    <div className="animate-fade-up space-y-8">
      {/* Savings Goals Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <PiggyBank className="h-5 w-5 text-[#087F5B] dark:text-[#34D399]" />
              <CardTitle>New Savings Goal</CardTitle>
            </div>
            <CardDescription>Track targets for gadgets, emergencies, or tuition</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGoalSubmit} className="space-y-3.5">
              {goalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {goalError}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="goal-title">Goal Name</Label>
                <Input
                  id="goal-title"
                  placeholder="e.g. Emergency Fund"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="goal-target">Target (INR)</Label>
                  <Input
                    id="goal-target"
                    type="number"
                    min="1"
                    placeholder="5000"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="goal-saved">Saved (INR)</Label>
                  <Input
                    id="goal-saved"
                    type="number"
                    min="0"
                    value={initialSaved}
                    onChange={(e) => setInitialSaved(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="goal-cat">Category</Label>
                  <Input
                    id="goal-cat"
                    value={goalCategory}
                    onChange={(e) => setGoalCategory(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="goal-date">Target Date</Label>
                  <Input
                    id="goal-date"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={savingGoal}>
                {savingGoal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create Savings Goal
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Your Savings Goals</CardTitle>
            <CardDescription>Add quick INR deposits to watch your progress climb</CardDescription>
          </CardHeader>
          <CardContent>
            {goals.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
                <PiggyBank className="h-8 w-8 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold">No savings goals yet</p>
                <p className="mt-1 text-xs text-slate-500">Create your first INR savings target on the left.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {goals.map((g) => {
                  const pct = Math.min(100, Math.round((g.saved_paise / Math.max(1, g.target_paise)) * 100));
                  const completed = g.status === 'completed' || g.saved_paise >= g.target_paise;
                  return (
                    <div
                      key={g.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-[#0B1620]/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-bold">{g.title}</h3>
                            <Badge variant={completed ? 'default' : 'lavender'}>
                              {completed ? 'Completed' : `${pct}%`}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {g.category}
                            {g.target_date ? ` • Due ${formatDisplayDate(g.target_date)}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(g.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-[#E04F5F] cursor-pointer"
                          aria-label={`Delete goal ${g.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <p className="mt-3 text-sm font-bold">
                        {formatINR(g.saved_paise)}{' '}
                        <span className="font-normal text-slate-500">of {formatINR(g.target_paise)}</span>
                      </p>

                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#087F5B] via-[#10B981] to-violet-500 transition-all duration-300"
                          style={{ width: `${Math.max(pct, 3)}%` }}
                        />
                      </div>

                      {!completed && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {[10000, 50000].map((amt) => (
                            <Button
                              key={amt}
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleContributeGoal(g, amt)}
                            >
                              + {formatINR(amt)}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Savings Challenges Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-violet-600 dark:text-violet-300" />
              <CardTitle>Weekly Savings Challenge</CardTitle>
            </div>
            <CardDescription>Build consistent saving habits week by week</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChallengeSubmit} className="space-y-3.5">
              {challengeError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {challengeError}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="ch-title">Challenge Title</Label>
                <Input
                  id="ch-title"
                  placeholder="e.g. Skip Takeout Challenge"
                  value={challengeTitle}
                  onChange={(e) => setChallengeTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ch-weekly">Weekly Target (INR)</Label>
                  <Input
                    id="ch-weekly"
                    type="number"
                    min="1"
                    placeholder="250"
                    value={weeklyAmount}
                    onChange={(e) => setWeeklyAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ch-weeks">Weeks</Label>
                  <Input
                    id="ch-weeks"
                    type="number"
                    min="1"
                    max="52"
                    value={totalWeeks}
                    onChange={(e) => setTotalWeeks(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" variant="lavender" className="w-full" disabled={savingChallenge}>
                {savingChallenge ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
                Start Weekly Challenge
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Active Weekly Challenges</CardTitle>
            <CardDescription>Check in each week to grow your challenge streak</CardDescription>
          </CardHeader>
          <CardContent>
            {challenges.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                <Trophy className="h-8 w-8 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold">No weekly challenges yet</p>
                <p className="mt-1 text-xs text-slate-500">Start a 4-week ₹250/week challenge to save ₹1,000 effortlessly.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {challenges.map((ch) => {
                  const pct = Math.min(100, Math.round((ch.completed_weeks / Math.max(1, ch.total_weeks)) * 100));
                  const done = ch.completed_weeks >= ch.total_weeks || ch.status === 'completed';
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl border border-violet-200/70 bg-gradient-to-br from-violet-50/50 to-white p-4 dark:border-violet-900/40 dark:from-violet-950/25 dark:to-[#0B1620]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-bold">{ch.title}</h3>
                            <Badge variant={done ? 'default' : 'lavender'}>
                              {ch.completed_weeks}/{ch.total_weeks} wks
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatINR(ch.target_weekly_paise)}/week • Total saved: <strong>{formatINR(ch.saved_paise)}</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteChallenge(ch.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-[#E04F5F] cursor-pointer"
                          aria-label={`Delete challenge ${ch.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-600 to-emerald-500 transition-all"
                          style={{ width: `${Math.max(pct, 3)}%` }}
                        />
                      </div>
                      <div className="mt-3">
                        {done ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087F5B] dark:text-[#34D399]">
                            <CheckCircle2 className="h-4 w-4" />
                            Challenge Completed!
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => handleCheckInChallenge(ch)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete Week (+{formatINR(ch.target_weekly_paise)})
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
