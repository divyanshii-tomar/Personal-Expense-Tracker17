function formatInr(paise) {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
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
    const res = await fetch(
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
    if (res.ok) {
      const payload = await res.json();
      const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return parseAiJson(text);
    }
  }
  return null;
}

export function buildRuleBasedInsights(transactions, monthKey) {
  const currentMonthTx = transactions.filter((t) => String(t.occurred_on).startsWith(monthKey));
  const incomePaise = currentMonthTx
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + Number(t.amount_paise), 0);
  const expensePaise = currentMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + Number(t.amount_paise), 0);
  const netPaise = incomePaise - expensePaise;

  const byCategory = new Map();
  for (const tx of currentMonthTx) {
    if (tx.type === 'expense') {
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + Number(tx.amount_paise));
    }
  }

  const sortedCategories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCategories[0] ?? null;

  const [yr, mo] = monthKey.split('-').map(Number);
  const prevDate = new Date(yr, mo - 2, 1);
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevMonthTx = transactions.filter((t) => String(t.occurred_on).startsWith(prevKey));
  const prevExpensePaise = prevMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + Number(t.amount_paise), 0);

  const anomalies = [];
  if (prevExpensePaise > 0 && expensePaise > prevExpensePaise * 1.25) {
    const pct = Math.round(((expensePaise - prevExpensePaise) / prevExpensePaise) * 100);
    anomalies.push(
      `Total monthly spending increased by ${pct}% compared to ${prevKey} (${formatInr(prevExpensePaise)} -> ${formatInr(expensePaise)}).`,
    );
  }

  const prevCatMap = new Map();
  for (const tx of prevMonthTx) {
    if (tx.type === 'expense') {
      prevCatMap.set(tx.category, (prevCatMap.get(tx.category) ?? 0) + Number(tx.amount_paise));
    }
  }
  for (const [cat, amt] of sortedCategories) {
    const prevAmt = prevCatMap.get(cat) ?? 0;
    if (prevAmt > 0 && amt > prevAmt * 1.35) {
      const pct = Math.round(((amt - prevAmt) / prevAmt) * 100);
      anomalies.push(`${cat} spending rose by ${pct}% vs last month (${formatInr(prevAmt)} -> ${formatInr(amt)}).`);
    }
  }

  const suggestions = [];
  if (incomePaise > 0) {
    const savingsRate = Math.round((netPaise / incomePaise) * 100);
    if (savingsRate < 20) {
      suggestions.push(
        `Your current savings rate is ${savingsRate}%. Consider reserving at least 20% (${formatInr(Math.round(incomePaise * 0.2))}) at the start of the month.`,
      );
    } else {
      suggestions.push(
        `Healthy cashflow: you are retaining ${savingsRate}% of your income (${formatInr(netPaise)}) in ${monthKey}.`,
      );
    }
  } else if (expensePaise > 0) {
    suggestions.push(
      `You have recorded ${formatInr(expensePaise)} in expenses without income entries for ${monthKey}. Log your income sources to track your savings rate accurately.`,
    );
  }

  if (topCategory) {
    const share = expensePaise > 0 ? Math.round((topCategory[1] / expensePaise) * 100) : 0;
    suggestions.push(
      `${topCategory[0]} is your largest expense category at ${formatInr(topCategory[1])} (${share}% of monthly spending). Setting a weekly limit here will have the highest impact.`,
    );
  }

  if (currentMonthTx.length === 0) {
    suggestions.push(
      'Add your income and expense entries for this month to generate personalized category and savings analysis.',
    );
  }

  const summary =
    currentMonthTx.length === 0
      ? `No transactions recorded for ${monthKey} yet.`
      : `In ${monthKey}, you earned ${formatInr(incomePaise)} and spent ${formatInr(expensePaise)}, resulting in a net balance of ${formatInr(netPaise)}.${topCategory ? ` Your highest spending category is ${topCategory[0]} (${formatInr(topCategory[1])}).` : ''}`;

  return {
    mode: 'rule-based',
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

export async function generateInsights(transactions, monthKey) {
  const baseline = buildRuleBasedInsights(transactions, monthKey);
  const geminiKey = process.env.GEMINI_API_KEY;

  if (geminiKey && transactions.length > 0) {
    try {
      const prompt = `You are a concise Indian personal finance assistant. Analyze this verified monthly summary (in INR):
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Top Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
Anomalies detected: ${baseline.unusualIncreases.join('; ') || 'None'}

Respond in JSON with keys: "summary" (2 concise sentences in plain English using ₹), and "suggestions" (array of 3 practical budgeting suggestions).`;

      const parsed = await callGeminiJson(prompt, geminiKey);
      if (parsed) {
        return {
          ...baseline,
          mode: 'ai',
          providerLabel: 'Live Gemini AI (Server-Side API Key)',
          summary: typeof parsed.summary === 'string' ? parsed.summary : baseline.summary,
          suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : baseline.suggestions,
        };
      }
    } catch {
      // Fallback transparently to clearly labelled rule-based insights
    }
  }

  return baseline;
}

export async function answerFinanceQuestion(transactions, monthKey, question, context = {}) {
  const baseline = buildRuleBasedInsights(transactions, monthKey);
  const budgets = Array.isArray(context.budgets) ? context.budgets : [];
  const goals = Array.isArray(context.goals) ? context.goals : [];
  const subscriptions = Array.isArray(context.subscriptions) ? context.subscriptions : [];
  const cleanQuestion = String(question || '').trim().slice(0, 400);

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const prompt = `You are an expert Indian personal finance assistant. Answer the user's question concisely using ONLY these verified INR database facts:
Month: ${monthKey}
Income: ${formatInr(baseline.metrics.incomePaise)}
Expenses: ${formatInr(baseline.metrics.expensePaise)}
Net Balance: ${formatInr(baseline.metrics.netPaise)}
Highest Expense Category: ${baseline.highestCategory ? `${baseline.highestCategory.category} (${formatInr(baseline.highestCategory.amountPaise)})` : 'None'}
Active Budgets Count: ${budgets.length}
Active Savings Goals Count: ${goals.length}
Active Subscriptions Count: ${subscriptions.length}
User Question: ${cleanQuestion}

Respond in JSON with keys: "answer" (clear, helpful 2-4 sentence response in INR ₹) and "highlights" (array of 2-3 short bullet highlights).`;

      const parsed = await callGeminiJson(prompt, geminiKey);
      if (parsed) {
        return {
          mode: 'ai',
          providerLabel: 'Live Gemini AI Assistant (Server-Side Key)',
          answer: typeof parsed.answer === 'string' ? parsed.answer : baseline.summary,
          highlights: Array.isArray(parsed.highlights) ? parsed.highlights : baseline.suggestions.slice(0, 3),
        };
      }
    } catch {
      // Fallback cleanly to deterministic rule-based assistant
    }
  }

  const lower = cleanQuestion.toLowerCase();
  const highlights = [...baseline.suggestions];
  let answer = baseline.summary;

  if (lower.includes('budget') || lower.includes('limit') || lower.includes('overspend')) {
    answer =
      budgets.length > 0
        ? `You currently have ${budgets.length} monthly budget(s) configured for ${monthKey}. ${baseline.highestCategory ? `${baseline.highestCategory.category} is your top expense at ${formatInr(baseline.highestCategory.amountPaise)}.` : ''} Monitor categories crossing 80% of their cap.`
        : `No category budgets are set for ${monthKey} yet. ${baseline.highestCategory ? `Start by capping ${baseline.highestCategory.category} (currently ${formatInr(baseline.highestCategory.amountPaise)})` : 'Create your first budget'} in the Budget Planner.`;
  } else if (lower.includes('goal') || lower.includes('save') || lower.includes('saving')) {
    const totalSaved = goals.reduce((acc, g) => acc + Number(g.saved_paise || 0), 0);
    const totalTarget = goals.reduce((acc, g) => acc + Number(g.target_paise || 0), 0);
    answer =
      goals.length > 0
        ? `You have ${goals.length} savings goal(s) with ${formatInr(totalSaved)} saved toward ${formatInr(totalTarget)}. Your ${monthKey} net cashflow is ${formatInr(baseline.metrics.netPaise)}.`
        : `In ${monthKey}, your net savings is ${formatInr(baseline.metrics.netPaise)}. Create a dedicated savings goal to automatically track progress toward your target.`;
  } else if (lower.includes('sub') || lower.includes('recur')) {
    const activeSubs = subscriptions.filter((s) => s.status === 'active');
    const subTotal = activeSubs.reduce((acc, s) => acc + Number(s.amount_paise || 0), 0);
    answer =
      activeSubs.length > 0
        ? `You have ${activeSubs.length} active subscription(s) totalling ${formatInr(subTotal)} per billing cycle. Reviewing unused plans can boost monthly savings.`
        : 'No active subscriptions are currently tracked. Add your streaming, cloud, or utility plans in the Subscriptions tab.';
  }

  return {
    mode: 'rule-based',
    providerLabel: 'Rule-Based Finance Assistant (No External AI API Key Configured)',
    answer,
    highlights: highlights.slice(0, 3),
  };
}
