import { useMemo, useState } from 'react';
import { useData } from '../DataContext.jsx';
import { supabase } from '../lib/supabase.js';
import { EXPENSE_CATEGORIES, iconFor } from '../lib/categories.js';
import { fmt, getStatus, summarize, shiftMonth, STATUS_COLORS, STATUS_LABEL } from '../lib/budget.js';
import { ProgressBar } from '../components/ui.jsx';

export default function Budgets() {
  const { month, transactions, budgets, setBudgets, profile, updateProfile, threshold, user, notify } = useData();
  const [limits, setLimits] = useState(() => Object.fromEntries(budgets.map((b) => [b.category, String(b.monthly_limit)])));
  const [overall, setOverall] = useState(profile?.monthly_budget ?? '');
  const [saving, setSaving] = useState(false);

  const spentByCat = useMemo(() => {
    const s = summarize(transactions.filter((t) => t.date.startsWith(month)), [], null, threshold);
    return Object.fromEntries(s.categories.map((c) => [c.category, c.spent]));
  }, [transactions, month, threshold]);

  const catSum = Object.values(limits).reduce((a, v) => a + (Number(v) || 0), 0);
  const overallNum = Number(overall) || 0;
  const totalSpent = Object.values(spentByCat).reduce((a, v) => a + v, 0);
  const effective = overallNum || catSum;
  const overallStatus = getStatus(totalSpent, effective, threshold);

  const suggest = () => {
    // Average of the 3 months before the selected month, rounded up to the nearest $10
    const months = [1, 2, 3].map((i) => shiftMonth(month, -i));
    const next = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const total = transactions.filter((t) => t.category === cat && months.some((m) => t.date.startsWith(m)))
        .reduce((a, t) => a + Number(t.amount), 0);
      const avg = total / 3;
      if (avg > 5) next[cat] = String(Math.ceil(avg / 10) * 10);
    }
    setLimits(next);
    notify('Filled in from your 3-month average. Adjust and save.');
  };

  const save = async () => {
    setSaving(true);
    const rows = Object.entries(limits).filter(([, v]) => Number(v) > 0)
      .map(([category, v]) => ({ user_id: user.id, category, monthly_limit: Number(v) }));
    const keep = new Set(rows.map((r) => r.category));
    const toDelete = budgets.filter((b) => !keep.has(b.category)).map((b) => b.id);
    if (toDelete.length) await supabase.from('budgets').delete().in('id', toDelete);
    const { data, error } = rows.length
      ? await supabase.from('budgets').upsert(rows, { onConflict: 'user_id,category' }).select()
      : { data: [] };
    await updateProfile({ monthly_budget: overallNum || null });
    setSaving(false);
    if (error) return notify(error.message, 'error');
    setBudgets(data);
    notify('Budget saved ✓');
  };

  return (
    <div className="stack">
      <section className="card overall">
        <div>
          <h3>Monthly budget</h3>
          <p className="muted">Your total spending cap for the month. Leave blank to use the sum of your category budgets ({fmt(catSum, { cents: false })}).</p>
        </div>
        <div className="money-input big">
          <span>$</span>
          <input type="number" min="0" step="10" placeholder={catSum ? String(catSum) : '3000'} value={overall} onChange={(e) => setOverall(e.target.value)} />
        </div>
        {effective > 0 && (
          <div className="overall-status">
            <ProgressBar spent={totalSpent} limit={effective} status={overallStatus} />
            <small style={{ color: STATUS_COLORS[overallStatus] }}>{fmt(totalSpent)} spent · {STATUS_LABEL[overallStatus]}</small>
          </div>
        )}
        {overallNum > 0 && catSum > overallNum && (
          <div className="alert warn">Your category budgets add up to {fmt(catSum, { cents: false })}, which is more than your monthly budget.</div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Category budgets</h3>
          <button className="btn small" onClick={suggest}>✨ Suggest from my spending</button>
        </div>
        <p className="muted small">A category turns <b style={{ color: STATUS_COLORS.orange }}>orange</b> at {threshold}% of its budget and <b style={{ color: STATUS_COLORS.red }}>red</b> at 100%. Change the orange point in Settings.</p>
        <div className="budget-list">
          {EXPENSE_CATEGORIES.map((cat) => {
            const limit = Number(limits[cat]) || 0;
            const spent = spentByCat[cat] || 0;
            const st = getStatus(spent, limit, threshold);
            return (
              <div key={cat} className="budget-row">
                <span className="cat-name"><span className="cat-icon">{iconFor(cat)}</span>{cat}</span>
                <div className="budget-bar">
                  <ProgressBar spent={spent} limit={limit} status={st} />
                  <small className="muted">{fmt(spent)} spent{limit ? ` · ${Math.round((spent / limit) * 100)}%` : ''}</small>
                </div>
                <div className="money-input">
                  <span>$</span>
                  <input type="number" min="0" step="5" placeholder="—" value={limits[cat] ?? ''} onChange={(e) => setLimits({ ...limits, [cat]: e.target.value })} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="save-bar">
          <span className="muted">Total of categories: <b className="text">{fmt(catSum, { cents: false })}</b></span>
          <button className="btn primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save budget'}</button>
        </div>
      </section>
    </div>
  );
}
