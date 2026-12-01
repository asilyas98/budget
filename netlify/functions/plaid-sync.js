import { getAdmin, json, requireUser, errMsg, syncItem } from '../lib/core.js';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const { data: items } = await getAdmin().from('plaid_items').select('*').eq('user_id', user.id);
  const results = [];
  for (const item of items || []) {
    try { results.push({ institution: item.institution_name, ...(await syncItem(item)) }); }
    catch (e) { results.push({ institution: item.institution_name, error: errMsg(e) }); }
  }
  return json({ ok: true, results });
};
