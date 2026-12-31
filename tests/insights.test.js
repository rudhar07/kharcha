'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { CURRENCIES } = require(path.join(__dirname, '..', 'js', 'core.js'));
const I = require(path.join(__dirname, '..', 'js', 'insights.js'));

const cats = [{ id: 'f', name: 'Food', emoji: '🍔' }, { id: 'c', name: 'Cab', emoji: '🚕' }];
const e = (date, share, catId = 'f') => ({ date, share, catId });
const run = (entries, code) => {
  globalThis.KharchaCur = CURRENCIES[code];
  try { return I.compute({ entries, categories: cats, today: '2026-12-20', from: '2026-11-01', to: '2026-12-01' }).map((x) => x.text); }
  finally { delete globalThis.KharchaCur; }
};

test('currencies: every one has a scale for amount thresholds', () => {
  for (const [code, c] of Object.entries(CURRENCIES)) assert.ok(c.scale > 0, code);
  assert.equal(CURRENCIES.INR.scale, 1);
});

test('insights: one big spend shows for a $60 month in dollars, not for ₹60 in rupees', () => {
  const entries = [e('2026-11-03', 5), e('2026-11-05', 5), e('2026-11-08', 5), e('2026-11-10', 5), e('2026-11-12', 40, 'c')];
  assert.ok(run(entries, 'USD').some((t) => t === 'One Cab spend of $40 is 67% of that month'));
  assert.ok(!run(entries, 'INR').some((t) => /One Cab spend/.test(t)));
});

test('insights: a category move needs to matter in your currency', () => {
  const prev = [e('2026-10-02', 2), e('2026-10-04', 2)];
  const cur = [e('2026-11-02', 2), e('2026-11-04', 2), e('2026-11-06', 2), e('2026-11-08', 2), e('2026-11-10', 2), e('2026-11-12', 4)];
  // $14 food vs $4: up $10, a real move in dollars, nothing in rupees
  assert.ok(run(prev.concat(cur), 'USD').some((t) => t === 'Food is up $10 vs the month before'));
  assert.ok(!run(prev.concat(cur), 'INR').some((t) => /Food is up/.test(t)));
  // and ¥290 more on food is not a move worth a line in yen
  const yen = prev.map((x) => ({ ...x, share: 100 })).concat(cur.map((x) => ({ ...x, share: x.share * 35 })));
  assert.ok(run(yen, 'INR').some((t) => /Food is up/.test(t)));
  assert.ok(!run(yen, 'JPY').some((t) => /Food is up/.test(t)));
});

test('insights: amounts under 100 keep their cents, bigger ones are whole', () => {
  const entries = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map((d) => e(d, 3.5));
  assert.ok(run(entries, 'USD').some((t) => t === 'A typical Food day costs $3.50'));
  const big = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map((d) => e(d, 250.4));
  assert.ok(run(big, 'INR').some((t) => t === 'A typical Food day costs ₹250'));
});

test('insights: yen amounts under 100 are whole too, with no decimals', () => {
  const entries = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map((d) => e(d, 3.5));
  assert.ok(run(entries, 'JPY').some((t) => t === 'A typical Food day costs ¥4'));
  assert.ok(!run(entries, 'KRW').some((t) => /\d\.\d/.test(t)));
});
