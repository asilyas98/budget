import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase.js';
import { shiftMonth, todayIn, monthOf } from './lib/budget.js';

export const Ctx = createContext(null);
export const useData = () => useContext(Ctx);

export function DataProvider({ session, children }) {
  const user = session.user;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  const [month, setMonth] = useState(monthOf(todayIn(tz)));
  const [profile, setProfile] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, kind = 'info') => {
    setToast({ text, kind, id: Date.now() });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4000);
  }, []);

  const reload = useCallback(async () => {
    const since = `${shiftMonth(monthOf(todayIn(tz)), -11)}-01`;
    const [p, a, t, b, n] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('accounts').select('*').order('institution_name'),
      supabase.from('transactions').select('*').gte('date', since).order('date', { ascending: false }).limit(5000),
      supabase.from('budgets').select('*'),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30),
    ]);
    let prof = p.data;
    if (!prof) {
      const ins = await supabase.from('profiles').upsert({ id: user.id, email: user.email, timezone: tz }).select().single();
      prof = ins.data;
    } else if (prof.timezone !== tz) {
      supabase.from('profiles').update({ timezone: tz }).eq('id', user.id).then(() => {});
      prof = { ...prof, timezone: tz };
    }
    setProfile(prof);
    setAccounts(a.data || []);
    setTransactions(t.data || []);
    setBudgets(b.data || []);
    setNotifications(n.data || []);
    setLoading(false);
  }, [user.id, user.email, tz]);

  useEffect(() => { reload(); }, [reload]);

  const updateProfile = useCallback(async (patch) => {
    setProfile((p) => ({ ...p, ...patch }));
    const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
    if (error) notify(error.message, 'error');
  }, [user.id, notify]);

  const value = useMemo(() => ({
    user, tz, month, setMonth, profile, accounts, transactions, budgets, notifications,
    setTransactions, setBudgets, setNotifications, loading, reload, updateProfile, toast, notify,
    threshold: profile?.warn_threshold ?? 80,
  }), [user, tz, month, profile, accounts, transactions, budgets, notifications, loading, reload, updateProfile, toast, notify]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
