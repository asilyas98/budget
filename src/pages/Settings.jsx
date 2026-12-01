import { useState } from 'react';
import { useData } from '../DataContext.jsx';
import { supabase, callFn } from '../lib/supabase.js';
import { enablePush, disablePush, pushSupported } from '../lib/push.js';
import { STATUS_COLORS } from '../lib/budget.js';

const FREQS = [
  { id: 'daily', label: 'Every day', desc: 'A quick check-in each morning' },
  { id: 'every_other_day', label: 'Every other day', desc: 'Stay aware without the noise' },
  { id: 'weekly', label: 'Every week', desc: 'One weekly summary' },
  { id: 'off', label: 'Off', desc: 'No notifications' },
];

export default function Settings() {
  const { profile, updateProfile, user, notify, reload } = useData();
  const [busy, setBusy] = useState('');

  const togglePush = async (on) => {
    setBusy('push');
    try {
      if (on) await enablePush(user.id); else await disablePush();
      await updateProfile({ notify_push: on });
      notify(on ? 'Push notifications on for this device' : 'Push notifications off');
    } catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  const test = async () => {
    setBusy('test');
    try {
      const r = await callFn('send-test-notification');
      const parts = ['in-app'];
      if (r.email?.sent) parts.push('email');
      if (r.push?.sent) parts.push(`push (${r.push.sent})`);
      const skipped = [r.email?.skipped || r.email?.error, r.push?.skipped || r.push?.error].filter(Boolean);
      notify(`Sent: ${parts.join(', ')}${skipped.length ? ` · ${skipped.join('; ')}` : ''}`);
      await reload();
    } catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  const t = profile?.warn_threshold ?? 80;
  const deleteAccount = async () => {
    const confirmed = window.confirm('Permanently delete your Greenline account and its saved data? This cannot be undone.');
    if (!confirmed) return;
    setBusy('delete');
    try {
      await callFn('delete-account');
      await supabase.auth.signOut();
    } catch (e) { notify(e.message, 'error'); }
    setBusy('');
  };

  return (
    <div className="stack">
      <section className="card">
        <h3>Notifications</h3>
        <p className="muted">How often should Greenline send your budget update?</p>
        <div className="freq-grid">
          {FREQS.map((f) => (
            <button key={f.id} className={`freq ${profile?.notify_frequency === f.id ? 'on' : ''}`} onClick={() => updateProfile({ notify_frequency: f.id })}>
              <b>{f.label}</b><small>{f.desc}</small>
            </button>
          ))}
        </div>

        <div className="setting-row">
          <div><b>Email</b><small className="muted">Sent to {profile?.email || user.email}</small></div>
          <Toggle on={!!profile?.notify_email} onChange={(v) => updateProfile({ notify_email: v })} />
        </div>
        <div className="setting-row">
          <div><b>Push notifications</b><small className="muted">{pushSupported() ? 'On this device / browser' : 'Not supported here — on iPhone, add to Home Screen first'}</small></div>
          <Toggle on={!!profile?.notify_push} disabled={busy === 'push' || !pushSupported()} onChange={togglePush} />
        </div>
        <div className="setting-row">
          <div><b>Send a test</b><small className="muted">See what your update looks like right now</small></div>
          <button className="btn" onClick={test} disabled={busy === 'test'}>{busy === 'test' ? 'Sending…' : 'Send test'}</button>
        </div>
        {profile?.last_notified_at && <small className="muted">Last scheduled update: {new Date(profile.last_notified_at).toLocaleString()}</small>}
      </section>

      <section className="card">
        <h3>Color rules</h3>
        <p className="muted">When should a category turn orange?</p>
        <div className="threshold">
          <input type="range" min="50" max="95" step="5" value={t} onChange={(e) => updateProfile({ warn_threshold: Number(e.target.value) })} />
          <div className="threshold-scale">
            <div style={{ flex: t, background: STATUS_COLORS.green }}>Green · under {t}%</div>
            <div style={{ flex: 100 - t, background: STATUS_COLORS.orange }}>Orange</div>
            <div style={{ flex: 12, background: STATUS_COLORS.red }}>Red · 100%+</div>
          </div>
        </div>
      </section>

      <section className="card">
        <h3>Account</h3>
        <div className="setting-row">
          <div><b>Signed in</b><small className="muted">{user.email}</small></div>
          <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
        <div className="setting-row">
          <div><b>Delete account</b><small className="muted">Permanently remove your account and saved app data.</small></div>
          <button className="btn" onClick={deleteAccount} disabled={busy === 'delete'}>{busy === 'delete' ? 'Deleting…' : 'Delete account'}</button>
        </div>
        {import.meta.env.VITE_PRIVACY_POLICY_URL && <p><a href={import.meta.env.VITE_PRIVACY_POLICY_URL} target="_blank" rel="noreferrer">Privacy Policy</a></p>}
      </section>
    </div>
  );
}

function Toggle({ on, onChange, disabled }) {
  return (
    <button className={`toggle ${on ? 'on' : ''}`} disabled={disabled} onClick={() => onChange(!on)} role="switch" aria-checked={on}>
      <span />
    </button>
  );
}
