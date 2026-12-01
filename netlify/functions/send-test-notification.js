import { getAdmin, json, requireUser } from '../lib/core.js';
import { notifyUser } from '../lib/notify.js';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await requireUser(req);
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const { data: profile } = await getAdmin().from('profiles').select('*').eq('id', user.id).single();
  if (!profile) return json({ error: 'Profile not found' }, 404);
  // Test uses the user's enabled channels but doesn't reset their schedule
  const result = await notifyUser({ ...profile, email: profile.email || user.email }, { test: true });
  return json(result);
};
