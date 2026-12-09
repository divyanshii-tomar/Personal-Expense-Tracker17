import { createClient } from '@supabase/supabase-js';

function formatInr(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function parseAiJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiJson(prompt, geminiKey) {
  const models = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
  for (const model of models) {
    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      },
    );
    if (aiRes.ok) {
      const payload = await aiRes.json();
      const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return parseAiJson(text);
    }
  }
  return null;
}

function buildBaseline(transactions, monthKey) {
  const current = transactions.filter((t) => String(t.occurred_on).startsWith(monthKey));
  const incomePaise = current.filter((t) => t.type === 'income').reduce((a, t) => a + Number(t.amount_paise), 0);
  const expensePaise = current.filter((t) => t.type === 'expense').reduce((a, t) => a + Number(t.amount_paise), 0);
  const netPaise = incomePaise - expensePaise;

  const byCat = new Map();
  for (const tx of current) {
    if (tx.type === 'expense') {
      byCat.set(tx.category, (byCat.get(tx.category) ?? 0) + Number(tx.amount_paise));
    }
  }
  const sorted = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted[0] ?? null;

  const [yr, mo] = monthKey.split('-').map(Number);
  const prevDate = new Date(yr, mo - 2, 1);
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prev = transactions.filter((t) => String(t.occurred_on).startsWith(prevKey));
  const prevExp = prev.filter((t) => t.type === 'expense').reduce((a, t) => a + Number(t.amount_paise), 0);

  const anomalies = [];
  if (prevExp > 0 && expensePaise > prevExp * 1.25) {
    const pct = Math.round(((expensePaise - prevExp) / prevExp) * 100);
    anomalies.push(`Monthly spending rose by ${pct}% vs ${prevKey} (${formatInr(prevExp)} -> ${formatInr(expensePaise)}).`);
  }

  const suggestions = [];
  if (incomePaise > 0) {
    const rate = Math.round((netPaise / incomePaise) * 100);
    suggestions.push(
      rate < 20
        ? `Current savings rate is ${rate}%. Aim to reserve at least 20% (${formatInr(Math.round(incomePaise * 0.2))}) early in the month.`
        : `Healthy cashflow: retaining ${rate}% of income (${formatInr(netPaise)}) in ${monthKey}.`,
    );
  }
  if (top) {
    const share = expensePaise > 0 ? Math.round((top[1] / expensePaise) * 100) : 0;
    suggestions.push(`${top[0]} is your largest expense at ${formatInr(top[1])} (${share}% of spending).`);
  }
  if (current.length === 0) {
    suggestions.push('Add transactions for this month to unlock personalized spending analysis.');
  }

  const summary =
    current.length === 0
      ? `No transactions recorded for ${monthKey} yet.`
      : `In ${monthKey}, you earned ${formatINR(incomePaise)} and spent ${formatINR(expensePaise)}, resulting in a net balance of ${formatINR(netPaise)}.${top ? ` Top category: ${top[0]} (${formatINR(top[1])}).` : ''}`;

  return {
    mode: 'rule-based',
    providerLabel: 'Rule-Based Analytical Engine (Vercel Serverless)',
    month: monthKey,
    summary,
    highestCategory: top
      ? { category: top[0], amountPaise: top[1], sharePercent: expensePaise > 0 ? Math.round((top[1] / expensePaise) * 100) : 0 }
      : null,
    unusualIncreases: anomalies,
    suggestions,
    metrics: { incomePaise, expensePaise, netPaise, transactionCount: current.length },
  };
}

function formatINR(paise) {
  return formatInr(paise);
}

function answerRuleBased(baseline, question, budgets, goals, subscriptions, monthKey) {
  const lower = String(question || '').toLowerCase();
  let answer = baseline.summary;
  if (lower.includes('budget') || lower.includes('limit') || lower.includes('overspend')) {
    answer =
      budgets.length > 0
        ? `You have ${budgets.length} monthly budget(s) configured for ${monthKey}. ${baseline.highestCategory ? `${baseline.highestCategory.category} is your top expense at ${formatInr(baseline.highestCategory.amountPaise)}.` : ''}`
        : `No budgets are set for ${monthKey} yet. Add category caps in the Budgets tab to enable overspending alerts.`;
  } else if (lower.includes('goal') || lower.includes('save') || lower.includes('saving')) {
    const totalSaved = goals.reduce((a, g) => a + Number(g.saved_paise || 0), 0);
    const totalTarget = goals.reduce((a, g) => a + Number(g.target_paise || 0), 0);
    answer =
      goals.length > 0
        ? `You have ${goals.length} savings goal(s) with ${formatInr(totalSaved)} saved toward ${formatInr(totalTarget)}. Your ${monthKey} net cashflow is ${formatInr(baseline.metrics.netPaise)}.`
        : `Your ${monthKey} net cashflow is ${formatInr(baseline.metrics.netPaise)}. Create a savings goal in the Goals tab to track progress.`;
  } else if (lower.includes('sub') || lower.includes('recur')) {
    const active = subscriptions.filter((s) => s.status === 'active');
    const total = active.reduce((a, s) => a + Number(s.amount_paise || 0), 0);
    answer =
      active.length > 0
        ? `You have ${active.length} active subscription(s) totalling ${formatInr(total)} per billing cycle.`
        : 'No active subscriptions are currently tracked in your Subscriptions manager.';
  }

  return {
    mode: 'rule-based',
    providerLabel: 'Rule-Based Finance Assistant (Vercel Serverless)',
    answer,
    highlights: baseline.suggestions.slice(0, 3),
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(200).json({ ok: true });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    res.status(500).json({ error: 'Supabase environment variables are not configured on server' });
    return;
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userData?.user) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const monthKey =
    typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month)
      ? body.month
      : new Date().toISOString().slice(0, 7);
  const question = typeof body.question === 'string' ? body.question.trim() : '';

  const [txRes, budRes, goalRes, subRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('type, amount_paise, category, occurred_on, note')
      .order('occurred_on', { ascending: false })
      .limit(500),
    supabase.from('budgets').select('category, month_key, limit_paise').eq('month_key', monthKey),
    supabase.from('savings_goals').select('title, target_paise, saved_paise, status'),
    supabase.from('subscriptions').select('name, amount_paise, billing_cycle, status'),
  ]);

  if (txRes.error) {
    res.status(500).json({ error: txRes.error.message });
    return;
  }

  const transactions = txRes.data || [];
  const budgets = budRes.data || [];
  const goals = goalRes.data || [];
  const subscriptions = subRes.data || [];
  const baseline = buildBaseline(transactions, monthKey);
  const geminiKey = process.env.GEMINI_API_KEY;

  if (question) {
    if (geminiKey) {
      try {
        const prompt = `You are a concise Indian personal finance assistant. Answer using ONLY these verified INR metrics:
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Top Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
Active Budgets: ${budgets.length}, Savings Goals: ${goals.length}, Active Subscriptions: ${subscriptions.filter((s) => s.status === 'active').length}.
User Question: ${question.slice(0, 400)}
Return JSON: {"answer": string, "highlights": string[]}`;
        const parsed = await callGeminiJson(prompt, geminiKey);
        if (parsed) {
          res.status(200).json({
            mode: 'ai',
            providerLabel: 'Live Gemini AI Assistant (Server-Side Key)',
            answer: typeof parsed.answer === 'string' ? parsed.answer : baseline.summary,
            highlights: Array.isArray(parsed.highlights) ? parsed.highlights : baseline.suggestions,
          });
          return;
        }
      } catch {
        // fallback below
      }
    }
    res.status(200).json(answerRuleBased(baseline, question, budgets, goals, subscriptions, monthKey));
    return;
  }

  if (geminiKey && transactions.length > 0) {
    try {
      const prompt = `Analyze this monthly INR summary:
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Top Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
Active Budgets: ${budgets.length}, Savings Goals: ${goals.length}, Subscriptions: ${subscriptions.length}
Return JSON: {"summary": string, "suggestions": string[]}`;
      const parsed = await callGeminiJson(prompt, geminiKey);
      if (parsed) {
        res.status(200).json({
          ...baseline,
          mode: 'ai',
          providerLabel: 'Live Gemini AI (Server-Side Key)',
          summary: typeof parsed.summary === 'string' ? parsed.summary : baseline.summary,
          suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : baseline.suggestions,
        });
        return;
      }
    } catch {
      // fallback below
    }
  }

  res.status(200).json(baseline);
}
