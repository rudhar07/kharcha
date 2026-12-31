'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const K = require(path.join(__dirname, '..', 'js', 'core.js'));

const { r2, amountValue, isExpr, parseSms, shareOf, clean, fresh, firstGrapheme, ymd, parseYmd, addDays, dayDiff, nextMonthly } = K;

// a small valid saved state
function sample() {
  return {
    v: 1,
    categories: [
      { id: 'cat1', emoji: '🍔', name: 'Food', lastSplit: 2, budget: 3000 },
      { id: 'cat2', emoji: '🛺', name: 'Auto', lastSplit: 1 },
      { id: 'cat3', emoji: '📦', name: 'Old', lastSplit: 1, archived: true },
    ],
    entries: [
      { id: 'e1', ts: 1, date: '2026-12-01', total: 197, split: 2, share: 98.5, catId: 'cat1', mode: 'upi', note: 'Biryani', paidAll: true, iOwe: false, owedBy: 'Rahul', owedAmt: 98.5, settled: false },
      { id: 'e2', ts: 2, date: '2026-12-02', total: 80, split: 1, share: 80, catId: 'cat2', mode: 'cash', note: '', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, tripId: 'trip1' },
      { id: 'e3', ts: 3, date: '2026-12-03', total: 500, split: 5, share: 100, catId: 'cat1', mode: 'card', note: 'Pizza', paidAll: false, iOwe: true, owedBy: 'Riya', owedAmt: 100, settled: true, custom: 'shares', parts: [1, 4] },
      { id: 'e4', ts: 4, date: '2026-12-04', total: 300, split: 3, share: 120, catId: 'cat1', mode: 'upi', note: '', paidAll: true, iOwe: false, owedBy: 'Sam', owedAmt: 180, settled: false, custom: 'exact', recurringId: 'rec1' },
    ],
    recurring: [
      { id: 'rec1', catId: 'cat1', total: 300, split: 3, share: 120, mode: 'upi', note: 'Wifi', paidAll: true, iOwe: false, owedBy: 'Sam', day: 5, next: '2027-01-05', custom: 'exact' },
    ],
    trips: [{ id: 'trip1', name: 'Goa', ts: 10, closed: true }],
    goals: [
      { id: 'g1', emoji: '✈️', name: 'Trip', target: 20000, ts: 5, by: '2027-06-01', done: 7, log: [{ ts: 6, date: '2026-12-10', amt: 500 }, { ts: 7, date: '2026-12-11', amt: -100.5 }] },
    ],
    favs: [
      { id: 'f1', name: 'Paradise Biryani', catId: 'cat1', total: 450, split: 3, share: 150, mode: 'upi' },
      { id: 'f2', name: 'Office auto', catId: 'cat1', total: 400, split: 5, share: 80, mode: 'cash', custom: 'shares', parts: [1, 4] },
    ],
    payments: [],
    settledPayments: [],
    settings: { budget: 15000, theme: 'dark', lastMode: 'card', currency: 'INR', upi: 'me@upi', accent: 'green', swipeHinted: true, lastBackup: 0, lastBackupCount: 0, cel: ['streak:7', 'goal:g1'], remindAt: '21:30', budgetLog: { '2026-11': 15000 } },
  };
}
const minimal = (over = {}) => ({ v: 1, entries: [], categories: [{ id: 'c', name: 'X' }], settings: {}, ...over });

/* ---------------- amountValue / isExpr ---------------- */
test('amountValue: sums and differences on the keypad string', () => {
  assert.equal(amountValue('120+77'), 197);
  assert.equal(amountValue('100-30.5'), 69.5);
  assert.equal(amountValue('120+77-10'), 187);
  assert.equal(amountValue('0.1+0.2'), 0.3);
});
test('amountValue: empty, trailing operator, leading dot', () => {
  assert.equal(amountValue(''), 0);
  assert.equal(amountValue(null), 0);
  assert.equal(amountValue(undefined), 0);
  assert.equal(amountValue('5+'), 5);
  assert.equal(amountValue('5-'), 5);
  assert.equal(amountValue('.5'), 0.5);
  assert.equal(amountValue('+5'), 5);
});
test('amountValue: can go negative (UI clamps it), rounds to paise', () => {
  assert.equal(amountValue('5-10'), -5);
  assert.equal(amountValue('10.555'), 10.56);
  assert.equal(amountValue('1.2.3'), 1.2);
});
test('isExpr', () => {
  assert.equal(isExpr('120+77'), true);
  assert.equal(isExpr('100-3'), true);
  assert.equal(isExpr('5+'), true);
  assert.equal(isExpr('120'), false);
  assert.equal(isExpr('12.5'), false);
  assert.equal(isExpr(''), false);
  assert.equal(isExpr(null), false);
});

/* ---------------- parseSms ---------------- */
test('parseSms: bank debit SMS to a merchant', () => {
  assert.deepEqual(parseSms('Rs.249.00 debited from a/c XX1234 on 12-12-26 to SWIGGY. Ref 634512345678'), { amount: 249, note: 'SWIGGY' });
});
test('parseSms: card spend with INR and commas', () => {
  assert.deepEqual(parseSms('INR 1,240.50 spent on card XX9876 at AMAZON on 12-Dec-26. Avl Lmt INR 50,000'), { amount: 1240.5, note: 'AMAZON' });
});
test('parseSms: rupee sign with a space, UPI', () => {
  assert.deepEqual(parseSms('₹ 80 paid to RAPIDO via UPI'), { amount: 80, note: 'RAPIDO' });
});
test('parseSms: multi-word payee stops before "on"', () => {
  assert.deepEqual(parseSms('Sent Rs.500 to Rahul Kumar on 01-01 UPI Ref 1234'), { amount: 500, note: 'Rahul Kumar' });
});
test('parseSms: bare decimal amount with "towards"', () => {
  assert.deepEqual(parseSms('You have paid 349.00 towards Airtel.'), { amount: 349, note: 'Airtel' });
});
test('parseSms: amount only, no payee', () => {
  assert.deepEqual(parseSms('Rs 1,00,000 debited'), { amount: 100000, note: '' });
});
test('parseSms: nothing usable', () => {
  assert.equal(parseSms(''), null);
  assert.equal(parseSms(null), null);
  assert.equal(parseSms('Your a/c is credited'), null);
  assert.equal(parseSms('Rs. 0 debited'), null);
  assert.equal(parseSms('Rs.100000000 debited'), null);
});

test('parseSms: payee is not the end of a word ("Zomato credited")', () => {
  assert.equal(parseSms('ICICI Bank Acct XX123 debited for Rs 450.00 on 12-Dec-24; Zomato credited. UPI:434512345678').note, 'Zomato');
});
test('parseSms: shop from an ICICI "; X credited" SMS or from a UPI ID', () => {
  assert.equal(parseSms('ICICI Bank Acct XX123 debited for Rs 540.00 on 05-Jan-27; DOMINOS PIZZA credited. UPI:400512345678.').note, 'DOMINOS PIZZA');
  assert.equal(parseSms('Rs.249.00 debited from A/c XX1234 on 05-01-27 to VPA swiggy@icici (UPI Ref No 400112345678)').note, 'swiggy');
  assert.equal(parseSms('Rs 1,200.00 debited from A/c no. XX1234 to blinkit@hdfcbank on 05-01-27. Ref: 400512345678').note, 'blinkit');
  // a QR code or phone number ID says nothing about the shop
  assert.equal(parseSms('Rs 80 debited from A/c XX1234 to paytmqr2810050501@paytm on 05-01-27').note, '');
  assert.equal(parseSms('Rs 80 debited from A/c XX1234 to 9876543210@ybl on 05-01-27').note, '');
  // your own UPI ID, the one paid from, is not the shop
  assert.equal(parseSms('Rs 50 debited from me@okaxis on 05-01-27').note, '');
  // the payee named in words still wins
  assert.equal(parseSms('Rs 80 paid to Chaayos via UPI from me@okaxis').note, 'Chaayos');
});
test('parseSms: skips the balance named before the amount', () => {
  assert.deepEqual(parseSms('Avl Bal Rs 12,000.00 after debit of Rs 300.00 at DMART'), { amount: 300, note: 'DMART' });
  assert.equal(parseSms('Avl Bal: Rs 5,000.00'), null);
  assert.equal(parseSms('Rs 1,000 debited. Avl Bal Rs 5,000').amount, 1000);
});
test('parseSms: SBI UPI debit with no rupee sign, and Rs:', () => {
  assert.deepEqual(parseSms('Dear UPI user A/C X1234 debited by 200.0 on date 12Dec24 trf to UBER INDIA Refno 434512345678. If not u? call 1800111109. -SBI'), { amount: 200, note: 'UBER INDIA' });
  assert.equal(parseSms('A/c debited for Rs:450 on 12-12').amount, 450);
});
test('parseSms: money coming in is flagged as a credit', () => {
  assert.equal(parseSms('Dear SBI UPI User, ur A/cX1234 credited by Rs500 on 12Dec24 by (Ref no 434512345678)').credit, true);
  assert.equal(parseSms('You have received Rs 200 from Rahul on GPay').credit, true);
  assert.equal(parseSms('ICICI Bank Acct XX123 debited for Rs 450.00 on 12-Dec-24; Zomato credited.').credit, undefined);
  assert.equal(parseSms('Refund of Rs.499.00 for your purchase at AMAZON has been credited to your HDFC Card XX1234').credit, true);
  assert.equal(parseSms('Rs 250.00 refunded to your account for the failed transaction paid to Zomato').credit, true);
  assert.equal(parseSms('Rs 500 debited from A/c XX1234 for a refund to customer').credit, undefined);
});
test('parseSms: a spend that mentions its cashback is still a spend', () => {
  assert.equal(parseSms('Txn of Rs 450 on card XX12 at SWIGGY. Cashback of Rs 45 credited.').credit, undefined);
  assert.equal(parseSms('INR 2,000.00 used on Credit Card XX12 at AMAZON. Cashback received Rs 20').credit, undefined);
  assert.equal(parseSms('Cashback of Rs 50 credited to your Paytm wallet').credit, true);
});

/* ---------------- shareOf ---------------- */
test('shareOf: even split', () => {
  assert.equal(shareOf({ split: 1 }, 197), 197);
  assert.equal(shareOf({ split: 2 }, 197), 98.5);
  assert.equal(shareOf({ split: 3 }, 100), 33.33);
  assert.equal(shareOf({ split: 7 }, 1000), 142.86);
});
test('shareOf: exact custom', () => {
  assert.equal(shareOf({ custom: 'exact', exactStr: '120', split: 3 }, 300), 120);
  assert.equal(shareOf({ custom: 'exact', exactStr: '12.345', split: 3 }, 300), 12.35);
  assert.equal(shareOf({ custom: 'exact', exactStr: '', split: 3 }, 300), 0);
  assert.equal(shareOf({ custom: 'exact', exactStr: '-5', split: 3 }, 300), 0);
  assert.equal(shareOf({ custom: 'exact', exactStr: 'abc', split: 3 }, 300), 0);
});
test('shareOf: exact share typed with a comma', () => {
  assert.equal(shareOf({ custom: 'exact', exactStr: '12,50', split: 2 }, 30), 12.5);
  assert.equal(shareOf({ custom: 'exact', exactStr: '12,5', split: 2 }, 30), 12.5);
  assert.equal(shareOf({ custom: 'exact', exactStr: '1,500', split: 2 }, 3000), 1500);
  assert.equal(shareOf({ custom: 'exact', exactStr: '1,00,000', split: 2 }, 300000), 100000);
});
test('shareOf: shares custom', () => {
  assert.equal(shareOf({ custom: 'shares', partsMe: 1, partsOthers: 4, split: 5 }, 500), 100);
  assert.equal(shareOf({ custom: 'shares', partsMe: 2, partsOthers: 1, split: 3 }, 100), 66.67);
  assert.equal(shareOf({ custom: 'shares', partsMe: 1, partsOthers: 1, split: 2 }, 197), 98.5);
});

/* ---------------- penny reconciliation through clean() ---------------- */
test('clean: paidAll share + owedAmt reconciles to the total, share = r2(total/split)', () => {
  const cases = [[100, 3], [197, 2], [1000, 7], [0.01, 2], [10, 3], [0.05, 3], [99.99, 4], [1234.56, 9], [1, 50]];
  for (const [total, split] of cases) {
    const out = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total, split, paidAll: true, owedBy: 'A' }] }));
    const e = out.entries[0];
    assert.equal(e.share, r2(total / split), `share ${total}/${split}`);
    assert.equal(e.owedAmt, r2(total - e.share), `owed ${total}/${split}`);
    assert.equal(r2(e.share + e.owedAmt), total, `reconcile ${total}/${split}`);
    assert.equal(e.paidAll, true);
  }
});
test('clean: reconciliation holds across a sweep of totals and splits', () => {
  for (let paise = 1; paise <= 5000; paise += 37) {
    const total = paise / 100 + 100;
    for (let split = 2; split <= 12; split++) {
      const e = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total, split, paidAll: true }] })).entries[0];
      assert.equal(r2(e.share + e.owedAmt), r2(total), `${total}/${split}`);
    }
  }
});
test('clean: the stored share is ignored for an even split and recomputed', () => {
  const e = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 100, split: 3, share: 50 }] })).entries[0];
  assert.equal(e.share, 33.33);
});
test('clean: custom exact keeps the given share when valid, else falls back to even', () => {
  const ok = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 300, split: 3, share: 120, custom: 'exact', paidAll: true }] })).entries[0];
  assert.equal(ok.share, 120);
  assert.equal(ok.owedAmt, 180);
  const bad = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 300, split: 3, share: 400, custom: 'exact' }] })).entries[0];
  assert.equal(bad.share, 100);
  // a custom share equal to the total is not "shared", so paidAll is dropped
  const whole = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 300, split: 3, share: 300, custom: 'exact', paidAll: true, owedBy: 'X' }] })).entries[0];
  assert.equal(whole.paidAll, false);
  assert.equal(whole.owedBy, '');
  assert.equal(whole.owedAmt, 0);
});
test('clean: iOwe owes your share; paidAll wins over iOwe', () => {
  const e = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 100, split: 4, iOwe: true, owedBy: 'Riya' }] })).entries[0];
  assert.equal(e.iOwe, true);
  assert.equal(e.owedAmt, 25);
  const both = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 100, split: 4, iOwe: true, paidAll: true }] })).entries[0];
  assert.equal(both.paidAll, true);
  assert.equal(both.iOwe, false);
  const solo = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 100, split: 1, paidAll: true, settled: true, owedBy: 'Z' }] })).entries[0];
  assert.deepEqual([solo.paidAll, solo.iOwe, solo.settled, solo.owedBy, solo.owedAmt], [false, false, false, '', 0]);
});

/* ---------------- clean(): rejection ---------------- */
test('clean: rejects garbage, null and wrong versions', () => {
  for (const bad of [null, undefined, 0, '', 'x', [], {}, 42, { v: 2, entries: [], categories: [{ id: 'c' }], settings: {} },
    { v: '1', entries: [], categories: [{ id: 'c' }], settings: {} },
    { v: 1, entries: {}, categories: [{ id: 'c' }], settings: {} },
    { v: 1, entries: [], categories: 'nope', settings: {} },
    { v: 1, entries: [], categories: [{ id: 'c' }] },
    { v: 1, entries: [], categories: [{ id: 'c' }], settings: 'dark' },
    { v: 1, entries: [], categories: [], settings: {} },
    { v: 1, entries: [], categories: [{ id: 'c', archived: true }], settings: {} },
    { v: 1, entries: [], categories: [{ id: 'bad id!' }], settings: {} }]) {
    assert.equal(clean(bad), null, JSON.stringify(bad));
  }
});
test('clean: drops entries with no usable amount or date, keeps good ones', () => {
  const good = { id: 'ok', catId: 'c', date: '2026-12-01', total: 10, split: 1 };
  const out = clean(minimal({
    entries: [
      good, null, 'x', 5, { ...good, id: 'd1', date: 20261201 }, { ...good, id: 'd2', date: 'someday' },
      { ...good, id: 't1', total: 0 }, { ...good, id: 't2', total: -5 }, { ...good, id: 't3', total: NaN }, { ...good, id: 't4', total: Infinity }, { ...good, id: 't5', total: 1e8 }, { ...good, id: 't6', total: 'ten' },
    ],
  }));
  assert.equal(out.entries.length, 1);
  assert.equal(out.entries[0].id, 'ok');
});
test('clean: an older or hand-edited entry is kept: text numbers, number ids, other date formats, missing split', () => {
  const good = { catId: 'c', date: '2026-12-01', total: 10, split: 1 };
  const out = clean(minimal({
    entries: [
      { ...good, id: '' }, { ...good, id: 'has space' }, { ...good, id: 'x'.repeat(41) }, { ...good, id: 17, catId: 0 },
      { ...good, id: 'a', total: '120', share: ' 60 ', split: '2', ts: '5' },
      { ...good, id: 'b', date: '1/12/2026' }, { ...good, id: 'c', date: '2026/1/5' }, { ...good, id: 'd', date: '31-12-2026' },
      { ...good, id: 'e', date: '2026-12-01T10:30:00' }, { ...good, id: 'f', date: undefined, ts: new Date(2026, 6, 4, 12).getTime() },
      { ...good, id: 'g', split: undefined, share: 2.5 }, { ...good, id: 'h', split: 0 }, { ...good, id: 'i', split: 51 }, { ...good, id: 'j', split: 1.5 },
      { ...good, id: 'k', date: '31/02/2026', ts: 0 },
    ],
  }));
  assert.equal(out.entries.length, 14);
  const by = Object.fromEntries(out.entries.map((e) => [e.id, e]));
  assert.ok(out.entries.slice(0, 3).every((e) => /^[\w-]{1,40}$/.test(e.id) && e.total === 10));
  assert.equal(by['17'].total, 10);
  assert.deepEqual([by.a.total, by.a.share, by.a.split, by.a.ts], [120, 60, 2, 5]);
  assert.deepEqual([by.b.date, by.c.date, by.d.date, by.e.date, by.f.date], ['2026-12-01', '2026-01-05', '2026-12-31', '2026-12-01', '2026-07-04']);
  assert.deepEqual([by.g.split, by.h.split, by.i.split, by.j.split], [4, 1, 1, 1]);
  assert.equal(by.k, undefined);
  const s = clean(minimal({ settings: { budget: '15000', lastBackupCount: '4' }, categories: [{ id: 'c', budget: '500', lastSplit: '3' }], goals: [{ id: 9, target: '1000', log: [{ amt: '50', date: '5/12/2026' }] }] }));
  assert.equal(s.settings.budget, 15000);
  assert.equal(s.settings.lastBackupCount, 4);
  assert.deepEqual([s.categories[0].budget, s.categories[0].lastSplit], [500, 3]);
  assert.deepEqual(s.goals[0], { id: '9', emoji: '🎯', name: 'My goal', target: 1000, ts: 0, log: [{ ts: 0, date: '2026-12-05', amt: 50 }] });
  assert.deepEqual(clean(out), out);
});
test('clean: entry fields get safe defaults', () => {
  const e = clean(minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 10.005, split: 1, mode: 'bitcoin', ts: 'now', note: 7, recurringId: 'bad id', tripId: '', parts: [1, 2] }] })).entries[0];
  assert.equal(e.total, r2(10.005));
  assert.equal(e.mode, 'upi');
  assert.equal(e.ts, 0);
  assert.equal(e.note, '');
  assert.equal('recurringId' in e, false);
  assert.equal('tripId' in e, false);
  assert.equal('custom' in e, false);
  assert.equal('parts' in e, false);
});
test('clean: shares parts kept only when valid', () => {
  const base = { id: 'e', catId: 'c', date: '2026-12-01', total: 500, split: 5, share: 100, custom: 'shares' };
  assert.deepEqual(clean(minimal({ entries: [{ ...base, parts: [1, 4, 9] }] })).entries[0].parts, [1, 4]);
  assert.equal('parts' in clean(minimal({ entries: [{ ...base, parts: [0, 4] }] })).entries[0], false);
  assert.equal('parts' in clean(minimal({ entries: [{ ...base, parts: 'x' }] })).entries[0], false);
  assert.equal('parts' in clean(minimal({ entries: [{ ...base, custom: 'exact', parts: [1, 4] }] })).entries[0], false);
});

/* ---------------- clean(): settings enums ---------------- */
test('clean: clamps settings enums and values', () => {
  const s = clean(minimal({ settings: { budget: -5, theme: 'neon', lastMode: 'cheque', upi: '  ' + 'u'.repeat(80), accent: 'red', swipeHinted: 'yes', cel: ['ok:1', 5, 'bad cel', ...Array.from({ length: 70 }, (_, i) => `c${i}`)], remindAt: '24:00' } })).settings;
  assert.equal(s.budget, 0);
  assert.equal(s.theme, 'auto');
  assert.equal(s.lastMode, 'upi');
  assert.equal(s.upi, 'u'.repeat(58));
  assert.equal(s.accent, 'orange');
  assert.equal(s.swipeHinted, true);
  assert.equal(s.cel.length, 60);
  assert.equal(s.cel[59], 'c69');
  assert.ok(s.cel.every((x) => typeof x === 'string' && /^[\w:-]{1,40}$/.test(x)));
  assert.equal(s.remindAt, '22:00');
  assert.deepEqual(Object.keys(s).sort(), ['accent', 'budget', 'budgetLog', 'cel', 'currency', 'lastBackup', 'lastBackupCount', 'lastMode', 'remindAt', 'swipeHinted', 'theme', 'upi']);
});
test('clean: keeps valid settings', () => {
  const s = clean(minimal({ settings: { budget: 15000.6, theme: 'light', lastMode: 'cash', accent: 'purple', remindAt: '07:05', junk: 1 } })).settings;
  assert.equal(s.budget, 15001);
  assert.equal(s.theme, 'light');
  assert.equal(s.lastMode, 'cash');
  assert.equal(s.accent, 'purple');
  assert.equal(s.remindAt, '07:05');
  assert.equal('junk' in s, false);
  for (const t of ['9:00', '12:60', 'noon', 900]) assert.equal(clean(minimal({ settings: { remindAt: t } })).settings.remindAt, '22:00');
});

test('clean: budgetLog keeps valid months and budgets, the last 24', () => {
  const log = { '2026-11': 15000, '2026-12': 0, '2026-13': 5, 'nov': 5, '2026-10': -1, '2026-09': 99.5, '2026-08': '500', '2026-07': 1e8 };
  for (let m = 1; m <= 12; m++) log[`2024-${String(m).padStart(2, '0')}`] = m;
  for (let m = 1; m <= 12; m++) log[`2025-${String(m).padStart(2, '0')}`] = m * 10;
  const s = clean(minimal({ settings: { budgetLog: log } })).settings;
  assert.equal(Object.keys(s.budgetLog).length, 24);
  assert.equal(s.budgetLog['2026-11'], 15000);
  assert.equal(s.budgetLog['2026-12'], 0);
  assert.equal('2024-01' in s.budgetLog, false);
  assert.equal(s.budgetLog['2025-01'], 10);
  for (const k of ['2026-13', 'nov', '2026-10', '2026-09', '2026-08', '2026-07']) assert.equal(k in s.budgetLog, false);
  for (const b of [null, [], 'x', 5]) assert.deepEqual(clean(minimal({ settings: { budgetLog: b } })).settings.budgetLog, {});
});
test('logBudget: remembers the budget in place this month, without touching past months', () => {
  const st = { budget: 15000 };
  assert.equal(K.logBudget(st, '2026-11'), true);
  assert.equal(K.logBudget(st, '2026-11'), false);
  st.budget = 20000;
  assert.equal(K.logBudget(st, '2026-12'), true);
  assert.deepEqual(st.budgetLog, { '2026-11': 15000, '2026-12': 20000 });
  st.budget = 0;
  K.logBudget(st, '2026-12');
  assert.equal(st.budgetLog['2026-12'], 0);
  assert.deepEqual(clean(minimal({ settings: st })).settings.budgetLog, st.budgetLog);
});

/* ---------------- clean(): goals, recurring, trips, categories ---------------- */
test('clean: goals keep valid fields and drop bad ones', () => {
  const out = clean(minimal({
    goals: [
      { id: 'g1', target: 1000.4, emoji: '', name: '   ', log: [{ amt: 100, date: '2026-12-01', ts: 1 }, { amt: 0, date: '2026-12-01' }, { amt: 5, date: 'today' }, { amt: 1e8, date: '2026-12-01' }, null, { amt: -20.555, date: '2026-12-02' }], by: 'soon', done: 'yes' },
      { id: 'g2', target: 0 }, { id: 'g3', target: 1e8 }, { id: 'bad id', target: 5 }, null,
      ...Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, target: 10 })),
    ],
  }));
  assert.equal(out.goals.length, 30);
  const g = out.goals[0];
  assert.deepEqual(g, { id: 'g1', emoji: '🎯', name: 'My goal', target: 1000, ts: 0, log: [{ ts: 1, date: '2026-12-01', amt: 100 }, { ts: 0, date: '2026-12-02', amt: r2(-20.555) }] });
  const kept = clean(minimal({ goals: [{ id: 'g', target: 50, by: '2027-01-01', done: 123 }] })).goals[0];
  assert.equal(kept.by, '2027-01-01');
  assert.equal(kept.done, 123);
});
test('clean: recurring keeps valid fields and drops bad ones', () => {
  const r = { id: 'r1', catId: 'c', total: 600, split: 2, share: 300, day: 5, next: '2027-01-05', mode: 'card', paidAll: true, iOwe: true, owedBy: 'Sam', custom: 'shares', parts: [1, 1] };
  const out = clean(minimal({
    recurring: [r, { ...r, id: 'r2', day: 32 }, { ...r, id: 'r3', day: 0 }, { ...r, id: 'r4', share: 700 }, { ...r, id: 'r5', next: 'Jan 5' }, { ...r, id: 'r6', share: 0 }, { ...r, id: 'r7', split: 0 }, null],
  }));
  assert.equal(out.recurring.length, 1);
  assert.deepEqual(out.recurring[0], { id: 'r1', catId: 'c', total: 600, split: 2, share: 300, mode: 'card', note: '', paidAll: true, iOwe: false, owedBy: 'Sam', day: 5, next: '2027-01-05', custom: 'shares', parts: [1, 1] });
  assert.equal(clean(minimal({ recurring: 'nope' })).recurring.length, 0);
  assert.equal(clean(minimal({ recurring: [{ ...r, mode: 'x', custom: 'weird' }] })).recurring[0].mode, 'upi');
  assert.equal('custom' in clean(minimal({ recurring: [{ ...r, custom: 'weird' }] })).recurring[0], false);
});
test('clean: weekly repeats keep a weekday; older ones take the weekday of their next date without moving it', () => {
  const r = { id: 'r1', catId: 'c', total: 90, split: 1, share: 90, day: 26, next: '2027-01-02', freq: 'weekly' }; // Saturday, no weekday saved
  const old = clean(minimal({ recurring: [r] })).recurring[0];
  assert.equal(old.wday, 6);
  assert.equal(old.next, '2027-01-02');
  assert.equal(old.day, 26);
  assert.equal(clean(minimal({ recurring: [{ ...r, wday: 1 }] })).recurring[0].wday, 1);
  assert.equal(clean(minimal({ recurring: [{ ...r, wday: 0 }] })).recurring[0].wday, 0);
  assert.equal(clean(minimal({ recurring: [{ ...r, wday: '3' }] })).recurring[0].wday, 3);
  [7, -1, 2.5, 'Mon', null].forEach((w) => assert.equal(clean(minimal({ recurring: [{ ...r, wday: w }] })).recurring[0].wday, 6));
  // a monthly one never carries a weekday
  assert.equal('wday' in clean(minimal({ recurring: [{ ...r, freq: undefined, wday: 2 }] })).recurring[0], false);
  // migrating doesn't change when the next one is added, nor the ones after
  assert.deepEqual(K.repeatsDueBy(old, '2027-01-16'), ['2027-01-02', '2027-01-09', '2027-01-16']);
  assert.deepEqual(clean(clean(minimal({ recurring: [r] }))).recurring[0], old);
});
test('clean: categories and trips', () => {
  const out = clean(minimal({
    categories: [{ id: 'c', emoji: '🍕🍔', name: '  Pizza  ', lastSplit: 99, budget: -1 }, { id: 'd', budget: 499.5, archived: 1 }, { name: 'no id' }],
    trips: [{ id: 't', name: '', ts: 'x', closed: 0 }, { id: 'bad id' }],
  }));
  assert.deepEqual(out.categories, [{ id: 'c', emoji: '🍕', name: 'Pizza', lastSplit: 1 }, { id: 'd', emoji: '📦', name: 'Category', lastSplit: 1, budget: 500, archived: true }]);
  assert.deepEqual(out.trips, [{ id: 't', name: 'Trip', ts: 0 }]);
});
test('clean: a trip keeps when it was last picked for an entry, and drops a bad value', () => {
  const out = clean(minimal({ trips: [{ id: 'a', name: 'Goa', ts: 5, used: 1800000000000 }, { id: 'b', name: 'Ooty', ts: 5, used: 'x' }, { id: 'c', name: 'Pune', ts: 5, used: -3 }] }));
  assert.equal(out.trips[0].used, 1800000000000);
  assert.equal('used' in out.trips[1], false);
  assert.equal('used' in out.trips[2], false);
});
test('clean: HTML in names stays a plain string, sliced to its max length', () => {
  const evil = '<img src=x onerror=alert(1)>'.repeat(10);
  const out = clean(minimal({
    categories: [{ id: 'c', name: evil, emoji: '<b>' }],
    entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 10, split: 2, paidAll: true, note: evil, owedBy: evil }],
    trips: [{ id: 't', name: evil }],
    goals: [{ id: 'g', target: 5, name: evil }],
  }));
  assert.equal(out.categories[0].name, evil.slice(0, 24));
  assert.equal(out.categories[0].emoji, '<');
  assert.equal(out.entries[0].note, evil.slice(0, 140));
  assert.equal(out.entries[0].owedBy, evil.slice(0, 40));
  assert.equal(out.trips[0].name, evil.slice(0, 30));
  assert.equal(out.goals[0].name, evil.slice(0, 30));
  assert.equal(typeof out.entries[0].note, 'string');
});

/* ---------------- clean(): round trips ---------------- */
test('clean: a valid state passes through unchanged', () => {
  const s = sample();
  assert.deepEqual(clean(s), s);
});
test('clean: idempotent, also through JSON', () => {
  for (const input of [sample(), fresh(), minimal({ entries: [{ id: 'e', catId: 'c', date: '2026-12-01', total: 100, split: 3, paidAll: true, junk: 1 }] })]) {
    const once = clean(input);
    assert.ok(once);
    assert.deepEqual(clean(once), once);
    assert.deepEqual(clean(JSON.parse(JSON.stringify(once))), once);
  }
});
test('fresh(): a new state is valid and has the default categories', () => {
  const f = clean(fresh());
  assert.equal(f.categories.length, K.DEFAULT_CATS.length);
  assert.equal(f.entries.length, 0);
});

/* ---------------- small helpers ---------------- */
test('dates: ymd / parseYmd / addDays / dayDiff / nextMonthly', () => {
  assert.equal(ymd(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(ymd(parseYmd('2026-12-28')), '2026-12-28');
  assert.equal(ymd(addDays(parseYmd('2026-12-31'), 1)), '2027-01-01');
  assert.equal(ymd(addDays(parseYmd('2027-03-01'), -1)), '2027-02-28');
  assert.equal(dayDiff(parseYmd('2027-01-01'), parseYmd('2026-12-25')), 7);
  assert.equal(nextMonthly('2026-12-05', 5), '2027-01-05');
  assert.equal(nextMonthly('2027-01-31', 28), '2027-02-28');
  assert.equal(ymd(K.weekStart(parseYmd('2026-12-27'))), '2026-12-21'); // Sunday → Monday before
});
test('firstGrapheme keeps whole emoji', () => {
  assert.equal(firstGrapheme('👨‍👩‍👧 fam'), '👨‍👩‍👧');
  assert.equal(firstGrapheme('🛍️x'), '🛍️');
  assert.equal(firstGrapheme('  '), '');
  assert.equal(firstGrapheme(null), '');
});
test('r2 rounds to paise', () => {
  assert.equal(r2(1.005 * 100 / 100), r2(1.005));
  assert.equal(r2(33.333), 33.33);
  assert.equal(r2(0.1 + 0.2), 0.3);
});

test('clean: favourites keep their usual amount and drop broken ones', () => {
  const out = clean({ ...sample(), favs: [
    { id: 'ok', name: 'Chai tapri', catId: 'cat1', total: 20, split: 1, share: 20, mode: 'cash' },
    { id: 'bad1', name: 'x', catId: 'cat1', total: -5, split: 1, share: 1 },
    { id: 'bad2', name: 'x', catId: 'cat1', total: 100, split: 2, share: 200 },
    { name: 'no id', catId: 'cat1', total: 10, split: 1, share: 10 },
  ] });
  assert.deepEqual(out.favs.map((f) => f.id), ['ok']);
  assert.equal(out.favs[0].mode, 'cash');
});

test('clean: currency falls back to INR unless it is one Kharcha knows', () => {
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: 'USD' } }).settings.currency, 'USD');
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: 'XYZ' } }).settings.currency, 'INR');
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: '<b>' } }).settings.currency, 'INR');
});


test('clean: amounts that round to zero or to the limit are dropped at once, so a second clean changes nothing', () => {
  const d = { ...sample(),
    categories: [...sample().categories, { id: 'tiny', name: 'T', emoji: '🍔', budget: 0.4 }],
    entries: [{ id: 'e1', catId: 'cat1', date: '2026-12-01', total: 0.004, split: 1 }, { id: 'e2', catId: 'cat1', date: '2026-12-01', total: 99999999.999, split: 1 }],
    goals: [{ id: 'g1', name: 'G', target: 0.4, log: [] }, { id: 'g2', name: 'H', target: 100, log: [{ date: '2026-12-01', amt: 0.001 }, { date: '2026-12-01', amt: 99999999.999 }] }],
  };
  const once = clean(d);
  assert.equal(once.categories.find((c) => c.id === 'tiny').budget, undefined);
  assert.deepEqual(once.entries, []);
  assert.deepEqual(once.goals.map((g) => g.id), ['g2']);
  assert.deepEqual(once.goals[0].log, []);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(once))), once);
});

test('clean: a favourite keeps a note-length name, so it still matches its entry after a reload', () => {
  const name = 'x'.repeat(140);
  const out = clean({ ...sample(), favs: [{ id: 'f', name, catId: 'cat1', total: 20, split: 1, share: 20 }] });
  assert.equal(out.favs[0].name, name);
});

test('clean: drops budgets too big to show (1e8 and up), like entries', () => {
  const d = sample();
  d.settings.budget = 1e12;
  d.categories[0].budget = 1e8;
  const out = clean(d);
  assert.equal(out.settings.budget, 0);
  assert.equal('budget' in out.categories[0], false);
  d.settings.budget = 99999999; d.categories[0].budget = 5000;
  assert.equal(clean(d).settings.budget, 99999999);
  assert.equal(clean(d).categories[0].budget, 5000);
});

/* ---------------- clean(): hand-merged or older files ---------------- */
test('clean: the same id twice keeps both items, drops exact copies, first category and trip win', () => {
  const e = { id: 'e', catId: 'c', date: '2026-12-01', total: 10, split: 1 };
  const g = { id: 'g', target: 100, log: [] };
  const out = clean(minimal({
    categories: [{ id: 'c', name: 'Food' }, { id: 'c', name: 'Copy' }],
    trips: [{ id: 't', name: 'Goa' }, { id: 't', name: 'Copy' }],
    entries: [e, { ...e }, { ...e, total: 20 }, { ...e, total: 20 }],
    goals: [g, { ...g, name: 'Bike' }],
  }));
  assert.deepEqual(out.categories.map((c) => c.name), ['Food']);
  assert.deepEqual(out.trips.map((t) => t.name), ['Goa']);
  assert.deepEqual(out.entries.map((x) => x.total), [10, 20]);
  assert.equal(out.entries[0].id, 'e');
  assert.notEqual(out.entries[1].id, 'e');
  assert.deepEqual(out.goals.map((x) => x.name), ['My goal', 'Bike']);
  assert.notEqual(out.goals[1].id, 'g');
  assert.deepEqual(clean(out), out);
});
test('clean: entries and repeats of a missing category go to the real Other, favourites of it go', () => {
  const e = { catId: 'gone', date: '2026-12-01', total: 10, split: 1 };
  const r = { id: 'r', catId: 'gone', total: 50, split: 1, share: 50, day: 3, next: '2027-01-03' };
  const f = { id: 'f', name: 'x', catId: 'gone', total: 5, split: 1, share: 5 };
  const withOther = clean(minimal({ categories: [{ id: 'c', name: 'Food' }, { id: 'o', emoji: '📦', name: 'Other' }], entries: [{ ...e, id: 'a' }, { ...e, id: 'b', catId: undefined }], recurring: [r], favs: [f] }));
  assert.deepEqual(withOther.categories.map((c) => c.id), ['c', 'o']);
  assert.deepEqual(withOther.entries.map((x) => x.catId), ['o', 'o']);
  assert.equal(withOther.recurring[0].catId, 'o');
  assert.equal(withOther.favs.length, 0);
  // a removed Other comes back rather than a second one being made
  const archived = clean(minimal({ categories: [{ id: 'c', name: 'Food' }, { id: 'o', name: 'other', archived: true }], entries: [{ ...e, id: 'a' }] }));
  assert.deepEqual(archived.categories.map((c) => [c.id, !!c.archived]), [['c', false], ['o', false]]);
  assert.equal(archived.entries[0].catId, 'o');
  const none = clean(minimal({ categories: [{ id: 'c', name: 'Food' }], entries: [{ ...e, id: 'a' }] }));
  assert.deepEqual(none.categories.map((c) => c.name), ['Food', 'Other']);
  assert.equal(none.entries[0].catId, none.categories[1].id);
  assert.deepEqual(clean(none), none);
  // every category removed, entries still there: they get a live Other instead of the file being refused
  const allGone = clean(minimal({ categories: [{ id: 'c', name: 'Food', archived: true }], entries: [{ ...e, id: 'a', catId: 'c' }] }));
  assert.equal(allGone.entries.length, 1);
  assert.equal(allGone.categories.filter((c) => !c.archived).length, 1);
});

/* ---------------- backup round trip ---------------- */
// every feature in use, shaped exactly as the app writes it: a backup restored must come back identical
const everything = () => ({
  v: 1,
  categories: [
    { id: 'c1', emoji: '🍔', name: 'Food', lastSplit: 3, budget: 4000 },
    { id: 'c2', emoji: '🛺', name: 'Auto', lastSplit: 1 },
    { id: 'c3', emoji: '💡', name: 'Bills', lastSplit: 1, budget: 2500 },
    { id: 'c4', emoji: '🏷️', name: 'Old gym', lastSplit: 1, archived: true },
    { id: 'c5', emoji: '📦', name: 'Other', lastSplit: 1 },
  ],
  entries: [
    { id: 'e1', ts: 1767000000001, date: '2026-12-01', total: 600, split: 3, share: 200, catId: 'c1', mode: 'upi', note: 'Dinner, "Truffles"', paidAll: true, iOwe: false, owedBy: 'Rahul', owedAmt: 400, settled: false },
    { id: 'e2', ts: 1767000000002, date: '2026-12-02', total: 450, split: 2, share: 225, catId: 'c1', mode: 'card', note: '=HYPERLINK("x")', paidAll: false, iOwe: true, owedBy: 'Riya', owedAmt: 225, settled: true },
    { id: 'e3', ts: 1767000000003, date: '2026-12-03', total: 1000, split: 4, share: 100, catId: 'c1', mode: 'cash', note: 'Exact', paidAll: true, iOwe: false, owedBy: 'Sam', owedAmt: 900, settled: false, custom: 'exact' },
    { id: 'e4', ts: 1767000000004, date: '2026-12-04', total: 999.99, split: 2, share: 333.33, catId: 'c1', mode: 'upi', note: 'Shares\nline2', paidAll: false, iOwe: true, owedBy: 'Ann', owedAmt: 333.33, settled: false, custom: 'shares', parts: [1, 2] },
    { id: 'e5', ts: 1767000000005, date: '2026-12-05', total: 80.5, split: 1, share: 80.5, catId: 'c2', mode: 'cash', note: '', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, tripId: 't1' },
    { id: 'e6', ts: 1767000000006, date: '2026-11-05', total: 1200, split: 1, share: 1200, catId: 'c3', mode: 'upi', note: 'Wifi', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, recurringId: 'r1' },
    { id: 'e7', ts: 1767000000007, date: '2026-10-01', total: 300, split: 1, share: 300, catId: 'c4', mode: 'card', note: 'gym', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false },
    { id: 'e8', ts: 1767000000008, date: '2026-12-30', total: 90, split: 3, share: 30, catId: 'c2', mode: 'upi', note: '-5 refund?', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, tripId: 't2', recurringId: 'r2' },
    { id: 'e9', ts: 1767000000009, date: '2025-06-15', total: 0.01, split: 1, share: 0.01, catId: 'c5', mode: 'upi', note: '+tip @home', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false },
    { id: 'e10', ts: 1767000000010, date: '2026-12-10', total: 300, split: 2, share: 150, catId: 'c1', mode: 'upi', note: 'Unnamed friend', paidAll: true, iOwe: false, owedBy: '', owedAmt: 150, settled: false },
  ],
  payments: [
    { id: 'p1', who: 'Rahul', amt: 150, date: '2026-12-20', ts: 1767000000020 },
    { id: 'p2', who: 'Ann', amt: -100.5, date: '2026-12-21', ts: 1767000000021 },
    { id: 'p3', who: '', eid: 'e10', amt: 50.25, date: '2026-12-22', ts: 1767000000022 },
    { id: 'p4', who: 'Sam', amt: 300, date: '2026-12-23', ts: 1767000000023, trip: 't2' },
    { id: 'p5', who: '', eid: 'e10', amt: 20, date: '2026-12-24', ts: 1767000000024, trip: 't1' },
  ],
  settledPayments: [
    { id: 'p6', who: 'Riya', amt: -225, date: '2026-12-03', ts: 1767000000025 },
    { id: 'p7', who: 'Rahul', amt: 100, date: '2026-11-20', ts: 1767000000026, trip: 't1' },
  ],
  recurring: [
    { id: 'r1', catId: 'c3', total: 1200, split: 1, share: 1200, mode: 'upi', note: 'Wifi', paidAll: false, iOwe: false, owedBy: '', day: 5, next: '2027-01-05' },
    { id: 'r2', catId: 'c2', total: 90, split: 3, share: 30, mode: 'upi', note: '', paidAll: true, iOwe: false, owedBy: 'Office', day: 28, next: '2027-01-06', freq: 'weekly', wday: 3 },
    { id: 'r3', catId: 'c1', total: 500, split: 2, share: 100, mode: 'cash', note: 'Tiffin', paidAll: false, iOwe: true, owedBy: 'Mom', day: 1, next: '2027-01-01', custom: 'exact' },
    { id: 'r4', catId: 'c1', total: 600, split: 2, share: 200, mode: 'card', note: 'Split parts', paidAll: true, iOwe: false, owedBy: 'Bro', day: 15, next: '2027-01-15', custom: 'shares', parts: [1, 2] },
    { id: 'r5', catId: 'c3', total: 15000, split: 1, share: 15000, mode: 'upi', note: 'Rent', paidAll: false, iOwe: false, owedBy: '', day: 31, next: '2027-01-31' },
  ],
  trips: [{ id: 't1', name: 'Goa', ts: 1766000000000, closed: true }, { id: 't2', name: 'Office trip', ts: 1767000000000 }],
  goals: [
    { id: 'g1', emoji: '✈️', name: 'Japan', target: 200000, ts: 1765000000000, log: [{ ts: 1765000000001, date: '2026-11-01', amt: 5000 }, { ts: 1765000000002, date: '2026-11-15', amt: -1250.5 }], by: '2027-12-31' },
    { id: 'g2', emoji: '🎧', name: 'Headphones', target: 3000, ts: 1765000000003, log: [{ ts: 1765000000004, date: '2026-12-01', amt: 3000 }], done: 1765000000004 },
  ],
  favs: [
    { id: 'f1', name: 'Truffles', catId: 'c1', total: 600, split: 3, share: 200, mode: 'upi' },
    { id: 'f2', name: 'Exact lunch', catId: 'c1', total: 400, split: 2, share: 150, mode: 'card', custom: 'exact' },
    { id: 'f3', name: 'Parts', catId: 'c1', total: 300, split: 2, share: 100, mode: 'cash', custom: 'shares', parts: [1, 2] },
  ],
  settings: { budget: 25000, budgetLog: { '2026-11': 20000, '2026-12': 25000 }, theme: 'dark', lastMode: 'card', currency: 'EUR', upi: 'me@okbank', accent: 'purple', swipeHinted: true, lastBackup: 1766000000000, lastBackupCount: 5, cel: ['streak7:2026-12-01', 'budget:2026-11', 'rp:c3:120000'], remindAt: '21:15' },
});
test('backup round trip: a state using every feature comes back identical through JSON and clean()', () => {
  const s = everything();
  const back = clean(JSON.parse(JSON.stringify(s, null, 1)));
  assert.deepEqual(back, s);
  assert.deepEqual(clean(back), back);
});

test('usualMode: the most used way to pay in the last 5 entries of a category, a tie going to the newest', () => {
  const { usualMode } = K;
  const e = (id, date, ts, catId, mode, extra) => Object.assign({ id, date, ts, catId, mode }, extra);
  // one card dinner among UPI lunches doesn't win
  const food = [e('a', '2026-12-20', 1, 'f', 'upi'), e('b', '2026-12-21', 2, 'f', 'upi'), e('c', '2026-12-22', 3, 'f', 'card')];
  assert.equal(usualMode(food, 'f', 'cash'), 'upi');
  // only the last 5 count: three old cash ones are outnumbered by the newest five
  const auto = [
    e('o1', '2026-11-01', 1, 'a', 'cash'), e('o2', '2026-11-02', 2, 'a', 'cash'), e('o3', '2026-11-03', 3, 'a', 'cash'),
    e('n1', '2026-12-01', 4, 'a', 'upi'), e('n2', '2026-12-02', 5, 'a', 'upi'), e('n3', '2026-12-03', 6, 'a', 'cash'), e('n4', '2026-12-04', 7, 'a', 'upi'), e('n5', '2026-12-05', 8, 'a', 'card'),
  ];
  assert.equal(usualMode(auto, 'a', 'cash'), 'upi');
  // a tie goes to the newest of the tied ways; same day is ordered by ts
  assert.equal(usualMode([e('x', '2026-12-01', 1, 'f', 'upi'), e('y', '2026-12-02', 2, 'f', 'card')], 'f', 'cash'), 'card');
  assert.equal(usualMode([e('x', '2026-12-02', 9, 'f', 'upi'), e('y', '2026-12-02', 2, 'f', 'card')], 'f', 'cash'), 'upi');
  // entries a repeat added don't count; no history falls back to the last used
  assert.equal(usualMode([e('r', '2026-12-30', 1, 'f', 'card', { recurringId: 'r1' }), e('m', '2026-12-01', 2, 'f', 'cash')], 'f', 'upi'), 'cash');
  assert.equal(usualMode([e('r', '2026-12-30', 1, 'f', 'card', { recurringId: 'r1' })], 'f', 'cash'), 'cash');
  assert.equal(usualMode(food, 'other', 'card'), 'card');
  assert.equal(usualMode([], 'f', 'bogus'), 'upi');
  assert.equal(usualMode(undefined, 'f'), 'upi');
});

test('repeatNext: editing a repeat keeps the period it was going to add next', () => {
  const { repeatNext } = K;
  const rent = { next: '2027-01-01', day: 1 }; // rent on the 1st, December's already added
  assert.equal(repeatNext(rent, 'monthly', 1, 0, '2026-12-01', '2026-12-31'), '2027-01-01'); // nothing changed
  assert.equal(repeatNext(rent, 'monthly', 15, 0, '2026-12-01', '2026-12-31'), '2027-01-15'); // later day: not a second December rent
  const late = { next: '2027-01-20', day: 20 }; // added on 20 Dec
  assert.equal(repeatNext(late, 'monthly', 5, 0, '2026-12-20', '2026-12-31'), '2027-01-05'); // earlier day: January isn't skipped
  const due = { next: '2026-12-20', day: 20 }; // on 10 Dec, December not added yet
  assert.equal(repeatNext(due, 'monthly', 5, 0, '2026-11-20', '2026-12-10'), '2026-12-05'); // already due: added now, not skipped
  assert.equal(repeatNext(due, 'monthly', 28, 0, '2026-11-20', '2026-12-10'), '2026-12-28');
});

test('repeatNext: weekly day changes stay in the week not yet added', () => {
  const { repeatNext } = K;
  const maid = { freq: 'weekly', next: '2027-01-02', day: 26 }; // Saturdays, Sat 26 Dec added
  assert.equal(repeatNext(maid, 'weekly', 26, 6, '2026-12-26', '2026-12-31'), '2027-01-02'); // unchanged
  assert.equal(repeatNext(maid, 'weekly', 26, 1, '2026-12-26', '2026-12-31'), '2027-01-04'); // Monday after
  assert.equal(repeatNext(maid, 'weekly', 26, 5, '2026-12-26', '2026-12-31'), '2027-01-08'); // Friday of that week
});

test('repeatNext: a weekly repeat moved onto today\'s weekday is added today, unless it already added one today', () => {
  const { repeatNext } = K;
  const maid = { freq: 'weekly', next: '2027-01-02', day: 26 }; // Saturdays, Sat 26 Dec added; today is Thu 31 Dec
  assert.equal(repeatNext(maid, 'weekly', 26, 4, '2026-12-26', '2026-12-31'), '2026-12-31'); // Thursday: today, not next week
  assert.equal(repeatNext(maid, 'weekly', 26, 4, '2026-12-31', '2026-12-31'), '2027-01-07'); // one already added today: next week
  assert.equal(repeatNext(maid, 'weekly', 26, 4, '', '2026-12-31'), '2026-12-31'); // never added any
  assert.equal(repeatNext(maid, 'weekly', 26, 5, '2026-12-26', '2026-12-31'), '2027-01-08'); // another day keeps its week
  // left on Thursday (only the amount changed) after today's was deleted: still next week
  assert.equal(repeatNext({ freq: 'weekly', wday: 4, next: '2027-01-07', day: 7 }, 'weekly', 7, 4, '2026-12-24', '2026-12-31'), '2027-01-07');
  const monthly = { next: '2027-01-28', day: 28 }; // monthly, the one it added is dated today
  assert.equal(repeatNext(monthly, 'weekly', 28, 4, '2026-12-31', '2026-12-31'), '2027-01-07'); // monthly to weekly on today: next week
  assert.equal(repeatNext({ next: '2027-01-28', day: 28 }, 'weekly', 28, 4, '2026-12-28', '2026-12-31'), '2026-12-31'); // not added today: today
});

test('repeatNext: a new frequency starts from today and never repeats a date already added', () => {
  const { repeatNext } = K;
  const monthly = { next: '2027-01-28', day: 28 }; // added Mon 28 Dec
  assert.equal(repeatNext(monthly, 'weekly', 28, 6, '2026-12-28', '2026-12-31'), '2027-01-02'); // next Saturday
  assert.equal(repeatNext(monthly, 'weekly', 28, 4, '2026-12-28', '2026-12-31'), '2026-12-31'); // today is Thursday: added today
  assert.equal(repeatNext(monthly, 'weekly', 28, 1, '2026-12-28', '2026-12-28'), '2027-01-04'); // not again on the day already added
  const weekly = { freq: 'weekly', next: '2027-01-02', day: 26 };
  assert.equal(repeatNext(weekly, 'monthly', 1, 0, '2026-12-26', '2026-12-31'), '2027-01-01');
  assert.equal(repeatNext(weekly, 'monthly', 28, 0, '2026-12-26', '2026-12-31'), '2027-01-28'); // 28 Dec has passed
  assert.equal(repeatNext(weekly, 'monthly', 10, 0, '', '2027-02-10'), '2027-02-10');
  // entries moved later than where it would go are never added twice
  assert.equal(repeatNext({ next: '2027-01-01', day: 1 }, 'monthly', 1, 0, '2027-01-03', '2027-01-03'), '2027-02-01');
});

test('weekly repeats: the next date on a weekday, from any day of the week', () => {
  const { nextWeekly, onWeekday } = K;
  // Thu 31 Dec 2026
  assert.equal(nextWeekly('2026-12-31', 4), '2027-01-07'); // already Thursday: a week later
  assert.equal(nextWeekly('2026-12-31', 5), '2027-01-01'); // Friday: the next day, into the new year
  assert.equal(nextWeekly('2026-12-31', 1), '2027-01-04'); // Monday
  assert.equal(nextWeekly('2026-12-31', 3), '2027-01-06'); // Wednesday: the day before has passed
  assert.equal(nextWeekly('2027-02-27', 0), '2027-02-28'); // Sunday at the end of February
  assert.equal(nextWeekly('2028-02-28', 2), '2028-02-29'); // a leap day
  for (let w = 0; w < 7; w++) {
    const x = nextWeekly('2026-12-31', w);
    assert.equal(K.parseYmd(x).getDay(), w);
    assert.ok(x > '2026-12-31' && x <= '2027-01-07');
  }
  assert.equal(onWeekday('2026-12-31', 4), '2026-12-31'); // on or after: today counts
  assert.equal(onWeekday('2026-12-31', 1), '2027-01-04');
});

test('repeat catch-up: each missed week is added once, on its weekday, across a month and a year', () => {
  const { repeatsDueBy, repeatAfter } = K;
  const maid = { freq: 'weekly', wday: 1, day: 7, next: '2026-12-07' }; // Mondays, last opened in early December
  const due = repeatsDueBy(maid, '2027-01-12');
  assert.deepEqual(due, ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']);
  assert.equal(new Set(due).size, due.length);
  assert.ok(due.every((x) => K.parseYmd(x).getDay() === 1));
  assert.equal(repeatAfter(maid, due[due.length - 1]), '2027-01-18'); // next after catch-up
  assert.deepEqual(repeatsDueBy(maid, '2026-12-06'), []); // nothing due yet
  assert.deepEqual(repeatsDueBy({ ...maid, next: '2026-12-31', wday: 4 }, '2026-12-31'), ['2026-12-31']); // due today: added today
  assert.deepEqual(repeatsDueBy({ ...maid, next: '2026-12-31', wday: 4 }, '2027-01-01'), ['2026-12-31']);
  assert.equal(repeatsDueBy({ ...maid, next: '2020-01-06' }, '2027-01-12').length, 110); // capped at about two years
  // a weekly repeat whose next date isn't on its weekday (an old file) moves onto the weekday after that one
  assert.deepEqual(repeatsDueBy({ freq: 'weekly', wday: 6, day: 1, next: '2026-12-30' }, '2027-01-10'), ['2026-12-30', '2027-01-02', '2027-01-09']);
  // monthly is as before: day 28 every month, February included, across the new year
  const rent = { day: 28, next: '2026-11-28' };
  assert.deepEqual(repeatsDueBy(rent, '2027-03-01'), ['2026-11-28', '2026-12-28', '2027-01-28', '2027-02-28']);
  assert.equal(repeatAfter(rent, '2027-02-28'), '2027-03-28');
  assert.equal(repeatsDueBy({ day: 1, next: '2020-01-01' }, '2027-01-12').length, 24);
});

test('monthly repeats on the 29th, 30th and 31st land on the last day of a shorter month, then go back', () => {
  const { repeatsDueBy, repeatAfter, repeatNext } = K;
  // the 31st: 31 Jan → 28 Feb → 31 Mar, never stuck on the 28th
  assert.equal(nextMonthly('2027-01-31', 31), '2027-02-28');
  assert.equal(nextMonthly('2027-02-28', 31), '2027-03-31');
  assert.equal(nextMonthly('2027-03-31', 31), '2027-04-30');
  assert.equal(nextMonthly('2027-04-30', 31), '2027-05-31');
  assert.equal(nextMonthly('2027-11-30', 31), '2027-12-31');
  assert.equal(nextMonthly('2027-12-31', 31), '2028-01-31'); // across the new year
  // leap years: 29 Feb 2028, but 28 Feb 2027
  assert.equal(nextMonthly('2028-01-31', 31), '2028-02-29');
  assert.equal(nextMonthly('2028-01-29', 29), '2028-02-29');
  assert.equal(nextMonthly('2027-01-29', 29), '2027-02-28');
  assert.equal(nextMonthly('2028-02-29', 29), '2028-03-29');
  assert.equal(nextMonthly('2028-02-29', 31), '2028-03-31');
  // the 30th: February's last day, then the 30th again
  assert.equal(nextMonthly('2027-01-30', 30), '2027-02-28');
  assert.equal(nextMonthly('2027-02-28', 30), '2027-03-30');
  assert.equal(nextMonthly('2028-01-30', 30), '2028-02-29');
  // old repeats on 1–28 are unchanged
  for (let day = 1; day <= 28; day++) assert.equal(nextMonthly('2027-01-15', day), `2027-02-${String(day).padStart(2, '0')}`);
  // catch-up across several short months: each month once, on its own last day where it's short
  const rent = { day: 31, next: '2026-11-30' };
  const due = repeatsDueBy(rent, '2027-07-01');
  assert.deepEqual(due, ['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
  assert.equal(new Set(due.map((x) => x.slice(0, 7))).size, due.length);
  assert.equal(repeatAfter(rent, due[due.length - 1]), '2027-07-31');
  const gym = { day: 30, next: '2028-01-30' };
  assert.deepEqual(repeatsDueBy(gym, '2028-04-30'), ['2028-01-30', '2028-02-29', '2028-03-30', '2028-04-30']);
  // editing a repeat to the 31st in February goes to the 28th, not into March
  assert.equal(repeatNext({ next: '2027-02-05', day: 5 }, 'monthly', 31, 0, '2027-01-05', '2027-02-01'), '2027-02-28');
  assert.equal(repeatNext({ next: '2027-02-05', day: 5 }, 'monthly', 30, 0, '2027-01-05', '2027-02-01'), '2027-02-28');
  // a new monthly repeat on the 31st from weekly, on 30 Apr: added today, the month's last day
  assert.equal(repeatNext({ freq: 'weekly', next: '2027-05-03', day: 26 }, 'monthly', 31, 0, '', '2027-04-30'), '2027-04-30');
});

test('clean: monthly repeat days 29, 30 and 31 are kept, 0 and 32 dropped', () => {
  const r = { id: 'r1', catId: 'c', total: 100, split: 1, share: 100, day: 5, next: '2027-01-05' };
  for (const day of [1, 28, 29, 30, 31]) assert.equal(clean(minimal({ recurring: [{ ...r, day }] })).recurring[0].day, day);
  for (const day of [0, 32, -1, 30.5, '32', null]) assert.equal(clean(minimal({ recurring: [{ ...r, day }] })).recurring.length, 0, String(day));
});

/* ---------------- part payments ---------------- */
const { balances, recordPayment, settleUp, reconcile, payKey } = K;
const owed = (id, who, amt, o = {}) => ({ id, ts: 1, date: '2026-12-01', total: amt * 2, split: 2, share: amt, catId: 'c', mode: 'upi', note: '', paidAll: true, iOwe: false, owedBy: who, owedAmt: amt, settled: false, ...o });
const iOwed = (id, who, amt, o = {}) => owed(id, who, amt, { paidAll: false, iOwe: true, ...o });
const state = (entries, payments = []) => ({ entries, payments });

test('clean(): part payments keep their fields, need a name or an entry, and drop zero or bad amounts', () => {
  const d = clean(minimal({ payments: [
    { id: 'p1', who: '  Rahul ', amt: '500', date: '2026-12-20', ts: 5 },
    { id: 'p2', who: '', eid: 'e1', amt: -200.004, date: '20/12/2026' },
    { id: 'p3', who: '', amt: 10, date: '2026-12-20' },         // no one to point at
    { id: 'p4', who: 'Riya', amt: 0, date: '2026-12-20' },      // nothing paid
    { id: 'p5', who: 'Riya', amt: 1e9, date: '2026-12-20' },    // absurd
    { id: 'p6', who: 'Riya', amt: 10, date: 'yesterday' },      // no date
    { id: 'p7', who: 'Riya', eid: 'e2', amt: NaN, date: '2026-12-20' },
    'junk', null,
  ] }));
  assert.deepEqual(d.payments, [
    { id: 'p1', who: 'Rahul', amt: 500, date: '2026-12-20', ts: 5 },
    { id: 'p2', who: '', eid: 'e1', amt: -200, date: '2026-12-20', ts: 0 },
  ]);
  assert.deepEqual(clean(minimal({ trips: [{ id: 't1', name: 'Goa' }], payments: [
    { id: 'p1', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1, trip: 't1' },
    { id: 'p2', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1, trip: 'gone' },  // trip deleted: payment stays, tag goes
    { id: 'p3', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1, trip: { x: 1 } },
  ] })).payments, [
    { id: 'p1', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1, trip: 't1' },
    { id: 'p2', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1 },
    { id: 'p3', who: 'Rahul', amt: 5, date: '2026-12-20', ts: 1 },
  ]);
  assert.deepEqual(clean(minimal()).payments, []);
  assert.deepEqual(clean(minimal({ payments: 'x' })).payments, []);
  assert.deepEqual(fresh().payments, []);
  assert.deepEqual(fresh().settledPayments, []);
});

test('balances: nets entries per person, names any case and trimmed, unnamed friends apart, less payments', () => {
  const S = state([owed('a', 'Rahul', 600), iOwed('b', ' rahul ', 100.1), owed('c', '', 50), owed('d', '', 70), owed('e', 'Riya', 40, { settled: true })],
    [{ id: 'p', who: 'RAHUL', amt: 200.2, date: '2026-12-02', ts: 2 }, { id: 'q', who: '', eid: 'c', amt: 20, date: '2026-12-02', ts: 3 }, { id: 'z', who: 'Nobody', amt: 5, date: '2026-12-02', ts: 4 }]);
  const b = balances(S.entries, S.payments);
  assert.deepEqual([...b.keys()].sort(), ['?c', '?d', 'nobody', 'rahul']);
  assert.equal(b.get('nobody').net, -5); // paid with nothing open: that money is still between you
  assert.equal(b.get('rahul').owed, 499.9);
  assert.equal(b.get('rahul').paid, 200.2);
  assert.equal(b.get('rahul').net, 299.7);
  assert.equal(b.get('?c').net, 30);
  assert.equal(b.get('?d').net, 70);
  assert.equal(payKey({ who: '', eid: 'c' }), '?c');
});

test('recordPayment: they pay you part, then the rest settles everything with no paise left over', () => {
  const S = state([owed('a', 'Rahul', 0.1), owed('b', 'rahul', 0.2), owed('x', 'Riya', 10)]);
  const r = recordPayment(S, 'rahul', 0.1, '2026-12-31', 9);
  assert.equal(r.ok, true); assert.equal(r.amt, 0.1); assert.equal(r.left, 0.2); assert.equal(r.settled, false);
  assert.deepEqual(S.payments.map((p) => [p.who, p.amt, p.date, p.ts]), [['Rahul', 0.1, '2026-12-31', 9]]);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 0.2);
  const r2_ = recordPayment(S, 'rahul', 0.2, '2026-12-31');
  assert.equal(r2_.settled, true); assert.equal(r2_.left, 0);
  assert.equal(S.payments.length, 0);
  assert.deepEqual(S.entries.map((e) => e.settled), [true, true, false]);
  assert.equal(balances(S.entries, S.payments).has('rahul'), false);
});

test('recordPayment: you pay them part when you owe, as a negative amount', () => {
  const S = state([iOwed('a', 'Sam', 500), owed('b', 'Sam', 100)]);
  const r = recordPayment(S, 'sam', 150, '2026-12-31');
  assert.equal(r.amt, -150); assert.equal(r.left, -250);
  assert.equal(balances(S.entries, S.payments).get('sam').net, -250);
  assert.equal(recordPayment(S, 'sam', 250, '2026-12-31').settled, true);
  assert.equal(S.entries.every((e) => e.settled), true);
});

test('recordPayment: never more than what is left, nothing for zero, nobody or an even balance', () => {
  const S = state([owed('a', 'Rahul', 1200), owed('b', 'Ann', 100), iOwed('c', 'ann', 100)]);
  assert.deepEqual(recordPayment(S, 'rahul', 1200.01, '2026-12-31'), { error: 'over', max: 1200 });
  assert.equal(recordPayment(S, 'rahul', 0, '2026-12-31').error, 'zero');
  assert.equal(recordPayment(S, 'rahul', -5, '2026-12-31').error, 'zero');
  assert.equal(recordPayment(S, 'nobody', 5, '2026-12-31').error, 'none');
  assert.equal(recordPayment(S, 'ann', 5, '2026-12-31').error, 'none');
  assert.equal(recordPayment(S, 'rahul', 500, '2026-12-31').left, 700);
  assert.deepEqual(recordPayment(S, 'rahul', 701, '2026-12-31'), { error: 'over', max: 700 });
  assert.equal(S.payments.length, 1);
});

test('recordPayment: an unnamed friend is paid against their own entry only', () => {
  const S = state([owed('u1', '', 300), owed('u2', '', 80)]);
  recordPayment(S, '?u1', 100, '2026-12-31');
  assert.deepEqual(S.payments.map((p) => [p.who, p.eid, p.amt]), [['', 'u1', 100]]);
  const b = balances(S.entries, S.payments);
  assert.equal(b.get('?u1').net, 200);
  assert.equal(b.get('?u2').net, 80);
});

test('settleUp: settles the remainder and absorbs the payments', () => {
  const S = state([owed('a', 'Rahul', 1200), owed('x', 'Riya', 10)], [{ id: 'p', who: 'Rahul', amt: 500, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'Riya', amt: 3, date: '2026-12-02', ts: 1 }]);
  assert.equal(settleUp(S, 'rahul'), 700);
  assert.deepEqual(S.payments.map((p) => p.id), ['q']);
  assert.deepEqual(S.entries.map((e) => e.settled), [true, false]);
  assert.deepEqual(S.settledPayments.map((p) => p.id), ['p']); // kept for the CSV, out of every balance
  assert.equal(balances(S.entries, S.payments).has('rahul'), false);
});

test('settled part payments: kept for the CSV, never counted again, and cleaned like live ones', () => {
  const S = state([owed('a', 'Rahul', 1200), owed('b', 'Rahul', 300)]);
  recordPayment(S, 'rahul', 500, '2026-12-02', 1);
  recordPayment(S, 'rahul', 1000, '2026-12-05', 2); // the rest: settles it all
  assert.deepEqual(S.payments, []);
  assert.deepEqual(S.settledPayments.map((p) => [p.who, p.amt, p.date]), [['Rahul', 500, '2026-12-02'], ['Rahul', 1000, '2026-12-05']]);
  // a new dinner with Rahul starts from zero, not from what was paid before
  S.entries.push(owed('c', 'Rahul', 200));
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 200);
  assert.deepEqual(reconcile(S), []);
  assert.equal(S.settledPayments.length, 2);
  // a trip's part settled by paying it off keeps its payments too, tagged to the trip
  const T = tripState([onTrip(owed('a', 'Sam', 400)), owed('b', 'Sam', 100)]);
  recordTripPayment(T, 't1', 'sam', 150, '2026-12-01', 1);
  recordTripPayment(T, 't1', 'sam', 250, '2026-12-02', 2);
  assert.deepEqual(T.payments, []);
  assert.deepEqual(T.settledPayments.map((p) => [p.amt, p.trip]), [[150, 't1'], [250, 't1']]);
  assert.equal(balances(T.entries, T.payments).get('sam').net, 100);
  // clean(): bad ones dropped, one already live isn't kept twice, a gone trip leaves a plain payment
  const d = clean(minimal({ payments: [{ id: 'p', who: 'A', amt: 5, date: '2026-12-01', ts: 1 }], settledPayments: [
    { id: 'p', who: 'A', amt: 5, date: '2026-12-01', ts: 1 }, { id: 'q', who: 'B', amt: 0, date: '2026-12-01' }, { id: 'r', who: '', amt: 5, date: '2026-12-01' },
    { id: 's', who: 'C', amt: -7, date: '2026-12-01', ts: 2, trip: 'gone' }, 'x',
  ] }));
  assert.deepEqual(d.settledPayments, [{ id: 's', who: 'C', amt: -7, date: '2026-12-01', ts: 2 }]);
  assert.deepEqual(clean(minimal()).settledPayments, []);
  assert.deepEqual(clean(minimal({ settledPayments: {} })).settledPayments, []);
});

test('settled part payments: a rename carries them along', () => {
  const S = state([owed('a', 'Rahul', 400, { settled: true })], []);
  S.settledPayments = [{ id: 'p', who: 'rahul', amt: 100, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'Riya', amt: 5, date: '2026-12-02', ts: 1 }];
  K.renamePerson(S, 'rahul', 'Rahul K');
  assert.deepEqual(S.settledPayments.map((p) => p.who), ['Rahul K', 'Riya']);
});

test('reconcile: an edit or delete that leaves payments covering it all settles the person; less leaves them be', () => {
  // ₹1,200 owed, ₹500 paid, then the bill is edited down so only ₹400 was owed: square, nothing paid past zero
  const S = state([owed('a', 'Rahul', 400), owed('x', 'Riya', 100)], [{ id: 'p', who: 'Rahul', amt: 500, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'Riya', amt: 30, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(S), ['rahul']);
  assert.deepEqual(S.payments.map((p) => p.id), ['q']);
  assert.equal(S.entries[0].settled, true);
  assert.equal(S.entries[1].settled, false);
  assert.deepEqual(reconcile(S), []);
  // exactly covered counts too
  const E = state([iOwed('a', 'Sam', 250)], [{ id: 'p', who: 'sam', amt: -250, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(E), ['sam']);
  assert.equal(E.entries[0].settled, true);
});

test('settleEntry: settling the last open entry uses up its part payments, and a balance that flips keeps them', () => {
  const S = state([owed('a', 'Rahul', 400)], [{ id: 'p', who: 'Rahul', amt: 100, date: '2026-12-02', ts: 1 }]);
  const r = K.settleEntry(S, 'a');
  assert.deepEqual([r.ok, r.k, r.owed, r.absorbed, r.amt, r.before, r.net], [true, 'rahul', 400, 100, 300, 300, 0]);
  assert.deepEqual(S.payments, []);
  assert.deepEqual(S.settledPayments.map((p) => p.id), ['p']);
  assert.deepEqual(reconcile(S), []);
  // Rahul paid you ₹100, then you note that you owe him ₹300: you now owe him ₹400
  const F = state([iOwed('b', 'Rahul', 300)], [{ id: 'p', who: 'Rahul', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(F), []);
  assert.equal(balances(F.entries, F.payments).get('rahul').net, -400);
});

test('reconcile: an unnamed friend given a name later takes their payment along', () => {
  const S = state([owed('u', 'Kabir', 300)], [{ id: 'p', who: '', eid: 'u', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(S), []);
  assert.deepEqual(S.payments, [{ id: 'p', who: 'Kabir', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.equal(balances(S.entries, S.payments).get('kabir').net, 200);
});

// ----- CSV export
// a tiny CSV reader for checking: handles quotes, doubled quotes and newlines inside quotes
function readCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function csvState() {
  return {
    categories: [{ id: 'c1', emoji: '🍔', name: 'Food' }, { id: 'c2', emoji: '🛺', name: 'Auto' }],
    trips: [{ id: 't1', name: 'Goa' }],
    entries: [
      { id: 'e1', ts: 10, date: '2026-12-26', total: 197, split: 2, share: 98.5, catId: 'c1', mode: 'upi', note: 'Biryani, "extra" raita\nand chai', paidAll: true, iOwe: false, owedBy: 'Rahul', owedAmt: 98.5, settled: false },
      { id: 'e2', ts: 20, date: '2026-12-28', total: 80, split: 1, share: 80, catId: 'c2', mode: 'cash', note: '=HYPERLINK("x")', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, tripId: 't1' },
      { id: 'e3', ts: 30, date: '2026-12-31', total: 1200, split: 3, share: 400, catId: 'c1', mode: 'card', note: 'दाल मखनी ₹', paidAll: false, iOwe: true, owedBy: 'Riya', owedAmt: 400, settled: false },
    ],
    payments: [
      { id: 'p1', who: 'Rahul', amt: 50, date: '2026-12-27', ts: 15 },
      { id: 'p2', who: 'Riya', amt: -100.1, date: '2026-12-31', ts: 5 },
      { id: 'p3', who: '', eid: 'e9', amt: 20, date: '2026-12-20', ts: 1 },
    ],
  };
}

test('toCsv: a BOM, the old 13 columns first, then Type and the payment columns', () => {
  const t = K.toCsv(csvState());
  assert.ok(t.startsWith('\ufeffDate,Category,Description,Full bill,Split,Your share,Paid with,Who paid,Person,Owed to you,You owe,Settled,Trip,Type,Paid to you,You paid\r\n'));
  const rows = readCsv(t.slice(1));
  assert.ok(rows.every((r) => r.length === 16));
});

test('toCsv: entries and payments together, oldest first, payments as their own rows', () => {
  const rows = readCsv(K.toCsv(csvState()).slice(1)).slice(1);
  assert.deepEqual(rows.map((r) => [r[0], r[13]]), [
    ['2026-12-20', 'Payment'], ['2026-12-26', 'Expense'], ['2026-12-27', 'Payment'], ['2026-12-28', 'Expense'], ['2026-12-31', 'Payment'], ['2026-12-31', 'Expense'],
  ]);
  const [anon, , rahul, , riya, dal] = rows;
  assert.deepEqual(anon.slice(1, 3).concat(anon.slice(7, 9), anon.slice(14)), ['', 'A friend paid you', 'Friend', '', '20', '']);
  assert.deepEqual([rahul[2], rahul[7], rahul[8], rahul[14], rahul[15]], ['Rahul paid you', 'Friend', 'Rahul', '50', '']);
  assert.deepEqual([riya[2], riya[7], riya[8], riya[14], riya[15]], ['You paid Riya', 'Me', 'Riya', '', '100.1']);
  assert.deepEqual(dal.slice(0, 14), ['2026-12-31', 'Food', 'दाल मखनी ₹', '1200', '3', '400', 'Card', 'Friend', 'Riya', '', '400', 'No', '', 'Expense']);
});

test('toCsv: commas, quotes and newlines survive; formulas are defused; amounts are plain numbers', () => {
  const t = K.toCsv(csvState());
  assert.ok(t.includes('"Biryani, ""extra"" raita\nand chai"'));
  const rows = readCsv(t.slice(1)).slice(1);
  const bir = rows.find((r) => r[2].startsWith('Biryani'));
  assert.equal(bir[2], 'Biryani, "extra" raita\nand chai');
  assert.deepEqual([bir[3], bir[4], bir[5], bir[6], bir[7], bir[9], bir[11]], ['197', '2', '98.5', 'UPI', 'Me', '98.5', 'No']);
  const auto = rows.find((r) => r[1] === 'Auto');
  assert.equal(auto[2], `'=HYPERLINK("x")`);
  assert.equal(auto[12], 'Goa');
  assert.ok(!t.replace('दाल मखनी ₹', '').includes('₹'));
});

test('csvCell: numbers stay numbers (even negative); text starting = + - @ gets an apostrophe', () => {
  assert.equal(K.csvCell(-50), '-50');
  assert.equal(K.csvCell(0.1 + 0.2), '0.3');
  assert.equal(K.csvCell(NaN), '');
  assert.equal(K.csvCell('-50'), "'-50");
  assert.equal(K.csvCell('+91 98'), "'+91 98");
  assert.equal(K.csvCell('@rahul'), "'@rahul");
  assert.equal(K.csvCell('a,b'), '"a,b"');
  assert.equal(K.csvCell(null), '');
});

test('toCsv: part payments already settled still export, within the range', () => {
  const S = csvState();
  S.settledPayments = [{ id: 'p9', who: 'Sam', amt: -60, date: '2026-12-29', ts: 1, trip: 't1' }, { id: 'p8', who: 'Sam', amt: 10, date: '2027-01-01', ts: 1 }];
  const rows = readCsv(K.toCsv(S).slice(1)).slice(1);
  const sam = rows.filter((r) => r[8] === 'Sam');
  assert.deepEqual(sam.map((r) => [r[0], r[2], r[12], r[13], r[14], r[15]]), [
    ['2026-12-29', 'You paid Sam', 'Goa', 'Payment', '', '60'], ['2027-01-01', 'Sam paid you', '', 'Payment', '10', ''],
  ]);
  assert.equal(rows.length, 8);
  const ranged = readCsv(K.toCsv(S, { from: '2026-12-29', to: '2027-01-01' }).slice(1)).slice(1);
  assert.deepEqual(ranged.map((r) => [r[0], r[13]]), [['2026-12-29', 'Payment'], ['2026-12-31', 'Payment'], ['2026-12-31', 'Expense']]);
});

test('toCsv: a range keeps only entries and payments dated inside it (to not included)', () => {
  const rows = readCsv(K.toCsv(csvState(), { from: '2026-12-26', to: '2026-12-31' }).slice(1)).slice(1);
  assert.deepEqual(rows.map((r) => [r[0], r[13]]), [['2026-12-26', 'Expense'], ['2026-12-27', 'Payment'], ['2026-12-28', 'Expense']]);
  const none = readCsv(K.toCsv(csvState(), { from: '2027-01-01', to: '2027-01-02' }).slice(1));
  assert.equal(none.length, 1);
});

test('toCsv: a custom split and an unknown category still export', () => {
  const S = { categories: [], entries: [{ id: 'e', ts: 1, date: '2026-12-01', total: 300, split: 2, share: 120, custom: true, catId: 'gone', mode: 'x', note: '', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0 }] };
  const r = readCsv(K.toCsv(S).slice(1))[1];
  assert.deepEqual(r.slice(0, 8), ['2026-12-01', 'Other', '', '300', 'custom', '120', '', 'Each their own']);
});

test('csvName: one day or a range', () => {
  assert.equal(K.csvName('2026-12-31'), 'kharcha-2026-12-31.csv');
  assert.equal(K.csvName('2026-12-31', '2026-12-31'), 'kharcha-2026-12-31.csv');
  assert.equal(K.csvName('2026-12-26', '2026-12-30'), 'kharcha-2026-12-26-to-2026-12-30.csv');
});

/* ---------------- part payments tagged to a trip ---------------- */
const { tripBalances, tripRoom, settleTrip, recordTripPayment } = K;
const onTrip = (e, trip = 't1') => ({ ...e, tripId: trip });
const tripState = (entries, payments = []) => ({ entries, payments, trips: [{ id: 't1', name: 'Goa', ts: 1 }, { id: 't2', name: 'Pune', ts: 2 }] });

test('tripBalances: only that trip\'s entries, less only the payments tagged to it', () => {
  const S = tripState([onTrip(owed('a', 'Rahul', 1000)), owed('b', 'Rahul', 200), onTrip(owed('c', 'Rahul', 50), 't2')],
    [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }, { id: 'q', who: 'Rahul', amt: 100, date: '2026-12-02', ts: 1 }]);
  const t = tripBalances(S.entries, S.payments, 't1').get('rahul');
  assert.equal(t.owed, 1000); assert.equal(t.paid, 400); assert.equal(t.net, 600);
  assert.equal(tripBalances(S.entries, S.payments, 't2').get('rahul').net, 50);
  // the person's balance still counts every payment, tagged or not
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 750);
});

test('recordTripPayment: part of a trip is tagged and shows as paid and left; the rest settles that trip only', () => {
  const S = tripState([onTrip(owed('a', 'Rahul', 1000)), owed('b', 'Rahul', 200)]);
  const r = recordTripPayment(S, 't1', 'rahul', 400, '2026-12-31', 9);
  assert.equal(r.ok, true); assert.equal(r.amt, 400); assert.equal(r.left, 600); assert.equal(r.settled, false);
  assert.deepEqual(S.payments, [{ id: r.id, who: 'Rahul', amt: 400, date: '2026-12-31', ts: 9, trip: 't1' }]);
  const r2_ = recordTripPayment(S, 't1', 'rahul', 600, '2026-12-31');
  assert.equal(r2_.settled, true); assert.equal(r2_.all, undefined);
  assert.deepEqual(S.payments, []);
  assert.deepEqual(S.entries.map((e) => e.settled), [true, false]);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 200);
});

test('recordTripPayment: you pay them part of a trip, and an unnamed friend is paid against their own entry', () => {
  const S = tripState([onTrip(iOwed('a', 'Sam', 500)), onTrip(owed('u', '', 300))]);
  assert.equal(recordTripPayment(S, 't1', 'sam', 150, '2026-12-31').amt, -150);
  assert.equal(tripBalances(S.entries, S.payments, 't1').get('sam').net, -350);
  recordTripPayment(S, 't1', '?u', 100, '2026-12-31');
  assert.deepEqual(S.payments.map((p) => [p.who, p.eid, p.amt, p.trip]), [['Sam', undefined, -150, 't1'], ['', 'u', 100, 't1']]);
});

test('recordTripPayment: never past what is left on the trip, nor past what is left with the person overall', () => {
  // ₹1,000 owed on Goa, but you owe Rahul ₹700 back home: only ₹300 is left with him overall
  const S = tripState([onTrip(owed('a', 'Rahul', 1000)), iOwed('b', 'Rahul', 700)]);
  assert.deepEqual(tripRoom(S, 't1', 'rahul'), { net: 1000, max: 300 });
  assert.deepEqual(recordTripPayment(S, 't1', 'rahul', 301, '2026-12-31'), { error: 'over', max: 300 });
  assert.equal(recordTripPayment(S, 't1', 'rahul', 0, '2026-12-31').error, 'zero');
  assert.equal(recordTripPayment(S, 't2', 'rahul', 5, '2026-12-31').error, 'none');
  assert.equal(recordTripPayment(S, 't1', 'nobody', 5, '2026-12-31').error, 'none');
  // paying all that's left with him settles everything, like Balances
  const r = recordTripPayment(S, 't1', 'rahul', 300, '2026-12-31');
  assert.equal(r.settled, true); assert.equal(r.all, true);
  assert.equal(S.entries.every((e) => e.settled), true);
  // a trip running the other way from the person's balance is capped by the trip alone
  const F = tripState([onTrip(owed('a', 'Riya', 200)), iOwed('b', 'Riya', 900)]);
  assert.deepEqual(tripRoom(F, 't1', 'riya'), { net: 200, max: 200 });
  // even overall: nothing can be paid on the trip without squaring them off, so nothing is offered
  const E = tripState([onTrip(owed('a', 'Kabir', 200)), iOwed('b', 'Kabir', 200)]);
  assert.deepEqual(tripRoom(E, 't1', 'kabir'), { net: 0, max: 0 });
});

test('settleTrip: settles that trip\'s part with the person and absorbs only its payments', () => {
  const S = tripState([onTrip(owed('a', 'Rahul', 1000)), owed('b', 'Rahul', 200), onTrip(owed('c', 'Riya', 50))],
    [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }, { id: 'q', who: 'Rahul', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.equal(settleTrip(S, 't1', 'rahul'), 600);
  assert.deepEqual(S.payments.map((p) => p.id), ['q']);
  assert.deepEqual(S.entries.map((e) => e.settled), [true, false, false]);
});

test('reconcile: a trip payment the trip no longer covers becomes a plain payment; one that covers it exactly settles it', () => {
  // ₹400 paid toward Goa, then the Goa bill is taken off the trip: the ₹400 still counts with Rahul
  const S = tripState([owed('a', 'Rahul', 1000), owed('b', 'Rahul', 200)], [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }]);
  assert.deepEqual(reconcile(S), []);
  assert.deepEqual(S.payments, [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1 }]);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 800);
  // the Goa bill edited down to exactly what was paid toward it: Goa is settled with him, the rest stays
  const E = tripState([onTrip(owed('a', 'Rahul', 400)), owed('b', 'Rahul', 200)], [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }]);
  assert.deepEqual(reconcile(E), []);
  assert.deepEqual(E.payments, []);
  assert.deepEqual(E.entries.map((e) => e.settled), [true, false]);
  // edited below what was paid: no money lost, the payment counts against the person
  const O = tripState([onTrip(owed('a', 'Rahul', 300)), owed('b', 'Rahul', 200)], [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }]);
  assert.deepEqual(reconcile(O), []);
  assert.equal(O.payments[0].trip, undefined);
  assert.equal(balances(O.entries, O.payments).get('rahul').net, 100);
  // within the trip, it's left alone
  const K_ = tripState([onTrip(owed('a', 'Rahul', 1000))], [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }]);
  assert.deepEqual(reconcile(K_), []);
  assert.equal(K_.payments[0].trip, 't1');
});

test('reconcile: a deleted trip\'s payments lose the tag and stay with the person', () => {
  const S = tripState([onTrip(owed('a', 'Rahul', 1000), 'gone')], [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 'gone' }]);
  assert.deepEqual(reconcile(S), []);
  assert.deepEqual(S.payments, [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1 }]);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, 600);
});

test('toCsv: a part payment made toward a trip names that trip', () => {
  const S = { categories: [], trips: [{ id: 't1', name: 'Goa', ts: 1 }], entries: [], payments: [{ id: 'p', who: 'Rahul', amt: 400, date: '2026-12-02', ts: 1, trip: 't1' }] };
  const row = K.toCsv(S).replace(/^\ufeff/, '').split('\r\n')[1].split(',');
  assert.equal(row[12], 'Goa');
  assert.equal(row[13], 'Payment');
});

test('reconcile: a new debt the other way after a part payment is netted, not squared off', () => {
  // Rahul owed ₹1,000 and paid ₹500, then he paid for a dinner where your share is ₹600: you owe him ₹100
  const S = state([owed('a', 'Rahul', 1000), iOwed('b', 'Rahul', 600)], [{ id: 'p', who: 'Rahul', amt: 500, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(S), []);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, -100);
  assert.equal(recordPayment(S, 'rahul', 100, '2026-12-31').settled, true);
  // and when it nets to exactly zero it is even
  const E = state([owed('a', 'Rahul', 1000), iOwed('b', 'Rahul', 500)], [{ id: 'p', who: 'Rahul', amt: 500, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(E), ['rahul']);
  assert.deepEqual(E.payments, []);
});

test('reconcile: an entry renamed away keeps its payments, even with older settled entries under the old name', () => {
  const pay = { id: 'p', who: 'Rahul', amt: 200, date: '2026-12-02', ts: 1 };
  const before = [owed('a', 'Rahul', 400, { settled: true }), owed('b', 'Rahul', 500)];
  const S = state([owed('a', 'Rahul', 400, { settled: true }), owed('b', 'Rahul S', 500)], [{ ...pay }]);
  assert.deepEqual(reconcile(S, before), []);
  assert.deepEqual(S.payments, [pay]);
  const b = balances(S.entries, S.payments);
  assert.equal(b.get('rahul').net, -200); // he paid ₹200 against nothing open now
  assert.equal(b.get('rahul s').net, 500);
  // and the next unrelated save doesn't drop them either
  assert.deepEqual(reconcile(S, S.entries.map((e) => ({ ...e }))), []);
  assert.equal(S.payments.length, 1);
});

test('reconcile: deleting a friend\'s last entry keeps what they paid; a loaded backup keeps it too', () => {
  const S = state([], [{ id: 'p', who: 'Rahul', amt: 200, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(S, [owed('b', 'Rahul', 500)]), []);
  assert.equal(S.payments.length, 1);
  assert.deepEqual(reconcile(S), []);
  assert.equal(balances(S.entries, S.payments).get('rahul').net, -200);
  // a settled entry and payments, loaded with no before: nothing was just settled, so they stay
  const L = state([owed('a', 'Riya', 300, { settled: true })], [{ id: 'q', who: 'Riya', amt: -50, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(L), []);
  assert.equal(L.payments.length, 1);
});

test('reconcile: payments with nothing open that even out are dropped; an unnamed friend\'s go with their entry', () => {
  const S = state([], [{ id: 'p', who: 'Rahul', amt: 100, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'rahul ', amt: -100, date: '2026-12-03', ts: 2 }]);
  assert.deepEqual(reconcile(S, []), []);
  assert.deepEqual(S.payments, []);
  const U = state([owed('x', 'Sam', 10)], [{ id: 'p', who: '', eid: 'u', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(reconcile(U, [owed('u', '', 300)]), ['?u']);
  assert.deepEqual(U.payments, []);
  assert.equal(balances(U.entries, U.payments).has('?u'), false);
});

test('recordPayment: a friend with payments and nothing open can be paid back, which evens them out', () => {
  const S = state([owed('a', 'Riya', 100)], [{ id: 'p', who: 'Rahul', amt: 200, date: '2026-12-02', ts: 1 }]);
  const r = recordPayment(S, 'rahul', 50, '2026-12-31', 9);
  assert.equal(r.amt, -50); assert.equal(r.left, -150);
  assert.equal(S.payments[1].who, 'Rahul');
  assert.equal(recordPayment(S, 'rahul', 150, '2026-12-31').settled, true);
  assert.deepEqual(S.payments, []);
  assert.equal(S.entries[0].settled, false); // Riya's untouched
});

/* ---------------- renaming a friend ---------------- */
const { renamePerson, hasPerson } = K;
const rep = (id, who, o = {}) => ({ id, catId: 'c', total: 600, split: 2, share: 300, mode: 'upi', note: '', paidAll: true, iOwe: false, owedBy: who, day: 1, next: '2027-01-01', ...o });

test('renamePerson: every entry, payment and repeat of theirs, any case or spacing, settled ones too; nobody else', () => {
  const S = {
    entries: [owed('a', 'Rahul', 500), owed('b', ' rahul ', 100, { settled: true }), iOwed('c', 'RAHUL', 50), owed('d', 'Riya', 70), owed('e', '', 30)],
    payments: [{ id: 'p', who: 'rahul', amt: 200, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'Riya', amt: 10, date: '2026-12-02', ts: 1 }],
    recurring: [rep('r1', 'Rahul '), rep('r2', 'Riya'), rep('r3', '')],
    favs: [{ id: 'f', name: 'Rahul', catId: 'c', total: 10, split: 1, share: 10, mode: 'upi' }],
  };
  const before = balances(S.entries, S.payments).get('rahul').net;
  assert.deepEqual(renamePerson(S, 'rahul', '  Rahul Sharma '), { ok: true, key: 'rahul sharma', merged: false });
  assert.deepEqual(S.entries.map((e) => e.owedBy), ['Rahul Sharma', 'Rahul Sharma', 'Rahul Sharma', 'Riya', '']);
  assert.deepEqual(S.payments.map((p) => p.who), ['Rahul Sharma', 'Riya']);
  assert.deepEqual(S.recurring.map((r) => r.owedBy), ['Rahul Sharma', 'Riya', '']);
  assert.equal(S.favs[0].name, 'Rahul'); // a favourite's name is the expense, not a person
  const b = balances(S.entries, S.payments);
  assert.equal(b.has('rahul'), false);
  assert.equal(b.get('rahul sharma').net, before);
  assert.deepEqual(reconcile(S, S.entries.map((e) => ({ ...e }))), []);
  assert.equal(S.payments.length, 2);
});

test('renamePerson: only a change of case or spacing is a respelling, not a merge', () => {
  const S = { entries: [owed('a', 'rahul', 500), owed('b', 'Rahul ', 100)], payments: [{ id: 'p', who: 'rahul', amt: 200, date: '2026-12-02', ts: 1 }], recurring: [] };
  assert.deepEqual(renamePerson(S, 'rahul', 'Rahul'), { ok: true, key: 'rahul', merged: false });
  assert.deepEqual(S.entries.map((e) => e.owedBy), ['Rahul', 'Rahul']);
  assert.equal(S.payments[0].who, 'Rahul');
  assert.deepEqual(renamePerson(S, 'rahul', ' Rahul '), { error: 'same' });
});

test('renamePerson: onto an existing friend merges them, payments and all', () => {
  const S = { entries: [owed('a', 'Rahul', 500), owed('b', 'Riya', 300), iOwed('c', 'riya', 100, { settled: true })],
    payments: [{ id: 'p', who: 'Rahul', amt: 200, date: '2026-12-02', ts: 1 }, { id: 'q', who: 'Riya', amt: 100, date: '2026-12-02', ts: 1 }], recurring: [] };
  assert.equal(hasPerson(S, 'riya'), true);
  assert.deepEqual(renamePerson(S, 'rahul', 'RIYA '), { ok: true, key: 'riya', merged: true });
  const b = balances(S.entries, S.payments);
  assert.deepEqual([...b.keys()], ['riya']);
  assert.equal(b.get('riya').net, 500); // 800 owed less 300 paid
  assert.equal(b.get('riya').pays.length, 2);
  // a friend known only from a payment or a repeat counts as existing too
  assert.equal(hasPerson({ entries: [], payments: [{ who: 'Kabir ', amt: 5 }], recurring: [] }, 'kabir'), true);
  assert.equal(hasPerson({ entries: [], payments: [], recurring: [rep('r', 'Mom')] }, 'mom'), true);
  assert.equal(hasPerson({ entries: [owed('a', '', 5)], payments: [], recurring: [rep('r', '')] }, '?a'), false);
});

test('renamePerson: the payments-only friend left by an edit merges back into the renamed one and nets off', () => {
  const S = state([owed('a', 'Rahul', 400, { settled: true }), owed('b', 'Rahul S', 500)], [{ id: 'p', who: 'Rahul', amt: 200, date: '2026-12-02', ts: 1 }]);
  S.recurring = [];
  assert.equal(balances(S.entries, S.payments).get('rahul').net, -200);
  assert.deepEqual(renamePerson(S, 'rahul', 'Rahul S'), { ok: true, key: 'rahul s', merged: true });
  const b = balances(S.entries, S.payments);
  assert.equal(b.has('rahul'), false);
  assert.equal(b.get('rahul s').net, 300);
  assert.equal(S.entries[0].owedBy, 'Rahul S'); // the settled history moves too
});

test('renamePerson: an unnamed friend gets a name, their payment with them; nothing for an empty name or nobody', () => {
  const S = state([owed('u', '', 300), owed('v', '', 80)], [{ id: 'p', who: '', eid: 'u', amt: 100, date: '2026-12-02', ts: 1 }]);
  S.recurring = [];
  assert.deepEqual(renamePerson(S, '?u', 'Kabir'), { ok: true, key: 'kabir', merged: false });
  assert.deepEqual(S.entries.map((e) => e.owedBy), ['Kabir', '']);
  assert.deepEqual(S.payments, [{ id: 'p', who: 'Kabir', amt: 100, date: '2026-12-02', ts: 1 }]);
  assert.deepEqual(renamePerson(S, 'kabir', '   '), { error: 'empty' });
  assert.deepEqual(renamePerson(S, 'kabir', null), { error: 'empty' });
  assert.deepEqual(renamePerson(S, 'nobody', 'X'), { error: 'none' });
  assert.equal(renamePerson(S, 'kabir', 'K'.repeat(60)).key, 'k'.repeat(40));
});

test('renamePerson: a renamed state survives clean() as it is', () => {
  const s = everything();
  renamePerson(s, 'rahul', 'Rahul Sharma');
  renamePerson(s, 'mom', 'Maa');
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
});

test('Sri Lankan rupees group in thousands and millions, not lakhs; Indian, Nepalese and Bangladeshi ones in lakhs', () => {
  const f = (k) => new Intl.NumberFormat(K.CURRENCIES[k].loc).format(1234567);
  assert.equal(f('LKR'), '1,234,567');
  for (const k of ['INR', 'NPR', 'BDT']) assert.equal(f(k), '12,34,567');
});

test('daysLogged: a first week started mid-month counts from the first entry, not the 1st', () => {
  const start = new Date(2026, 11, 1);
  assert.equal(K.daysLogged([{ date: '2026-12-28' }, { date: '2026-12-30' }], start, 31), 4);
  assert.equal(K.daysLogged([{ date: '2026-11-20' }, { date: '2026-12-30' }], start, 31), 31);
  assert.equal(K.daysLogged([{ date: '2026-12-01' }], start, 10), 10);
  assert.equal(K.daysLogged([], start, 10), 10);
  assert.equal(K.daysLogged([{ date: '2026-12-31' }], start, 31), 1);
});

/* ---------------- whole-unit currencies (yen, won) ---------------- */
test('decimals: yen and won have none, every other currency has 2', () => {
  assert.equal(K.decimals('JPY'), 0);
  assert.equal(K.decimals('KRW'), 0);
  assert.equal(K.decimals(K.CURRENCIES.JPY), 0);
  for (const k of Object.keys(K.CURRENCIES).filter((c) => !['JPY', 'KRW'].includes(c))) assert.equal(K.decimals(k), 2, k);
  assert.equal(K.decimals(undefined), 2);
  assert.equal(K.decimals('XYZ'), 2);
});
test('roundTo: whole units for dp 0, paise for 2, and never −0', () => {
  assert.equal(K.roundTo(333.333, 0), 333);
  assert.equal(K.roundTo(666.5, 0), 667);
  assert.ok(Object.is(K.roundTo(-0.4, 0), 0));
  assert.equal(K.roundTo(333.333, 2), 333.33);
  assert.equal(K.roundTo(333.333), 333.33);
});
test('shareOf: ¥1,000 ÷ 3 is ¥333 each, and your share plus what the others owe is still ¥1,000', () => {
  const share = shareOf({ split: 3 }, 1000, 0);
  assert.equal(share, 333);
  assert.equal(r2(1000 - share), 667);
  assert.equal(share + r2(1000 - share), 1000);
  for (const [total, n] of [[1000, 7], [999, 4], [12345, 6], [1, 3], [5, 2]]) {
    const s = shareOf({ split: n }, total, 0);
    assert.ok(Number.isInteger(s), `${total} ÷ ${n}`);
    assert.equal(s + r2(total - s), total);
  }
  assert.equal(shareOf({ custom: 'shares', partsMe: 2, partsOthers: 1, split: 3 }, 100, 0), 67);
  assert.equal(shareOf({ custom: 'exact', exactStr: '120.6', split: 3 }, 300, 0), 121);
  assert.equal(shareOf({ custom: 'exact', exactStr: '1,500', split: 2 }, 3000, 0), 1500);
  // rupees and the rest are unchanged
  assert.equal(shareOf({ split: 3 }, 1000), 333.33);
  assert.equal(shareOf({ split: 3 }, 1000, 2), 333.33);
});
test('amountValue: a yen or won sum comes out whole', () => {
  assert.equal(amountValue('120.4+77', 0), 197);
  assert.equal(amountValue('1000', 0), 1000);
  assert.equal(amountValue('120.4+77'), 197.4);
});
test('yen and won show with no decimals, grouped the way Japan and Korea write them', () => {
  const f = (k, n) => K.CURRENCIES[k].sym + new Intl.NumberFormat(K.CURRENCIES[k].loc, { maximumFractionDigits: K.decimals(k) }).format(n);
  assert.equal(f('JPY', 1234.4), '¥1,234');
  assert.equal(f('KRW', 1234567), '₩1,234,567');
});
test('clean: yen and won are kept as the currency', () => {
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: 'JPY' } }).settings.currency, 'JPY');
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: 'KRW' } }).settings.currency, 'KRW');
  // switching currency only changes how amounts show: saved amounts keep their paise
  assert.equal(clean({ ...sample(), settings: { ...sample().settings, currency: 'JPY' } }).entries[0].share, 98.5);
});
test('toCsv: yen and won values are whole numbers; rupee ones keep their paise', () => {
  const S = clean(sample());
  assert.match(K.toCsv(S), /,98\.5,/);
  S.settings.currency = 'JPY';
  const csv = K.toCsv(S);
  assert.doesNotMatch(csv, /\d\.\d/);
  assert.match(csv, /,99,/);
});

/* ---------------- settling one entry ---------------- */
const pay = (id, amt, o = {}) => ({ id, who: 'Rahul', amt, date: '2026-12-02', ts: 1, ...o });
const netOf = (S) => (balances(S.entries, S.payments).get('rahul') || { net: 0 }).net;

test('settleEntry: both ways with one friend settles only that entry; the rest stays open', () => {
  // Rahul owes you ₹500 for dinner, you owe him ₹300 for a cab: ₹200 his way
  const S = state([owed('d', 'Rahul', 500, { note: 'Dinner' }), iOwed('c', 'Rahul', 300, { note: 'Cab' })]);
  let r = K.settleEntry(S, 'd');
  assert.deepEqual([r.before, r.amt, r.absorbed, r.net], [200, 500, 0, -300]);
  assert.deepEqual(S.entries.map((e) => e.settled), [true, false]);
  assert.deepEqual(reconcile(S), []);
  assert.equal(netOf(S), -300);
  const T = state([owed('d', 'Rahul', 500), iOwed('c', 'Rahul', 300)]);
  r = K.settleEntry(T, 'c');
  assert.deepEqual([r.before, r.amt, r.net], [200, -300, 500]);
  assert.deepEqual(T.entries.map((e) => e.settled), [false, true]);
  // an entry already settled, or one that isn't there, does nothing
  assert.equal(K.settleEntry(T, 'c').error, 'none');
  assert.equal(K.settleEntry(T, 'zz').error, 'none');
});

test('settleEntry: a part payment toward the entry settled is used up by it; one toward the other way stays', () => {
  // dinner ₹500 his way, cab ₹300 yours, and he paid ₹200 toward the dinner: even before
  const S = state([owed('d', 'Rahul', 500), iOwed('c', 'Rahul', 300)], [pay('p', 200)]);
  let r = K.settleEntry(S, 'd');
  // he paid the other ₹300 of dinner: you owe him the cab, not the cab and his ₹200 back
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [0, 200, 300, -300]);
  assert.equal(r.net, r2(r.before - r.amt));
  assert.deepEqual(S.payments, []);
  assert.deepEqual(reconcile(S), []);
  assert.equal(netOf(S), -300);
  assert.equal(S.entries[1].settled, false);
  // settling the cab instead: his ₹200 still counts toward the dinner
  const T = state([owed('d', 'Rahul', 500), iOwed('c', 'Rahul', 300)], [pay('p', 200)]);
  r = K.settleEntry(T, 'c');
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [0, 0, -300, 300]);
  assert.deepEqual(reconcile(T), []);
  assert.equal(T.payments.length, 1);
  assert.equal(netOf(T), 300);
  // you paid him ₹100 toward the cab, then a dinner came his way: settling the cab uses your ₹100
  const U = state([iOwed('c', 'Rahul', 300), owed('d', 'Rahul', 500)], [pay('p', -100)]);
  r = K.settleEntry(U, 'c');
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [300, -100, -200, 500]);
  assert.deepEqual(U.payments, []);
});

test('settleEntry: part payments the other open entries the same way can take stay, and only the rest is used up', () => {
  // dinner ₹500 and lunch ₹300, he paid ₹200: settling lunch leaves dinner with his ₹200 toward it
  const S = state([owed('d', 'Rahul', 500), owed('l', 'Rahul', 300)], [pay('p', 200)]);
  let r = K.settleEntry(S, 'l');
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [600, 0, 300, 300]);
  assert.deepEqual(reconcile(S), []);
  assert.equal(S.entries[0].settled, false);
  // he paid ₹600 of the ₹800: dinner can take ₹500 of it, the other ₹100 was toward lunch
  const T = state([owed('d', 'Rahul', 500), owed('l', 'Rahul', 300)], [pay('p', 250, { ts: 1 }), pay('q', 350, { ts: 2 })]);
  r = K.settleEntry(T, 'l');
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [200, 100, 200, 0]);
  assert.deepEqual(T.payments.map((p) => [p.id, p.amt]), [['p', 150], ['q', 350]]); // the oldest is used first
  assert.equal(r2(T.payments.reduce((t, p) => t + p.amt, 0)), 500);
  // dinner is now exactly covered by what he paid, so it's even
  assert.deepEqual(reconcile(T), ['rahul']);
  assert.equal(netOf(T), 0);
  // a trip's own payment is used first for that trip's entry
  const V = state([owed('g', 'Rahul', 300, { tripId: 't1' }), owed('h', 'Rahul', 100)], [pay('p', 100), pay('q', 300, { trip: 't1', ts: 5 })]);
  V.trips = [{ id: 't1', name: 'Goa' }];
  r = K.settleEntry(V, 'g');
  assert.deepEqual([r.absorbed, r.net], [300, 0]);
  assert.deepEqual(V.payments.map((p) => p.id), ['p']);
});

test('settleEntry: a payment beyond everything open is not lost; settling an entry the other way keeps it', () => {
  // Rahul paid ₹200 for an entry since deleted (you owe him ₹200), then you owe him ₹300 for a cab: ₹500
  const S = state([iOwed('c', 'Rahul', 300)], [pay('p', 200)]);
  const r = K.settleEntry(S, 'c');
  assert.deepEqual([r.before, r.absorbed, r.amt, r.net], [-500, 0, -300, -200]);
  assert.deepEqual(reconcile(S), []);
  assert.equal(netOf(S), -200);
  assert.equal(S.payments.length, 1);
});

test('settleEntry: Undo puts back exactly what was there', () => {
  const S = { entries: [owed('d', 'Rahul', 500), iOwed('c', 'Rahul', 300), owed('l', 'Rahul', 120.5)], payments: [pay('p', 200), pay('q', 450.25, { ts: 2 })], trips: [] };
  const snap = JSON.stringify(S);
  K.settleEntry(S, 'd');
  reconcile(S);
  assert.notEqual(JSON.stringify(S), snap);
  assert.deepEqual(JSON.parse(snap), { entries: [owed('d', 'Rahul', 500), iOwed('c', 'Rahul', 300), owed('l', 'Rahul', 120.5)], payments: [pay('p', 200), pay('q', 450.25, { ts: 2 })], trips: [] });
  // Settle all is unchanged: everything with him squared, payments absorbed
  const A = JSON.parse(snap);
  assert.equal(settleUp(A, 'rahul'), r2(500 - 300 + 120.5 - 650.25));
  assert.equal(A.entries.every((e) => e.settled), true);
  assert.deepEqual(A.payments, []);
});

test('clean: an even split saved in whole yen keeps its whole share on the next load; a wrong share still becomes total ÷ split', () => {
  const S = clean(sample());
  S.settings.currency = 'JPY';
  const c = S.categories[0].id;
  S.entries.push({ ...S.entries[0], id: 'yen', total: 1000, split: 3, share: 333, custom: null, paidAll: true, owedBy: 'Rahul', owedAmt: 667 });
  S.recurring.push({ id: 'ry', catId: c, total: 1000, split: 3, share: 333, mode: 'upi', note: '', paidAll: false, iOwe: false, owedBy: '', day: 5, next: '2027-02-05' });
  let C = clean(JSON.parse(JSON.stringify(S)));
  assert.equal(C.entries.find((e) => e.id === 'yen').share, 333);
  assert.equal(C.entries.find((e) => e.id === 'yen').owedAmt, 667);
  assert.equal(C.recurring.find((r) => r.id === 'ry').share, 333);
  S.entries.find((e) => e.id === 'yen').share = 500;
  C = clean(JSON.parse(JSON.stringify(S)));
  assert.equal(C.entries.find((e) => e.id === 'yen').share, 333.33);
});
