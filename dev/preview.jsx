// Dev-only: renders the app with fake data (no Supabase) for visual checks.
import ReactDOM from 'react-dom/client';
import { useState } from 'react';
import { Ctx } from '../src/DataContext.jsx';
import { Shell } from '../src/App.jsx';
import '../src/styles.css';

const cats = { Groceries: [40, 140, 9], Dining: [10, 60, 14], Transportation: [15, 60, 6], Shopping: [20, 150, 6], Entertainment: [10, 50, 3], Health: [8, 40, 2] };
const tx = []; let id = 0;
const today = new Date('2026-11-24');
for (let m = 0; m < 5; m++) {
  const d0 = new Date(today.getFullYear(), today.getMonth() - m, 1);
  const ym = d0.toISOString().slice(0, 7);
  const lastDay = m === 0 ? 24 : 28;
  tx.push({ id: id++, name: 'Maple Court Apartments', category: 'Housing', amount: 1450, date: `${ym}-01` });
  tx.push({ id: id++, name: 'DTE Energy', category: 'Utilities', amount: 112, date: `${ym}-03` });
  tx.push({ id: id++, name: 'Netflix', category: 'Subscriptions', amount: 15.49, date: `${ym}-08` });
  tx.push({ id: id++, name: 'Payroll', category: 'Income', amount: -2650, date: `${ym}-01` });
  for (const [c, [a, b, n]] of Object.entries(cats)) for (let i = 0; i < n; i++) {
    const day = String(1 + ((i * 7 + c.length) % lastDay)).padStart(2, '0');
    tx.push({ id: id++, name: `${c} Store`, merchant_name: `${c} Store`, category: c, amount: +(a + ((i * 37) % (b - a))).toFixed(2), date: `${ym}-${day}`, account_id: 'a1' });
  }
}
tx.sort((a, b) => b.date.localeCompare(a.date));
const budgets = [['Housing', 1500], ['Utilities', 250], ['Groceries', 500], ['Dining', 300], ['Transportation', 250], ['Shopping', 300], ['Entertainment', 150], ['Subscriptions', 40], ['Health', 100]].map(([category, monthly_limit]) => ({ category, monthly_limit }));

function Root() {
  const [month, setMonth] = useState('2026-11');
  const v = { user: { id: 'u', email: 'ahmed@example.com' }, tz: 'America/New_York', month, setMonth,
    profile: { monthly_budget: 3400, warn_threshold: 80, notify_frequency: 'every_other_day', notify_email: true, email: 'ahmed@example.com' },
    accounts: [{ id: 'a1', name: 'Checking', mask: '4242', institution_name: 'Chase', current_balance: 3842.17, subtype: 'checking' }],
    transactions: tx, budgets, notifications: [{ id: 1, title: '🟠 $2,914 of $3,400 spent (86%)', body: 'Over: Dining $333/$300 · Close: Shopping 92%', level: 'orange', created_at: new Date().toISOString() }],
    setTransactions() {}, setBudgets() {}, setNotifications() {}, loading: false, reload() {}, updateProfile() {}, toast: null, notify() {}, threshold: 80 };
  return <Ctx.Provider value={v}><Shell /></Ctx.Provider>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
