import { getAdmin, getPlaid, json, requireUser, errMsg, syncItem } from '../lib/core.js';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'Unauthorized' }, 401);
  try {
    const { public_token, institution_name } = await req.json();
    if (!public_token) return json({ error: 'public_token is required' }, 400);

    const ex = await getPlaid().itemPublicTokenExchange({ public_token });
    const { data: item, error } = await getAdmin().from('plaid_items').insert({
      user_id: user.id,
      item_id: ex.data.item_id,
      access_token: ex.data.access_token,
      institution_name: institution_name || 'Bank',
    }).select().single();
    if (error) throw error;

    // First sync. Plaid may still be pulling history; later syncs fill in the rest.
    let result = { added: 0 };
    try { result = await syncItem(item); } catch (e) { console.warn('initial sync', errMsg(e)); }
    return json({ ok: true, ...result });
  } catch (e) {
    return json({ error: errMsg(e) }, 500);
  }
};
