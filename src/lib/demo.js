// Generates a realistic demo bank so the app works before Plaid keys are set.
import { supabase } from './supabase.js';

const RECURRING = [
  { day: 1, name: 'Maple Court Apartments', category: 'Housing', amount: 1450 },
  { day: 3, name: 'DTE Energy', category: 'Utilities', amount: [85, 140] },
  { day: 5, name: 'Comcast Xfinity', category: 'Utilities', amount: 79.99 },
  { day: 8, name: 'Netflix', category: 'Subscriptions', amount: 15.49 },
  { day: 12, name: 'Spotify', category: 'Subscriptions', amount: 11.99 },
  { day: 15, name: 'Ford Credit', category: 'Loans', amount: 389 },
  { day: 20, name: 'T-Mobile', category: 'Utilities', amount: 70 },
  { day: 1, name: 'Payroll Deposit', category: 'Income', amount: -2650 },
  { day: 15, name: 'Payroll Deposit', category: 'Income', amount: -2650 },
];
const RANDOM = [
  { names: ['Kroger', 'Meijer', 'Aldi', 'Costco'], category: 'Groceries', range: [25, 160], perWeek: 2 },
  { names: ['Chipotle', 'Starbucks', 'Shawarma Palace', 'Panera Bread', 'Local Pizza Co'], category: 'Dining', range: [8, 55], perWeek: 3 },
  { names: ['Shell', 'Speedway', 'Uber', 'BP'], category: 'Transportation', range: [12, 60], perWeek: 1.5 },
  { names: ['Amazon', 'Target', 'Walmart', 'Nike'], category: 'Shopping', range: [15, 140], perWeek: 1.2 },
  { names: ['AMC Theatres', 'Steam', 'Dave & Buster\'s'], category: 'Entertainment', range: [10, 60], perWeek: 0.5 },
  { names: ['CVS Pharmacy', 'Walgreens'], category: 'Health', range: [8, 45], perWeek: 0.4 },
  { names: ['Great Clips', 'Sephora'], category: 'Personal Care', range: [18, 50], perWeek: 0.25 },
];

const rand = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
const iso = (d) => d.toISOString().slice(0, 10);

export async function createDemoBank(userId) {
  const { data: acct, error } = await supabase.from('accounts').insert({
    user_id: userId, name: 'Demo Checking', mask: '4242', type: 'depository', subtype: 'checking',
    institution_name: 'Demo Bank', current_balance: 3842.17, available_balance: 3842.17, is_demo: true,
  }).select().single();
  if (error) throw error;

  const txs = [];
  const today = new Date();
  const start = new Date(today); start.setDate(start.getDate() - 120);
  for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    for (const r of RECURRING) {
      if (d.getDate() === r.day) {
        const amount = Array.isArray(r.amount) ? rand(...r.amount) : r.amount;
        txs.push({ name: r.name, merchant_name: r.name, category: r.category, amount, date: iso(d) });
      }
    }
    for (const r of RANDOM) {
      if (Math.random() < r.perWeek / 7) {
        const name = r.names[Math.floor(Math.random() * r.names.length)];
        txs.push({ name, merchant_name: name, category: r.category, amount: rand(...r.range), date: iso(d) });
      }
    }
  }
  const rows = txs.map((t) => ({ ...t, user_id: userId, account_id: acct.id }));
  const { error: e2 } = await supabase.from('transactions').insert(rows);
  if (e2) throw e2;
  return rows.length;
}
