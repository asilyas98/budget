import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStatus, summarize, isNotificationDue } from '../src/lib/budget.js';
import { categorizePlaid } from '../src/lib/categories.js';

test('status colors: green / orange / red', () => {
  assert.equal(getStatus(100, 500), 'green');   // 20%
  assert.equal(getStatus(399, 500), 'green');   // 79.8%
  assert.equal(getStatus(400, 500), 'orange');  // 80%
  assert.equal(getStatus(499, 500), 'orange');
  assert.equal(getStatus(500, 500), 'red');     // at limit
  assert.equal(getStatus(650, 500), 'red');
  assert.equal(getStatus(50, 0), 'none');
  assert.equal(getStatus(350, 500, 70), 'orange'); // custom threshold
});

test('summarize excludes income/transfers, nets refunds', () => {
  const txs = [
    { amount: 200, category: 'Dining' },
    { amount: 60, category: 'Dining' },
    { amount: -20, category: 'Dining' },          // refund
    { amount: -3000, category: 'Income' },
    { amount: 500, category: 'Transfer' },        // credit card payment
    { amount: 90, category: 'Groceries' },
  ];
  const s = summarize(txs, [{ category: 'Dining', monthly_limit: 200 }, { category: 'Groceries', monthly_limit: 400 }], null);
  assert.equal(s.totalSpent, 330);
  assert.equal(s.income, 3000);
  assert.equal(s.totalLimit, 600);
  const dining = s.categories.find((c) => c.category === 'Dining');
  assert.equal(dining.spent, 240); assert.equal(dining.status, 'red');
  assert.equal(s.categories.find((c) => c.category === 'Groceries').status, 'green');
  assert.equal(s.over.length, 1);
  const s2 = summarize(txs, [], 400);
  assert.equal(s2.status, 'orange'); // 330/400 = 82.5%
});

test('plaid category mapping', () => {
  assert.equal(categorizePlaid({ primary: 'FOOD_AND_DRINK', detailed: 'FOOD_AND_DRINK_GROCERIES' }), 'Groceries');
  assert.equal(categorizePlaid({ primary: 'FOOD_AND_DRINK', detailed: 'FOOD_AND_DRINK_RESTAURANT' }), 'Dining');
  assert.equal(categorizePlaid({ primary: 'LOAN_PAYMENTS', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' }), 'Transfer');
  assert.equal(categorizePlaid({ primary: 'RENT_AND_UTILITIES', detailed: 'RENT_AND_UTILITIES_RENT' }), 'Housing');
  assert.equal(categorizePlaid({ primary: 'ENTERTAINMENT', detailed: 'X' }, 'Netflix'), 'Subscriptions');
  assert.equal(categorizePlaid(null), 'Other');
});

test('notification frequency', () => {
  const now = new Date('2026-11-24T14:00:00Z');
  const ago = (h) => new Date(now - h * 36e5).toISOString();
  assert.equal(isNotificationDue('off', null, now), false);
  assert.equal(isNotificationDue('daily', null, now), true);
  assert.equal(isNotificationDue('daily', ago(24), now), true);
  assert.equal(isNotificationDue('daily', ago(23.9), now), true);   // cron jitter
  assert.equal(isNotificationDue('every_other_day', ago(24), now), false);
  assert.equal(isNotificationDue('every_other_day', ago(48), now), true);
  assert.equal(isNotificationDue('weekly', ago(144), now), false);
  assert.equal(isNotificationDue('weekly', ago(168), now), true);
});
