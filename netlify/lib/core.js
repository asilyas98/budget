import { createClient } from '@supabase/supabase-js';
import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';
import { categorizePlaid, merchantKey } from '../../src/lib/categories.js';

let _admin, _plaid;

export function getAdmin() {
  if (!_admin) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Supabase server env vars are not set');
    _admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  }
  return _admin;
}

export function getPlaid() {
  if (!_plaid) {
    if (!process.env.PLAID_CLIENT_ID || !process.env.PLAID_SECRET) throw new Error('Plaid keys are not configured (PLAID_CLIENT_ID / PLAID_SECRET)');
    _plaid = new PlaidApi(new Configuration({
      basePath: PlaidEnvironments[process.env.PLAID_ENV || 'sandbox'],
      baseOptions: { headers: { 'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID, 'PLAID-SECRET': process.env.PLAID_SECRET } },
    }));
  }
  return _plaid;
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

export const errMsg = (e) => e?.response?.data?.error_message || e?.message || 'Unknown error';

/** Verify the Supabase JWT sent by the browser. */
export async function requireUser(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await getAdmin().auth.getUser(token);
  return error ? null : data.user;
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

export async function upsertAccounts(item, plaidAccounts) {
  const rows = plaidAccounts.map((a) => ({
    user_id: item.user_id,
    item_id: item.item_id,
    plaid_account_id: a.account_id,
    name: a.name,
    official_name: a.official_name,
    mask: a.mask,
    type: a.type,
    subtype: a.subtype,
    institution_name: item.institution_name,
    current_balance: a.balances?.current,
    available_balance: a.balances?.available,
    updated_at: new Date().toISOString(),
  }));
  if (rows.length) {
    const { error } = await getAdmin().from('accounts').upsert(rows, { onConflict: 'plaid_account_id' });
    if (error) throw error;
  }
}

/** Pull new/changed/removed transactions for one Plaid item using /transactions/sync. */
export async function syncItem(item) {
  const admin = getAdmin();
  const plaid = getPlaid();

  const acc = await plaid.accountsGet({ access_token: item.access_token });
  await upsertAccounts(item, acc.data.accounts);

  const { data: accRows } = await admin.from('accounts').select('id, plaid_account_id').eq('item_id', item.item_id);
  const accMap = Object.fromEntries((accRows || []).map((a) => [a.plaid_account_id, a.id]));

  const { data: rules } = await admin.from('category_rules').select('merchant, category').eq('user_id', item.user_id);
  const ruleMap = Object.fromEntries((rules || []).map((r) => [r.merchant, r.category]));

  let cursor = item.cursor || undefined;
  const added = [], modified = [], removed = [];
  let hasMore = true;
  while (hasMore) {
    const r = await plaid.transactionsSync({ access_token: item.access_token, cursor, count: 500 });
    added.push(...r.data.added);
    modified.push(...r.data.modified);
    removed.push(...r.data.removed);
    hasMore = r.data.has_more;
    cursor = r.data.next_cursor;
  }

  const changed = [...added, ...modified];

  // Keep categories the user picked by hand
  const manual = {};
  for (const ids of chunk(changed.map((t) => t.transaction_id), 200)) {
    const { data } = await admin.from('transactions').select('plaid_transaction_id, category')
      .in('plaid_transaction_id', ids).eq('is_manual_category', true);
    for (const row of data || []) manual[row.plaid_transaction_id] = row.category;
  }

  const rows = changed.filter((t) => accMap[t.account_id]).map((t) => {
    const merchant = t.merchant_name || t.name || '';
    const isManual = t.transaction_id in manual;
    return {
      user_id: item.user_id,
      account_id: accMap[t.account_id],
      plaid_transaction_id: t.transaction_id,
      name: t.name || merchant || 'Transaction',
      merchant_name: t.merchant_name,
      amount: t.amount,
      date: t.date,
      pending: t.pending,
      plaid_category: t.personal_finance_category?.detailed || null,
      category: isManual ? manual[t.transaction_id] : (ruleMap[merchantKey(merchant)] || categorizePlaid(t.personal_finance_category, merchant)),
      is_manual_category: isManual,
    };
  });

  for (const part of chunk(rows, 500)) {
    const { error } = await admin.from('transactions').upsert(part, { onConflict: 'plaid_transaction_id' });
    if (error) throw error;
  }
  for (const ids of chunk(removed.map((r) => r.transaction_id), 200)) {
    await admin.from('transactions').delete().in('plaid_transaction_id', ids);
  }

  await admin.from('plaid_items').update({ cursor, last_synced_at: new Date().toISOString() }).eq('id', item.id);
  return { added: added.length, modified: modified.length, removed: removed.length };
}
