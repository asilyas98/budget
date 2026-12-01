import { useEffect, useState } from 'react';
import { supabase, isConfigured } from './lib/supabase.js';
import { DataProvider, useData } from './DataContext.jsx';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Transactions from './pages/Transactions.jsx';
import Budgets from './pages/Budgets.jsx';
import Accounts from './pages/Accounts.jsx';
import Settings from './pages/Settings.jsx';
import { MonthPicker, Bell } from './components/Header.jsx';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: '◐' },
  { id: 'transactions', label: 'Expenses', icon: '≡' },
  { id: 'budgets', label: 'Budgets', icon: '◎' },
  { id: 'accounts', label: 'Accounts', icon: '▣' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

export default function App() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isConfigured) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h2>Almost there</h2>
          <p className="muted">Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your environment (see <code>.env.example</code> and the README), then rebuild.</p>
        </div>
      </div>
    );
  }
  if (session === undefined) return <div className="center-screen"><div className="spinner" /></div>;
  if (!session) return <Auth />;
  return (
    <DataProvider session={session}>
      <Shell />
    </DataProvider>
  );
}

export function Shell() {
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'dashboard');
  const { loading, toast } = useData();
  useEffect(() => { location.hash = tab; window.scrollTo(0, 0); }, [tab]);
  const Page = { dashboard: Dashboard, transactions: Transactions, budgets: Budgets, accounts: Accounts, settings: Settings }[tab] || Dashboard;
  const showMonth = ['dashboard', 'transactions', 'budgets'].includes(tab);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><img src="/icon.svg" alt="" /> Greenline</div>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              <span className="nav-icon">{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>
        <div className="legend-mini">
          <span><i style={{ background: 'var(--green)' }} />On track</span>
          <span><i style={{ background: 'var(--orange)' }} />Close</span>
          <span><i style={{ background: 'var(--red)' }} />Over</span>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <h1>{TABS.find((t) => t.id === tab)?.label}</h1>
          <div className="topbar-right">
            {showMonth && <MonthPicker />}
            <Bell />
          </div>
        </header>
        {loading ? <div className="center-pad"><div className="spinner" /></div> : <Page go={setTab} />}
      </main>
      <nav className="bottomnav">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            <span className="nav-icon">{t.icon}</span><small>{t.label}</small>
          </button>
        ))}
      </nav>
      {toast && <div key={toast.id} className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  );
}
