// Runs once a day. Each user gets a message only when their chosen
// frequency (daily / every other day / weekly) says one is due.
import { getAdmin, syncItem, errMsg } from '../lib/core.js';
import { notifyUser } from '../lib/notify.js';
import { isNotificationDue } from '../../src/lib/budget.js';

export default async () => {
  const admin = getAdmin();
  const now = new Date();

  const { data: profiles } = await admin.from('profiles').select('*').neq('notify_frequency', 'off');
  const due = (profiles || []).filter((p) => isNotificationDue(p.notify_frequency, p.last_notified_at, now));

  let sent = 0;
  for (const p of due) {
    // Refresh this user's bank data first so the numbers are current
    if (process.env.PLAID_CLIENT_ID) {
      const { data: items } = await admin.from('plaid_items').select('*').eq('user_id', p.id);
      for (const it of items || []) { try { await syncItem(it); } catch (e) { console.warn('sync', it.item_id, errMsg(e)); } }
    }
    try { await notifyUser(p); sent++; } catch (e) { console.error('notify', p.id, e.message); }
  }
  console.log(`scheduled-notify: ${due.length} due, ${sent} sent`);
};

// 14:00 UTC = 9 AM Eastern (8 AM during DST)
export const config = { schedule: '0 14 * * *' };
