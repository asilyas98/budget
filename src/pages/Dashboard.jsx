import { useMemo } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie,
  AreaChart, Area, ReferenceLine, CartesianGrid, Legend,
} from 'recharts';
import { useData } from '../DataContext.jsx';
import {
  summarize, fmt, STATUS_COLORS, STATUS_LABEL, getStatus, daysInMonth, todayIn, monthOf,
  shiftMonth, monthLabel, isExpense,
} from '../lib/budget.js';
import { iconFor } from '../lib/categories.js';
import { Ring, CategoryRow, StatusPill, Empty, Dot } from '../components/ui.jsx';

const axis = { stroke: 'var(--muted)', fontSize: 12, tickLine: false, axisLine: false };
const tip = {
  contentStyle: { background: 'var(--card-2)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' },
  cursor: { fill: 'rgba(255,255,255,.04)' },
};

export default function Dashboard({ go }) {
  const { month, transactions, budgets, profile, threshold, accounts, tz } = useData();
  const today = todayIn(tz);
  const isCurrent = month === monthOf(today);
  const monthTx = useMemo(() => transactions.filter((t) => t.date.startsWith(month)), [transactions, month]);
  const s = useMemo(() => summarize(monthTx, budgets, profile?.monthly_budget, threshold), [monthTx, budgets, profile, threshold]);

  const dim = daysInMonth(month);
  const dayNow = isCurrent ? Number(today.slice(8, 10)) : dim;
  const daysLeft = isCurrent ? dim - dayNow + 1 : 0;

  // Cumulative spending by day vs. even "pace" line
  const daily = useMemo(() => {
    const per = Array(dim + 1).fill(0);
    for (const t of monthTx) if (isExpense(t)) per[Number(t.date.slice(8, 10))] += Number(t.amount);
    let run = 0;
    return Array.from({ length: dim }, (_, i) => {
      const d = i + 1;
      run += per[d];
      return {
        day: d,
        spent: d <= dayNow ? Math.round(run) : null,
        pace: s.totalLimit ? Math.round((s.totalLimit / dim) * d) : null,
      };
    });
  }, [monthTx, dim, dayNow, s.totalLimit]);

  // Last 6 months, each colored vs. budget
  const history = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    const sum = summarize(transactions.filter((t) => t.date.startsWith(m)), budgets, profile?.monthly_budget, threshold);
    return { month: monthLabel(m, true), spent: Math.round(sum.totalSpent), status: getStatus(sum.totalSpent, s.totalLimit, threshold) };
  }), [transactions, budgets, profile, threshold, month, s.totalLimit]);

  const barData = s.categories.filter((c) => c.spent > 0 || c.limit > 0)
    .map((c) => ({ name: c.category, spent: c.spent, limit: c.limit, status: c.status }));
  const pieData = s.categories.filter((c) => c.spent > 0).map((c) => ({ name: c.category, value: c.spent, status: c.status }));

  const counts = { green: 0, orange: 0, red: 0 };
  s.categories.forEach((c) => { if (counts[c.status] !== undefined) counts[c.status]++; });

  if (!accounts.length && !transactions.length) {
    return (
      <Empty title="Connect a bank to get started"
        action={<button className="btn primary" onClick={() => go('accounts')}>Connect bank account</button>}>
        Link your bank (or try the demo bank), then set your monthly budget. Greenline sorts your spending into categories and colors everything green, orange or red.
      </Empty>
    );
  }

  return (
    <div className="grid">
      {/* ---------- Hero ---------- */}
      <section className="card hero span-2" style={{ '--accent': STATUS_COLORS[s.status] }}>
        <Ring pct={s.pct} status={s.status}>
          <div className="ring-pct" style={{ color: STATUS_COLORS[s.status] }}>{s.totalLimit ? `${s.pct}%` : '—'}</div>
          <div className="muted small">of budget</div>
        </Ring>
        <div className="hero-body">
          <StatusPill status={s.status} />
          <div className="hero-amount">{fmt(s.totalSpent)}</div>
          <div className="muted">
            {s.totalLimit ? <>spent of <b className="text">{fmt(s.totalLimit, { cents: false })}</b> monthly budget</> : 'spent this month — no budget set yet'}
          </div>
          <div className="hero-stats">
            <div>
              <small className="muted">{s.remaining < 0 ? 'Over by' : 'Remaining'}</small>
              <b style={{ color: STATUS_COLORS[s.status] }}>{s.totalLimit ? fmt(Math.abs(s.remaining)) : '—'}</b>
            </div>
            {isCurrent && (
              <div>
                <small className="muted">Safe to spend / day</small>
                <b>{s.remaining > 0 ? fmt(s.remaining / daysLeft) : fmt(0)}</b>
              </div>
            )}
            <div><small className="muted">{isCurrent ? 'Days left' : 'Income'}</small><b>{isCurrent ? daysLeft : fmt(s.income)}</b></div>
          </div>
          {!s.totalLimit && <button className="btn primary" onClick={() => go('budgets')}>Set your monthly budget</button>}
        </div>
        <div className="hero-counts">
          {['red', 'orange', 'green'].map((k) => (
            <div key={k} className="count" style={{ '--c': STATUS_COLORS[k] }}>
              <b>{counts[k]}</b><small>{STATUS_LABEL[k]}</small>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Budget vs spent ---------- */}
      <section className="card span-2">
        <div className="card-head"><h3>Budget vs. spent by category</h3><LegendDots /></div>
        {barData.length ? (
          <ResponsiveContainer width="100%" height={Math.max(220, barData.length * 38)}>
            <BarChart data={barData} layout="vertical" margin={{ left: 10, right: 20 }} barGap={-18}>
              <CartesianGrid horizontal={false} stroke="var(--line)" />
              <XAxis type="number" {...axis} tickFormatter={(v) => `$${v}`} />
              <YAxis type="category" dataKey="name" width={120} {...axis} tick={{ fill: 'var(--text)', fontSize: 12 }} />
              <Tooltip {...tip} formatter={(v, n) => [fmt(v), n === 'limit' ? 'Budget' : 'Spent']} />
              <Bar dataKey="limit" barSize={18} fill="var(--track)" radius={[0, 6, 6, 0]} />
              <Bar dataKey="spent" barSize={18} radius={[0, 6, 6, 0]}>
                {barData.map((d) => <Cell key={d.name} fill={STATUS_COLORS[d.status]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : <p className="muted">No spending this month yet.</p>}
      </section>

      {/* ---------- Pie ---------- */}
      <section className="card">
        <div className="card-head"><h3>Where your money went</h3></div>
        {pieData.length ? (
          <>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={2} stroke="var(--card)" strokeWidth={3}>
                  {pieData.map((d, i) => <Cell key={d.name} fill={STATUS_COLORS[d.status]} fillOpacity={1 - (i % 3) * 0.18} />)}
                </Pie>
                <Tooltip {...tip} formatter={(v) => fmt(v)} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="pie-legend">
              {pieData.slice(0, 7).map((d) => (
                <li key={d.name}><Dot status={d.status} />{iconFor(d.name)} {d.name}<span>{Math.round((d.value / s.totalSpent) * 100)}%</span></li>
              ))}
            </ul>
          </>
        ) : <p className="muted">Nothing yet.</p>}
      </section>

      {/* ---------- Pace ---------- */}
      <section className="card">
        <div className="card-head"><h3>Spending pace</h3></div>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={daily} margin={{ left: -10, right: 10 }}>
            <defs>
              <linearGradient id="paceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={STATUS_COLORS[s.status === 'none' ? 'green' : s.status]} stopOpacity={0.45} />
                <stop offset="100%" stopColor={STATUS_COLORS[s.status === 'none' ? 'green' : s.status]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="day" {...axis} interval={4} />
            <YAxis {...axis} tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`} />
            <Tooltip {...tip} labelFormatter={(d) => `Day ${d}`} formatter={(v, n) => [fmt(v), n === 'pace' ? 'Even pace' : 'Spent']} />
            {s.totalLimit > 0 && <ReferenceLine y={s.totalLimit} stroke={STATUS_COLORS.red} strokeDasharray="4 4" label={{ value: 'Budget', fill: STATUS_COLORS.red, fontSize: 11, position: 'insideTopRight' }} />}
            <Area type="monotone" dataKey="pace" stroke="var(--muted)" strokeDasharray="5 5" fill="none" dot={false} />
            <Area type="monotone" dataKey="spent" stroke={STATUS_COLORS[s.status === 'none' ? 'green' : s.status]} strokeWidth={2.5} fill="url(#paceFill)" dot={false} connectNulls={false} />
          </AreaChart>
        </ResponsiveContainer>
      </section>

      {/* ---------- Categories ---------- */}
      <section className="card">
        <div className="card-head"><h3>Categories</h3><button className="link" onClick={() => go('budgets')}>Edit budgets</button></div>
        <div className="cat-list">
          {s.categories.filter((c) => c.spent > 0 || c.limit > 0).map((c) => <CategoryRow key={c.category} c={c} />)}
        </div>
      </section>

      {/* ---------- History ---------- */}
      <section className="card">
        <div className="card-head"><h3>Last 6 months</h3></div>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={history} margin={{ left: -10 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="month" {...axis} />
            <YAxis {...axis} tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`} />
            <Tooltip {...tip} formatter={(v) => [fmt(v), 'Spent']} />
            {s.totalLimit > 0 && <ReferenceLine y={s.totalLimit} stroke="var(--muted)" strokeDasharray="4 4" />}
            <Bar dataKey="spent" radius={[6, 6, 0, 0]} barSize={28}>
              {history.map((h) => <Cell key={h.month} fill={STATUS_COLORS[h.status]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </section>

      {/* ---------- Recent ---------- */}
      <section className="card span-2">
        <div className="card-head"><h3>Recent expenses</h3><button className="link" onClick={() => go('transactions')}>See all</button></div>
        <div className="tx-mini">
          {monthTx.filter(isExpense).slice(0, 8).map((t) => {
            const c = s.categories.find((x) => x.category === t.category);
            return (
              <div key={t.id} className="tx-mini-row">
                <span className="cat-icon">{iconFor(t.category)}</span>
                <div className="grow"><b>{t.merchant_name || t.name}</b><small className="muted">{t.category} · {t.date}</small></div>
                {c && <Dot status={c.status} />}
                <b className="mono">{fmt(t.amount)}</b>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

const LegendDots = () => (
  <div className="legend-dots">
    {['green', 'orange', 'red'].map((k) => <span key={k}><Dot status={k} />{STATUS_LABEL[k]}</span>)}
  </div>
);
