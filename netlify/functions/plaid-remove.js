import { getAdmin, getPlaid, json, requireUser, errMsg } from '../lib/core.js';

// Disconnects a bank (Plaid item) and deletes its accounts + transactions.
export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'Unauthorized' }, 401);
  try {
    const { item_id } = await req.json();
    const admin = getAdmin();
    const { data: item } = await admin.from('plaid_items').select('*').eq('item_id', item_id).eq('user_id', user.id).single();
    if (!item) return json({ error: 'Not found' }, 404);
    try { await getPlaid().itemRemove({ access_token: item.access_token }); } catch (e) { console.warn('itemRemove', errMsg(e)); }
    await admin.from('accounts').delete().eq('item_id', item_id).eq('user_id', user.id); // cascades to transactions
    await admin.from('plaid_items').delete().eq('id', item.id);
    return json({ ok: true });
  } catch (e) {
    return json({ error: errMsg(e) }, 500);
  }
};
