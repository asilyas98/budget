import { useMemo, useState } from 'react';
import { useData } from '../DataContext.jsx';
import { supabase } from '../lib/supabase.js';
import { ALL_CATEGORIES, iconFor, merchantKey, NON_EXPENSE } from '../lib/categories.js';
import { fmt, summarize, STATUS_COLORS, todayIn } from '../lib/budget.js';
import { Dot } from '../components/ui.jsx';

export default function Transactions() {
  const { month, transactions, setTransactions, accounts, budgets, profile, threshold, user, notify, tz } = useData();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [acct, setAcct] = useState('all');
  const [showIncome, setShowIncome] = useState(false);
  const [pendingRule, setPendingRule] = useState(null);
  const [adding, setAdding] = useState(false);

  const monthTx = useMemo(() => transactions.filter((t) => t.date.startsWith(month)), [transactions, month]);
  const s = useMemo(() => summarize(monthTx, budgets, profile?.monthly_budget, threshold), [monthTx, budgets, profile, threshold]);
  const statusOf = (c) => s.categories.find((x) => x.category === c)?.status;
  const acctName = Object.fromEntries(accounts.map((a) => [a.id, `${a.institution_name || ''} ${a.name}${a.mask ? ` ••${a.mask}` : ''}`.trim()]));

  const rows = monthTx.filter((t) =>
    (showIncome || !NON_EXPENSE.has(t.category)) &&
    (cat === 'all' || t.category === cat) &&
    (acct === 'all' || t.account_id === acct || (acct === 'cash' && !t.account_id)) &&
    (!q || `${t.name} ${t.merchant_name}`.toLowerCase().includes(q.toLowerCase()))
  );
  const total = rows.filter((t) => !NON_EXPENSE.has(t.category)).reduce((a, t) => a + Number(t.amount), 0);

  const changeCategory = async (t, category) => {
    setTransactions((ts) => ts.map((x) => (x.id === t.id ? { ...x, category, is_manual_category: true } : x)));
    const { error } = await supabase.from('transactions').update({ category, is_manual_category: true }).eq('id', t.id);
    if (error) return notify(error.message, 'error');
    const merchant = t.merchant_name || t.name;
    const others = transactions.filter((x) => x.id !== t.id && merchantKey(x.merchant_name || x.name) === merchantKey(merchant) && x.category !== category);
    setPendingRule({ merchant, category, count: others.length });
  };

  const applyRule = async () => {
    const { merchant, category } = pendingRule;
    const key = merchantKey(merchant);
    await supabase.from('category_rules').upsert({ user_id: user.id, merchant: key, category });
    const ids = transactions.filter((x) => merchantKey(x.merchant_name || x.name) === key).map((x) => x.id);
    for (let i = 0; i < ids.length; i += 200) {
      await supabase.from('transactions').update({ category, is_manual_category: true }).in('id', ids.slice(i, i + 200));
    }
    setTransactions((ts) => ts.map((x) => (ids.includes(x.id) ? { ...x, category, is_manual_category: true } : x)));
    notify(`All "${merchant}" transactions are now ${category} — future ones too.`);
    setPendingRule(null);
  };

  const remove = async (t) => {
    if (!confirm(`Delete "${t.name}"?`)) return;
    await supabase.from('transactions').delete().eq('id', t.id);
    setTransactions((ts) => ts.filter((x) => x.id !== t.id));
  };

  return (
    <div className="stack">
      {/* Category chips: quick filter + status */}
      <div className="chips">
        <button className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All <b>{fmt(s.totalSpent, { cents: false })}</b></button>
        {s.categories.filter((c) => c.spent > 0).map((c) => (
          <button key={c.category} className={`chip ${cat === c.category ? 'on' : ''}`} onClick={() => setCat(c.category)}
            style={{ '--c': STATUS_COLORS[c.status] }}>
            <Dot status={c.status} />{iconFor(c.category)} {c.category} <b>{fmt(c.spent, { cents: false })}</b>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="toolbar">
          <input className="grow" placeholder="Search merchant…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={acct} onChange={(e) => setAcct(e.target.value)}>
            <option value="all">All accounts</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{acctName[a.id]}</option>)}
            <option value="cash">Cash / manual</option>
          </select>
          <label className="check"><input type="checkbox" checked={showIncome} onChange={(e) => setShowIncome(e.target.checked)} /> Show income & transfers</label>
          <button className="btn" onClick={() => setAdding((a) => !a)}>+ Add expense</button>
        </div>

        {adding && <AddExpense onDone={(t) => { if (t) setTransactions((ts) => [t, ...ts]); setAdding(false); }} userId={user.id} today={todayIn(tz)} notify={notify} />}

        {pendingRule && pendingRule.count >= 0 && (
          <div className="alert info rule">
            <span>Always put <b>{pendingRule.merchant}</b> in <b>{pendingRule.category}</b>?{pendingRule.count > 0 && ` (updates ${pendingRule.count} other transaction${pendingRule.count > 1 ? 's' : ''})`}</span>
            <span><button className="btn small primary" onClick={applyRule}>Yes, always</button> <button className="btn small" onClick={() => setPendingRule(null)}>Just this one</button></span>
          </div>
        )}

        <div className="tx-summary muted">{rows.length} transactions · <b className="text">{fmt(total)}</b> in expenses</div>

        <div className="tx-table">
          {rows.map((t) => {
            const st = statusOf(t.category);
            const income = Number(t.amount) < 0;
            return (
              <div key={t.id} className="tx-row">
                <div className="tx-date mono">{t.date.slice(5)}</div>
                <div className="tx-main">
                  <b>{t.merchant_name || t.name}</b>
                  <small className="muted">{t.account_id ? acctName[t.account_id] : 'Cash'}{t.pending ? ' · pending' : ''}</small>
                </div>
                <div className="tx-cat">
                  {st && <Dot status={st} />}
                  <select value={t.category} onChange={(e) => changeCategory(t, e.target.value)}>
                    {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{iconFor(c)} {c}</option>)}
                  </select>
                </div>
                <div className={`tx-amt mono ${income ? 'pos' : ''}`}>{income ? '+' : ''}{fmt(Math.abs(t.amount))}</div>
                <div className="tx-act">{t.is_manual && <button className="icon-btn" title="Delete" onClick={() => remove(t)}>✕</button>}</div>
              </div>
            );
          })}
          {!rows.length && <p className="muted pad">No transactions match.</p>}
        </div>
      </div>
    </div>
  );
}

function AddExpense({ onDone, userId, today, notify }) {
  const [f, setF] = useState({ name: '', amount: '', category: 'Dining', date: today });
  const save = async (e) => {
    e.preventDefault();
    const row = { user_id: userId, name: f.name, merchant_name: f.name, amount: Number(f.amount), category: f.category, date: f.date, is_manual: true, is_manual_category: true };
    const { data, error } = await supabase.from('transactions').insert(row).select().single();
    if (error) return notify(error.message, 'error');
    onDone(data);
  };
  return (
    <form className="add-form" onSubmit={save}>
      <input required placeholder="What was it?" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input required type="number" step="0.01" min="0.01" placeholder="Amount" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
        {ALL_CATEGORIES.filter((c) => !NON_EXPENSE.has(c)).map((c) => <option key={c}>{c}</option>)}
      </select>
      <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
      <button className="btn primary">Save</button>
      <button type="button" className="btn" onClick={() => onDone(null)}>Cancel</button>
    </form>
  );
}
