import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const functionsBaseUrl = (import.meta.env.VITE_FUNCTIONS_BASE_URL || '').replace(/\/$/, '');
export const isConfigured = Boolean(url && key);
export const supabase = isConfigured ? createClient(url, key) : null;

/** Call a Netlify function with the user's Supabase session. */
export async function callFn(name, body = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const r = await fetch(`${functionsBaseUrl}/.netlify/functions/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
