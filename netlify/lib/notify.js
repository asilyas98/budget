import webpush from 'web-push';
import { getAdmin } from './core.js';
import { summarize, todayIn, monthOf, fmt, STATUS_COLORS, STATUS_LABEL, daysInMonth } from '../../src/lib/budget.js';
import { iconFor } from '../../src/lib/categories.js';

const DOT = { green: '🟢', orange: '🟠', red: '🔴', none: '⚪' };

/** Build the budget summary message for one user. */
export async function buildMessage(profile) {
  const admin = getAdmin();
  const tz = profile.timezone || 'America/New_York';
  const today = todayIn(tz);
  const month = monthOf(today);
  const [{ data: txs }, { data: budgets }] = await Promise.all([
    admin.from('transactions').select('amount, category, date').eq('user_id', profile.id)
      .gte('date', `${month}-01`).lte('date', today),
    admin.from('budgets').select('category, monthly_limit').eq('user_id', profile.id),
  ]);
  const s = summarize(txs || [], budgets || [], profile.monthly_budget, profile.warn_threshold);
  const level = s.status === 'none' ? (s.over.length ? 'red' : s.close.length ? 'orange' : 'green') : s.status;
  const day = Number(today.slice(8, 10));
  const daysLeft = daysInMonth(month) - day + 1;

  const title = s.totalLimit
    ? `${DOT[level]} ${fmt(s.totalSpent, { cents: false })} of ${fmt(s.totalLimit, { cents: false })} spent (${s.pct}%)`
    : `${DOT[level]} ${fmt(s.totalSpent, { cents: false })} spent this month`;

  const parts = [];
  if (s.over.length) parts.push(`Over: ${s.over.map((c) => `${c.category} ${fmt(c.spent, { cents: false })}/${fmt(c.limit, { cents: false })}`).join(', ')}`);
  if (s.close.length) parts.push(`Close: ${s.close.map((c) => `${c.category} ${c.pct}%`).join(', ')}`);
  if (!s.over.length && !s.close.length) parts.push('Every category is in the green. Nice.');
  if (s.remaining > 0) parts.push(`${fmt(s.remaining, { cents: false })} left · ${daysLeft} days to go (~${fmt(s.remaining / daysLeft, { cents: false })}/day)`);
  else if (s.totalLimit) parts.push(`${fmt(-s.remaining, { cents: false })} over your monthly budget`);
  const body = parts.join(' · ');

  return { title, body, level, summary: s, month };
}

function emailHtml({ title, summary: s, level }, appUrl) {
  const rows = s.categories.filter((c) => c.spent > 0 || c.limit > 0).map((c) => `
    <tr>
      <td style="padding:8px 0;font-size:14px">${iconFor(c.category)} ${c.category}</td>
      <td style="padding:8px 0;font-size:14px;text-align:right">${fmt(c.spent)}${c.limit ? ` / ${fmt(c.limit, { cents: false })}` : ''}</td>
      <td style="padding:8px 0 8px 12px;text-align:right"><span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;color:#fff;background:${STATUS_COLORS[c.status]}">${STATUS_LABEL[c.status]}</span></td>
    </tr>`).join('');
  return `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f1512">
  <div style="max-width:520px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden">
    <div style="height:6px;background:${STATUS_COLORS[level]}"></div>
    <div style="padding:24px">
      <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#64748b">Greenline budget update</div>
      <h1 style="font-size:20px;margin:8px 0 16px">${title}</h1>
      <table style="width:100%;border-collapse:collapse">${rows || '<tr><td>No spending yet this month.</td></tr>'}</table>
      ${appUrl ? `<a href="${appUrl}" style="display:inline-block;margin-top:20px;background:#0f1512;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:14px">Open dashboard</a>` : ''}
      <p style="font-size:12px;color:#94a3b8;margin-top:20px">Change how often you get these in Settings → Notifications.</p>
    </div>
  </div></body></html>`;
}

async function sendEmail(to, msg) {
  if (!process.env.RESEND_API_KEY || !to) return { skipped: 'email not configured' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL || 'Greenline <onboarding@resend.dev>',
      to: [to],
      subject: msg.title,
      text: `${msg.title}\n\n${msg.body}`,
      html: emailHtml(msg, process.env.APP_URL),
    }),
  });
  if (!r.ok) throw new Error(`Resend: ${r.status} ${await r.text()}`);
  return { sent: true };
}

async function sendPush(userId, msg) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return { skipped: 'push not configured' };
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:admin@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const admin = getAdmin();
  const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId);
  let sent = 0;
  for (const s of subs || []) {
    try {
      await webpush.sendNotification(s.subscription, JSON.stringify({ title: msg.title, body: msg.body, url: '/' }));
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
      else console.warn('push', e.statusCode, e.body);
    }
  }
  return { sent };
}

/** Compose + deliver on every enabled channel, log to the in-app feed. */
export async function notifyUser(profile, { test = false } = {}) {
  const msg = await buildMessage(profile);
  if (test) msg.title = `[Test] ${msg.title}`;
  const admin = getAdmin();
  const result = { inApp: true };
  await admin.from('notifications').insert({ user_id: profile.id, title: msg.title, body: msg.body, level: msg.level });
  if (profile.notify_email) {
    try { result.email = await sendEmail(profile.email, msg); } catch (e) { result.email = { error: e.message }; }
  }
  if (profile.notify_push) {
    try { result.push = await sendPush(profile.id, msg); } catch (e) { result.push = { error: e.message }; }
  }
  if (!test) await admin.from('profiles').update({ last_notified_at: new Date().toISOString() }).eq('id', profile.id);
  return { ...result, title: msg.title, body: msg.body };
}
