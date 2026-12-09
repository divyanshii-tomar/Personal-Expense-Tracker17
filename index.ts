// Supabase Edge Function: expense-insights
// Analyzes authenticated user's transactions from PostgreSQL (respecting RLS via caller JWT).
// Uses Gemini or OpenAI API ONLY if server-side secret is configured; otherwise falls back to a
// clearly labelled deterministic rule-based insights engine.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.50.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TransactionRow {
  type: 'income' | 'expense';
  amount_paise: number;
  category: string;
  occurred_on: string;
  note: string;
}

function parseAiJson(rawText: string) {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

function formatInr(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

function buildRuleBasedInsights(transactions: TransactionRow[], monthKey: string) {
  const currentMonthTx = transactions.filter((t) => t.occurred_on.startsWith(monthKey));
  const incomePaise = currentMonthTx
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount_paise, 0);
  const expensePaise = currentMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount_paise, 0);
  const netPaise = incomePaise - expensePaise;

  const byCategory = new Map<string, number>();
  for (const tx of currentMonthTx) {
    if (tx.type === 'expense') {
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amount_paise);
    }
  }

  const sortedCategories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCategories[0] ?? null;

  // Compare with previous month for unusual spending increases
  const [yr, mo] = monthKey.split('-').map(Number);
  const prevDate = new Date(yr, mo - 2, 1);
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevMonthTx = transactions.filter((t) => t.occurred_on.startsWith(prevKey));
  const prevExpensePaise = prevMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount_paise, 0);

  const anomalies: string[] = [];
  if (prevExpensePaise > 0 && expensePaise > prevExpensePaise * 1.25) {
    const pct = Math.round(((expensePaise - prevExpensePaise) / prevExpensePaise) * 100);
    anomalies.push(
      `Total monthly spending rose by ${pct}% compared to ${prevKey} (${formatInr(prevExpensePaise)} -> ${formatInr(expensePaise)}).`,
    );
  }

  const prevCatMap = new Map<string, number>();
  for (const tx of prevMonthTx) {
    if (tx.type === 'expense') {
      prevCatMap.set(tx.category, (prevCatMap.get(tx.category) ?? 0) + tx.amount_paise);
    }
  }
  for (const [cat, amt] of sortedCategories) {
    const prevAmt = prevCatMap.get(cat) ?? 0;
    if (prevAmt > 0 && amt > prevAmt * 1.35) {
      const pct = Math.round(((amt - prevAmt) / prevAmt) * 100);
      anomalies.push(`${cat} increased by ${pct}% vs last month (${formatInr(prevAmt)} -> ${formatInr(amt)}).`);
    }
  }

  const suggestions: string[] = [];
  if (incomePaise > 0) {
    const savingsRate = Math.round((netPaise / incomePaise) * 100);
    if (savingsRate < 20) {
      suggestions.push(
        `Your current savings rate is ${savingsRate}%. Aim to set aside at least 20% (${formatInr(Math.round(incomePaise * 0.2))}) early in the month.`,
      );
    } else {
      suggestions.push(
        `Strong discipline: you are saving ${savingsRate}% of your income (${formatInr(netPaise)}) this month.`,
      );
    }
  }
  if (topCategory) {
    const share = expensePaise > 0 ? Math.round((topCategory[1] / expensePaise) * 100) : 0;
    suggestions.push(
      `${topCategory[0]} accounts for ${share}% of your spending (${formatInr(topCategory[1])}). Setting a weekly cap for this category can protect your monthly balance.`,
    );
  }
  if (currentMonthTx.length === 0) {
    suggestions.push('Add your first income and expense transactions for this month to unlock tailored budgeting insights.');
  }

  const summary =
    currentMonthTx.length === 0
      ? `No transactions recorded for ${monthKey} yet.`
      : `In ${monthKey}, you recorded ${formatInr(incomePaise)} in income and ${formatInr(expensePaise)} in expenses, leaving a net balance of ${formatInr(netPaise)}.${topCategory ? ` Your highest spending category is ${topCategory[0]} at ${formatInr(topCategory[1])}.` : ''}`;

  return {
    mode: 'rule-based' as const,
    providerLabel: 'Rule-Based Analytical Engine (No External AI API Key Configured)',
    month: monthKey,
    summary,
    highestCategory: topCategory
      ? {
          category: topCategory[0],
          amountPaise: topCategory[1],
          sharePercent: expensePaise > 0 ? Math.round((topCategory[1] / expensePaise) * 100) : 0,
        }
      : null,
    unusualIncreases: anomalies,
    suggestions,
    metrics: {
      incomePaise,
      expensePaise,
      netPaise,
      transactionCount: currentMonthTx.length,
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const monthKey =
      typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month)
        ? body.month
        : new Date().toISOString().slice(0, 7);
    const question = typeof body.question === 'string' ? body.question.trim() : '';

    const { data: transactions, error: dbError } = await supabase
      .from('transactions')
      .select('type, amount_paise, category, occurred_on, note')
      .order('occurred_on', { ascending: false })
      .limit(500);

    if (dbError) {
      throw dbError;
    }

    const baseline = buildRuleBasedInsights((transactions ?? []) as TransactionRow[], monthKey);

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (question) {
      if (geminiKey) {
        const qPrompt = `You are a concise Indian personal finance assistant. Answer using verified INR metrics:
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Top Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
User Question: ${question.slice(0, 400)}

Return JSON with keys: "answer" (2-4 concise sentences in ₹) and "highlights" (array of up to 3 short tips).`;
        const aiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: qPrompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          },
        );
        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            const parsed = parseAiJson(rawText);
            return new Response(
              JSON.stringify({
                mode: 'ai',
                providerLabel: 'Live Gemini AI Assistant (Supabase Edge Function)',
                answer: typeof parsed.answer === 'string' ? parsed.answer : baseline.summary,
                highlights: Array.isArray(parsed.highlights) ? parsed.highlights : baseline.suggestions,
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
          }
        }
      }

      return new Response(
        JSON.stringify({
          mode: 'rule-based',
          providerLabel: 'Rule-Based Finance Assistant (Supabase Edge Function)',
          answer: baseline.summary,
          highlights: baseline.suggestions,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (geminiKey && (transactions?.length ?? 0) > 0) {
      const prompt = `You are a concise Indian personal finance assistant. Analyze this monthly summary (in INR, all facts verified):
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Top Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
Anomalies detected: ${baseline.unusualIncreases.join('; ') || 'None'}

Respond in JSON with keys: "summary" (2 sentences in plain English using ₹), and "suggestions" (array of 3 practical budgeting tips).`;

      const aiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`,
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
        const aiJson = await aiRes.json();
        const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = parseAiJson(rawText);
          return new Response(
            JSON.stringify({
              ...baseline,
              mode: 'ai',
              providerLabel: 'Live Gemini AI (Server-Side Key)',
              summary: typeof parsed.summary === 'string' ? parsed.summary : baseline.summary,
              suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : baseline.suggestions,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
      }
    }

    return new Response(JSON.stringify(baseline), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
