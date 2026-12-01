// Budget math — shared by the browser and Netlify functions.
import { NON_EXPENSE, EXPENSE_CATEGORIES } from './categories.js';

export const STATUS_COLORS = {
  green: '#22c55e',
  orange: '#f59e0b',
  red: '#ef4444',
  none: '#64748b',
};

export const STATUS_LABEL = {
  green: 'On track',
  orange: 'Close to limit',
  red: 'Over budget',
  none: 'No budget',
};

/** red = at/over limit, orange = within threshold of limit, green = comfortably under. */
export function getStatus(spent, limit, threshold = 80) {
  if (!limit || limit <= 0) return 'none';
  const pct = (spent / limit) * 100;
  if (pct >= 100) return 'red';
  if (pct >= threshold) return 'orange';
  return 'green';
}

export const isExpense = (t) => !NON_EXPENSE.has(t.category);

/**
 * @param {Array} txs transactions for ONE month
 * @param {Array} budgets [{category, monthly_limit}]
 * @param {number|null} monthlyBudget overall cap (falls back to sum of category limits)
 * @param {number} threshold
 */
export function summarize(txs, budgets, monthlyBudget, threshold = 80) {
  const byCat = {};
  let income = 0;
  for (const t of txs) {
    const amt = Number(t.amount);
    if (t.category === 'Income') { income += -amt; continue; }
    if (!isExpense(t)) continue;
    byCat[t.category] = (byCat[t.category] || 0) + amt; // refunds (negative) net out
  }
  const limits = Object.fromEntries(budgets.map((b) => [b.category, Number(b.monthly_limit)]));
  const cats = new Set([...Object.keys(byCat), ...Object.keys(limits)]);
  const categories = [...cats]
    .filter((c) => EXPENSE_CATEGORIES.includes(c))
    .map((category) => {
      const spent = Math.max(0, round2(byCat[category] || 0));
      const limit = limits[category] || 0;
      return {
        category,
        spent,
        limit,
        remaining: limit ? round2(limit - spent) : null,
        pct: limit ? Math.round((spent / limit) * 100) : null,
        status: getStatus(spent, limit, threshold),
      };
    })
    .sort((a, b) => statusRank(b.status) - statusRank(a.status) || b.spent - a.spent);

  const totalSpent = round2(categories.reduce((s, c) => s + c.spent, 0));
  const categoryLimitSum = round2(categories.reduce((s, c) => s + c.limit, 0));
  const totalLimit = Number(monthlyBudget) > 0 ? Number(monthlyBudget) : categoryLimitSum;
  return {
    totalSpent,
    totalLimit,
    remaining: totalLimit ? round2(totalLimit - totalSpent) : null,
    pct: totalLimit ? Math.round((totalSpent / totalLimit) * 100) : null,
    status: getStatus(totalSpent, totalLimit, threshold),
    income: round2(income),
    categories,
    over: categories.filter((c) => c.status === 'red'),
    close: categories.filter((c) => c.status === 'orange'),
  };
}

const statusRank = (s) => ({ red: 3, orange: 2, green: 1, none: 0 }[s]);
export const round2 = (n) => Math.round(n * 100) / 100;

export const fmt = (n, opts = {}) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: opts.cents === false ? 0 : 2 }).format(Number(n) || 0);

// ---------- Dates ----------
export const todayIn = (tz = 'America/New_York', d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export const monthOf = (dateStr) => dateStr.slice(0, 7);
export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const shiftMonth = (ym, delta) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const monthLabel = (ym, short = false) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: short ? undefined : 'numeric' });
};

/** Is a notification due, given the user's frequency and last send time? */
export function isNotificationDue(frequency, lastNotifiedAt, now = new Date()) {
  if (!frequency || frequency === 'off') return false;
  if (!lastNotifiedAt) return true;
  const hours = (now - new Date(lastNotifiedAt)) / 36e5;
  const slack = 2; // cron jitter tolerance
  const need = { daily: 24, every_other_day: 48, weekly: 168 }[frequency];
  return hours >= need - slack;
}
