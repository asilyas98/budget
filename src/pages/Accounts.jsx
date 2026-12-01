import { useEffect, useState } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { useData } from '../DataContext.jsx';
import { supabase, callFn } from '../lib/supabase.js';
import { createDemoBank } from '../lib/demo.js';
import { fmt } from '../lib/budget.js';

export default function Accounts() {
  const { accounts, reload, notify, user } = useData();
  const [linkToken, setLinkToken] = useState(null);
  const [busy, setBusy] = useState('');

  const startLink = async () => {
    setBusy('link');
    try { setLinkToken((await callFn('plaid-link-token')).link_token); }
    catch (e) { notify(e.message, 'error'); setBusy(''); }
  };

  const onSuccess = async (public_token, metadata) => {
    setBusy('exchange');
    try {
      const r = await callFn('plaid-exchange', { public_token, institution_name: metadata?.institution?.name });
      notify(`Connected ${metadata?.institution?.name || 'bank'} · ${r.added || 0} transactions imported`);
      await reload();
    } catch (e) { notify(e.message, 'error'); }
    setBusy(''); setLinkToken(null);
  };

  const sync = async () => {
    setBusy('sync');
    try {
      const r = await callFn('plaid-sync');
      const n = r.results.reduce((a, x) => a + (x.added || 0) + (x.modified || 0), 0);
      const errs = r.results.filter((x) => x.error);
      notify(errs.length ? `Sync issue: ${errs[0].error}` : `Synced · ${n} new/updated transactions`, errs.length ? 'error' : 'info');
      await reload();
    } catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  const addDemo = async () => {
    setBusy('demo');
    try { const n = await createDemoBank(user.id); notify(`Demo bank added with ${n} transactions`); await reload(); }
    catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  const removeGroup = async (g) => {
    if (!confirm(`Disconnect ${g.name}? Its accounts and transactions will be deleted from Greenline.`)) return;
    setBusy('remove');
    try {
      if (g.itemId) await callFn('plaid-remove', { item_id: g.itemId });
      else await supabase.from('accounts').delete().in('id', g.accounts.map((a) => a.id));
      await reload();
    } catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  // Group accounts by bank connection
  const groups = Object.values(accounts.reduce((acc, a) => {
    const key = a.item_id || (a.is_demo ? `demo-${a.id}` : a.id);
    acc[key] ||= { key, itemId: a.item_id, name: a.institution_name || 'Bank', demo: a.is_demo, accounts: [] };
    acc[key].accounts.push(a);
    return acc;
  }, {}));
  const hasPlaid = accounts.some((a) => a.item_id);

  return (
    <div className="stack">
      <section className="card connect">
        <div>
          <h3>Connect a bank account</h3>
          <p className="muted">Secure connection through Plaid — Greenline never sees your bank password. Transactions import automatically and get sorted into categories.</p>
        </div>
        <div className="row-gap">
          <button className="btn primary" onClick={startLink} disabled={!!busy}>{busy === 'link' || busy === 'exchange' ? 'Connecting…' : '🏦 Connect bank'}</button>
          {hasPlaid && <button className="btn" onClick={sync} disabled={!!busy}>{busy === 'sync' ? 'Syncing…' : '↻ Sync now'}</button>}
          <button className="btn ghost" onClick={addDemo} disabled={!!busy}>{busy === 'demo' ? 'Adding…' : 'Try demo bank'}</button>
        </div>
      </section>

      {linkToken && <PlaidLauncher token={linkToken} onSuccess={onSuccess} onExit={() => { setLinkToken(null); setBusy(''); }} />}

      {groups.map((g) => (
        <section key={g.key} className="card">
          <div className="card-head">
            <h3>{g.name}{g.demo && <span className="tag">demo</span>}</h3>
            <button className="link danger" onClick={() => removeGroup(g)}>Disconnect</button>
          </div>
          <div className="acct-list">
            {g.accounts.map((a) => (
              <div key={a.id} className="acct">
                <div><b>{a.name}</b><small className="muted">{a.subtype || a.type}{a.mask ? ` ••${a.mask}` : ''}</small></div>
                <div className="right">
                  <b className="mono">{fmt(a.current_balance)}</b>
                  {a.available_balance != null && a.available_balance !== a.current_balance && <small className="muted">{fmt(a.available_balance)} available</small>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function PlaidLauncher({ token, onSuccess, onExit }) {
  const { open, ready } = usePlaidLink({ token, onSuccess, onExit });
  useEffect(() => { if (ready) open(); }, [ready, open]);
  return null;
}
