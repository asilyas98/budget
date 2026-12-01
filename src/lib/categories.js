// Shared by the browser and Netlify functions.

export const CATEGORIES = [
  { name: 'Housing', icon: '🏠' },
  { name: 'Utilities', icon: '💡' },
  { name: 'Groceries', icon: '🛒' },
  { name: 'Dining', icon: '🍔' },
  { name: 'Transportation', icon: '🚗' },
  { name: 'Shopping', icon: '🛍️' },
  { name: 'Entertainment', icon: '🎬' },
  { name: 'Subscriptions', icon: '🔁' },
  { name: 'Health', icon: '🩺' },
  { name: 'Personal Care', icon: '💈' },
  { name: 'Education', icon: '📚' },
  { name: 'Travel', icon: '✈️' },
  { name: 'Gifts & Donations', icon: '🎁' },
  { name: 'Loans', icon: '🏦' },
  { name: 'Fees', icon: '🧾' },
  { name: 'Other', icon: '📦' },
  // Not counted as spending:
  { name: 'Income', icon: '💰', nonExpense: true },
  { name: 'Transfer', icon: '🔄', nonExpense: true },
];

export const NON_EXPENSE = new Set(CATEGORIES.filter((c) => c.nonExpense).map((c) => c.name));
export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => !c.nonExpense).map((c) => c.name);
export const ALL_CATEGORIES = CATEGORIES.map((c) => c.name);
export const iconFor = (name) => CATEGORIES.find((c) => c.name === name)?.icon || '📦';

export const merchantKey = (s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');

const SUBSCRIPTION_HINTS = ['netflix', 'spotify', 'hulu', 'disney', 'apple.com/bill', 'youtube premium', 'amazon prime', 'icloud', 'adobe', 'openai', 'anthropic', 'patreon', 'max.com', 'paramount'];

/**
 * Map Plaid's personal_finance_category (+ merchant name) to an app category.
 * @param {{primary?: string, detailed?: string}|null} pfc
 * @param {string} merchant
 */
export function categorizePlaid(pfc, merchant = '') {
  const m = merchantKey(merchant);
  if (SUBSCRIPTION_HINTS.some((h) => m.includes(h))) return 'Subscriptions';
  const primary = pfc?.primary || '';
  const detailed = pfc?.detailed || '';
  switch (primary) {
    case 'INCOME': return 'Income';
    case 'TRANSFER_IN':
    case 'TRANSFER_OUT': return 'Transfer';
    case 'LOAN_PAYMENTS':
      return detailed.includes('CREDIT_CARD_PAYMENT') ? 'Transfer' : 'Loans';
    case 'BANK_FEES': return 'Fees';
    case 'ENTERTAINMENT': return 'Entertainment';
    case 'FOOD_AND_DRINK':
      return detailed.includes('GROCERIES') ? 'Groceries' : 'Dining';
    case 'GENERAL_MERCHANDISE': return 'Shopping';
    case 'HOME_IMPROVEMENT': return 'Housing';
    case 'MEDICAL': return 'Health';
    case 'PERSONAL_CARE': return 'Personal Care';
    case 'GENERAL_SERVICES':
      if (detailed.includes('EDUCATION')) return 'Education';
      if (detailed.includes('INSURANCE')) return 'Housing';
      if (detailed.includes('AUTOMOTIVE')) return 'Transportation';
      return 'Other';
    case 'GOVERNMENT_AND_NON_PROFIT':
      return detailed.includes('DONATIONS') ? 'Gifts & Donations' : 'Fees';
    case 'TRANSPORTATION': return 'Transportation';
    case 'TRAVEL': return 'Travel';
    case 'RENT_AND_UTILITIES':
      return detailed.includes('RENT') ? 'Housing' : 'Utilities';
    default: return 'Other';
  }
}
