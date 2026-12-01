import { getPlaid, json, requireUser, errMsg } from '../lib/core.js';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'Unauthorized' }, 401);
  try {
    const r = await getPlaid().linkTokenCreate({
      user: { client_user_id: user.id },
      client_name: 'Greenline Budget',
      products: ['transactions'],
      transactions: { days_requested: 180 },
      country_codes: ['US'],
      language: 'en',
    });
    return json({ link_token: r.data.link_token });
  } catch (e) {
    return json({ error: errMsg(e) }, 500);
  }
};
