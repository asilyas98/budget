import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function Auth() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const fn = mode === 'signin' ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { data, error } = await fn.call(supabase.auth, { email, password });
    setBusy(false);
    if (error) return setMsg({ kind: 'error', text: error.message });
    if (mode === 'signup' && !data.session) setMsg({ kind: 'info', text: 'Check your email to confirm your account, then sign in.' });
  };

  return (
    <div className="center-screen auth-bg">
      <form className="card narrow auth" onSubmit={submit}>
        <div className="brand big"><img src="/icon.svg" alt="" /> Greenline</div>
        <p className="muted">Set a budget. Connect your bank. Stay in the green.</p>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {msg && <div className={`alert ${msg.kind}`}>{msg.text}</div>}
        <button className="btn primary full" disabled={busy}>{busy ? '…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? "New here? Create an account" : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}
