import { getAdmin, getPlaid, json, requireUser } from '../lib/core.js';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const user = await requireUser(req);
    if (!user) return json({ error: 'Please sign in again and retry.' }, 401);

    const admin = getAdmin();
    const { data: items, error: itemsError } = await admin
      .from('plaid_items')
      .select('access_token')
      .eq('user_id', user.id);
    if (itemsError) throw itemsError;

    // Revoke bank-data access when possible before deleting the stored tokens.
    for (const item of items || []) {
      try { await getPlaid().itemRemove({ access_token: item.access_token }); }
      catch (error) { console.warn('Plaid item removal failed during account deletion:', error?.message || error); }
    }

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return json({ deleted: true });
  } catch (error) {
    console.error('delete-account', error);
    return json({ error: 'We could not delete your account right now. Please try again.' }, 500);
  }
};
