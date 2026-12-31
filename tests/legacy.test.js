'use strict';
// Data saved by older versions of Kharcha, and hand-edited or damaged files, loaded through clean()
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const K = require(path.join(__dirname, '..', 'js', 'core.js'));
const { clean, repeatsDueBy, r2 } = K;

const cats = () => [{ id: 'c1', emoji: '🍔', name: 'Food', lastSplit: 1 }, { id: 'c2', emoji: '📦', name: 'Other', lastSplit: 1 }];
const base = (over = {}) => ({ v: 1, entries: [], categories: cats(), settings: {}, ...over });
const ent = (o) => ({ id: 'e', date: '2026-12-01', total: 100, split: 1, catId: 'c1', ...o });

test('legacy: a date that is not on the calendar is never kept as is; with a timestamp it takes that day', () => {
  const ts = new Date(2027, 1, 27, 12).getTime();
  const out = clean(base({
    entries: [ent({ id: 'a', date: '2027-02-30' }), ent({ id: 'b', date: '2027-13-45' }), ent({ id: 'c', date: '0000-00-00' }),
      ent({ id: 'd', date: '2027-02-30', ts }), ent({ id: 'e', date: '2027-02-28' })],
    recurring: [{ id: 'r1', catId: 'c1', total: 100, split: 1, share: 100, day: 5, next: '0000-01-05' },
      { id: 'r2', catId: 'c1', total: 10, split: 1, share: 10, day: 3, freq: 'weekly', wday: 4, next: '2026-12-32' },
      { id: 'r3', catId: 'c1', total: 10, split: 1, share: 10, day: 3, next: '2027-01-03' }],
  }));
  assert.deepEqual(out.entries.map((e) => [e.id, e.date]), [['d', '2027-02-27'], ['e', '2027-02-28']]);
  // a repeat dated in year 0 would otherwise fill the list with 1900s entries
  assert.deepEqual(out.recurring.map((r) => r.id), ['r3']);
  out.recurring.forEach((r) => repeatsDueBy(r, '2027-06-01').forEach((x) => assert.ok(x >= '2027-01-03')));
  assert.deepEqual(clean(out), out);
});

test('legacy: a repeat or favourite with an even split carries total ÷ split, so the entries it adds keep their amount after a reload', () => {
  const out = clean(base({
    recurring: [{ id: 'r', catId: 'c1', total: 100, split: 2, share: 30, day: 5, next: '2027-01-05', paidAll: true, owedBy: 'Raj' },
      { id: 'rx', catId: 'c1', total: 100, split: 2, share: 30, day: 5, next: '2027-01-05', custom: 'exact', paidAll: true, owedBy: 'Raj' }],
    favs: [{ id: 'f', catId: 'c1', total: 90, split: 3, share: 90, name: 'Cab' }],
  }));
  assert.deepEqual(out.recurring.map((r) => r.share), [50, 30]);
  assert.equal(out.favs[0].share, 30);
  // an entry built from each, the way the app adds them, comes back from a reload with the same share and amount owed
  const made = out.recurring.map((r, i) => ({ id: `m${i}`, ts: 1, date: '2027-01-05', total: r.total, split: r.split, share: r.share, catId: r.catId, mode: r.mode,
    note: '', paidAll: r.paidAll, iOwe: r.iOwe, owedBy: r.owedBy, owedAmt: r2(r.total - r.share), settled: false, recurringId: r.id, ...(r.custom ? { custom: r.custom } : {}) }))
    .concat(out.favs.map((f) => ({ id: 'mf', ts: 1, date: '2027-01-05', total: f.total, split: f.split, share: f.share, catId: f.catId, mode: f.mode,
      note: '', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false })));
  const again = clean({ ...out, entries: made });
  assert.deepEqual(again.entries, made);
});

test('legacy: a last-backup time too big to be a date is dropped, so Settings never says "Last backup NaN days ago"', () => {
  assert.equal(clean(base({ settings: { lastBackup: 1e300 } })).settings.lastBackup, 0);
  assert.equal(clean(base({ settings: { lastBackup: 1767225600000 } })).settings.lastBackup, 1767225600000);
  const b = new Date(clean(base({ settings: { lastBackup: 9e15 } })).settings.lastBackup || 1);
  assert.ok(!isNaN(b.getFullYear()));
});

test('legacy: a goal\'s reached time that isn\'t a real time is dropped, so it never shows "Reached on NaN undefined"', () => {
  const g = (done) => ({ id: 'g', name: 'Bike', target: 100, done, log: [{ date: '2026-12-01', amt: 100 }] });
  const out = clean(base({ goals: [g(1e300), { ...g(-5), id: 'h' }, { ...g(1767225600000), id: 'i' }] }));
  assert.deepEqual(out.goals.map((x) => x.done), [undefined, undefined, 1767225600000]);
  assert.deepEqual(clean(out), out);
});

test('legacy: a weekly repeat with no usable day of the month is kept, on its weekday; a monthly one still needs its day', () => {
  const r = { catId: 'c1', total: 300, split: 1, share: 300, freq: 'weekly', wday: 3, next: '2027-01-06' };
  const out = clean(base({ recurring: [{ ...r, id: 'w1' }, { ...r, id: 'w2', day: 0 }, { ...r, id: 'w3', day: 31 }, { ...r, id: 'm1', freq: undefined }] }));
  assert.deepEqual(out.recurring.map((x) => [x.id, x.freq, x.wday, x.day, x.next]), [['w1', 'weekly', 3, 6, '2027-01-06'], ['w2', 'weekly', 3, 6, '2027-01-06'], ['w3', 'weekly', 3, 6, '2027-01-06']]);
  assert.deepEqual(repeatsDueBy(out.recurring[0], '2027-01-20'), ['2027-01-06', '2027-01-13', '2027-01-20']);
  assert.deepEqual(clean(out), out);
});

test('legacy: money put aside for a goal that couldn\'t be kept counts as something dropped, so the saved copy is set aside', () => {
  const raw = base({ goals: [{ id: 'g', name: 'Bike', target: 5000, log: [{ date: '2026-12-01', amt: 500 }, { date: 'someday', amt: 700 }] }] });
  const d = clean(raw);
  assert.equal(d.goals[0].log.length, 1);
  assert.equal(K.droppedSome(raw, d), true);
  const ok = base({ goals: [{ id: 'g', name: 'Bike', target: 5000, log: [{ date: '2026-12-01', amt: 500 }] }] });
  assert.equal(K.droppedSome(ok, clean(ok)), false);
  const lost = base({ entries: [ent({ id: 'a' }), ent({ id: 'b', total: 'lots' })] });
  assert.equal(K.droppedSome(lost, clean(lost)), true);
  assert.equal(K.droppedSome(JSON.parse(JSON.stringify(clean(lost))), clean(clean(lost))), false);
});

// ----- what older versions of the app saved, rebuilt from git history
const OLD_CATS = [['🛺', 'Auto'], ['🍔', 'Food'], ['📦', 'Other']].map(([emoji, name], i) => ({ id: `k${i}`, emoji, name, lastSplit: 1 }));
// the first release (c3bda59): no repeats, trips, goals, favourites or payments; only "I paid all" for friends
const V_FIRST = {
  v: 1,
  entries: [
    { id: 'kx1a', ts: 1766800000000, date: '2026-12-27', total: 120, split: 1, share: 120, catId: 'k0', mode: 'cash', note: 'Station', paidAll: false, owedBy: '', owedAmt: 0, settled: false },
    { id: 'kx1b', ts: 1766810000000, date: '2026-12-27', total: 899, split: 3, share: 299.67, catId: 'k1', mode: 'upi', note: 'Pizza', paidAll: true, owedBy: 'Rahul', owedAmt: 599.33, settled: false },
    { id: 'kx1c', ts: 1766820000000, date: '2026-12-26', total: 400, split: 2, share: 200, catId: 'k1', mode: 'card', note: '', paidAll: true, owedBy: 'Riya', owedAmt: 200, settled: true },
  ],
  categories: OLD_CATS,
  settings: { budget: 12000, theme: 'dark', lastMode: 'cash' },
};
// after saving goals (7ad3b97): monthly repeats, trips, goals, custom splits, "a friend paid", UPI ID, reminder, accent
const V_GOALS = {
  ...V_FIRST,
  entries: V_FIRST.entries.map((e) => ({ ...e, iOwe: false })).concat([
    { id: 'kx2a', ts: 1766900000000, date: '2026-12-28', total: 600, split: 3, share: 100, catId: 'k1', mode: 'upi', note: 'Thali', paidAll: false, iOwe: true, owedBy: 'Sam', owedAmt: 100, settled: false, custom: 'exact', tripId: 'tr1' },
    { id: 'kx2b', ts: 1766910000000, date: '2026-12-05', total: 999, split: 1, share: 999, catId: 'k2', mode: 'card', note: 'Wifi', paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false, recurringId: 'rc1' },
    { id: 'kx2c', ts: 1766920000000, date: '2026-12-28', total: 500, split: 4, share: 125, catId: 'k0', mode: 'upi', note: '', paidAll: true, iOwe: false, owedBy: 'Sam', owedAmt: 375, settled: false, custom: 'shares', parts: [1, 3], tripId: 'tr1' },
  ]),
  categories: OLD_CATS.concat([{ id: 'k9', emoji: '🎮', name: 'Games', lastSplit: 2, budget: 1500, archived: true }]),
  recurring: [{ id: 'rc1', catId: 'k2', total: 999, split: 1, share: 999, mode: 'card', note: 'Wifi', paidAll: false, iOwe: false, owedBy: '', day: 5, next: '2027-01-05' }],
  trips: [{ id: 'tr1', name: 'Goa', ts: 1766890000000 }],
  goals: [{ id: 'gl1', emoji: '🏍️', name: 'Bike', target: 80000, ts: 1766900000000, by: '2027-06-30', log: [{ ts: 1766900000001, date: '2026-12-28', amt: 5000 }, { ts: 1766900000002, date: '2026-12-29', amt: -500 }] }],
  settings: { budget: 12000, theme: 'dark', lastMode: 'cash', upi: 'me@okaxis', remindAt: '21:30', accent: 'green', swipeHinted: true, cel: ['streak:7'] },
};
// weekly repeats before they kept a weekday (caca506): freq only, the weekday is the one of its next date
const V_WEEKLY = { ...V_GOALS, recurring: V_GOALS.recurring.concat([{ id: 'rc2', catId: 'k0', total: 1500, split: 1, share: 1500, mode: 'cash', note: 'Maid', paidAll: false, iOwe: false, owedBy: '', day: 28, next: '2027-01-04', freq: 'weekly' }]) };
// part payments and favourites (476bedf), then payments tagged to a trip (6783a26), currency, budget log, last backup
const V_PAYMENTS = {
  ...V_WEEKLY,
  favs: [{ id: 'fv1', name: 'Chai', catId: 'k1', total: 20, split: 1, share: 20, mode: 'cash' }, { id: 'fv2', name: 'Cab home', catId: 'k0', total: 450, split: 3, share: 150, mode: 'upi' }],
  payments: [
    { id: 'py1', who: 'Rahul', amt: 200, date: '2026-12-29', ts: 1767000000000 },
    { id: 'py2', who: 'Sam', amt: 100, date: '2026-12-30', ts: 1767000000001, trip: 'tr1' },
  ],
  settings: { ...V_WEEKLY.settings, currency: 'INR', budgetLog: { '2026-12': 12000 }, lastBackup: 1767000000000, lastBackupCount: 5 },
};
V_PAYMENTS.recurring = V_PAYMENTS.recurring.map((r) => (r.freq === 'weekly' ? { ...r, wday: 1 } : r));

const counts = (x) => ['entries', 'recurring', 'trips', 'goals', 'favs', 'payments'].map((k) => (x[k] || []).length);
for (const [name, old] of [['first release', V_FIRST], ['saving goals', V_GOALS], ['weekly repeats without a weekday', V_WEEKLY], ['part payments and trips', V_PAYMENTS]]) {
  test(`legacy: data saved by the ${name} version loads with nothing lost and backs up and restores unchanged`, () => {
    const raw = JSON.parse(JSON.stringify(old));
    const d = clean(raw);
    assert.ok(d);
    assert.equal(K.droppedSome(raw, d), false);
    assert.deepEqual(counts(d), counts(raw));
    assert.deepEqual(d.categories.map((c) => [c.id, c.name, !!c.archived]), raw.categories.map((c) => [c.id, c.name, !!c.archived]));
    raw.entries.forEach((e) => {
      const x = d.entries.find((y) => y.id === e.id);
      for (const k of ['date', 'total', 'share', 'catId', 'mode', 'note', 'paidAll', 'owedBy', 'owedAmt', 'settled', 'tripId', 'recurringId', 'custom', 'parts']) assert.deepEqual(x[k], e[k], `${e.id}.${k}`);
      assert.equal(x.iOwe, !!e.iOwe);
    });
    raw.recurring && raw.recurring.forEach((r) => assert.deepEqual({ ...d.recurring.find((y) => y.id === r.id), wday: undefined }, { ...r, wday: undefined }));
    for (const k of ['goals', 'favs', 'payments', 'trips']) if (raw[k]) assert.deepEqual(d[k], raw[k], k);
    for (const k of Object.keys(raw.settings)) assert.deepEqual(d.settings[k], raw.settings[k], `settings.${k}`);
    // a backup made now and restored comes back identical, and restoring it again changes nothing
    const backup = JSON.stringify({ ...d, settings: { ...d.settings, lastBackup: 1767200000000, lastBackupCount: d.entries.length } });
    const back = clean(JSON.parse(backup));
    assert.deepEqual(back, JSON.parse(backup));
    assert.deepEqual(clean(JSON.parse(JSON.stringify(back))), back);
  });
}

test('legacy: a weekly repeat from before weekdays were kept still fires on the weekday of its next date', () => {
  const d = clean(JSON.parse(JSON.stringify(V_WEEKLY)));
  const r = d.recurring.find((x) => x.id === 'rc2');
  assert.equal(r.wday, 1); // 4 Jan 2027 is a Monday
  assert.deepEqual(repeatsDueBy(r, '2027-01-18'), ['2027-01-04', '2027-01-11', '2027-01-18']);
});

test('legacy: damaged files never throw, keep every untouched item, and clean to a state that cleans the same again', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const junk = [null, undefined, NaN, Infinity, -1, 0, 1e300, -0.004, '', '  ', 'abc', '12', '1e3', true, false, [], [1, 2], {}, { a: 1 }, '2027-02-30', '__proto__', '<b>x</b>'];
  for (let round = 0; round < 400; round++) {
    const raw = JSON.parse(JSON.stringify(V_PAYMENTS));
    const touched = new Set();
    for (let n = 1 + rnd(4); n > 0; n--) {
      const k = ['entries', 'recurring', 'goals', 'favs', 'payments', 'trips'][rnd(6)];
      const list = raw[k], i = rnd(list.length), item = list[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const f = Object.keys(item)[rnd(Object.keys(item).length)];
      touched.add(`${k}:${item.id}`);
      if (rnd(5) === 0) list[i] = junk[rnd(junk.length)]; else item[f] = junk[rnd(junk.length)];
      if (k === 'trips' || k === 'entries' || k === 'recurring') touched.add('*'); // others point at these
    }
    if (rnd(3) === 0) raw.settings[Object.keys(raw.settings)[rnd(Object.keys(raw.settings).length)]] = junk[rnd(junk.length)];
    let d;
    assert.doesNotThrow(() => { d = clean(JSON.parse(JSON.stringify(raw))); }, `round ${round}`);
    assert.ok(d, `round ${round}`);
    assert.deepEqual(clean(JSON.parse(JSON.stringify(d))), d, `round ${round}`);
    for (const k of ['entries', 'goals', 'favs', 'recurring']) {
      V_PAYMENTS[k].forEach((x) => { if (!touched.has(`${k}:${x.id}`)) assert.ok(d[k].some((y) => y.id === x.id), `round ${round}: ${k} ${x.id} lost`); });
    }
    if (!touched.has('*')) V_PAYMENTS.payments.forEach((x) => { if (!touched.has(`payments:${x.id}`)) assert.ok(d.payments.some((y) => y.id === x.id), `round ${round}: payment ${x.id} lost`); });
  }
});

test('legacy: files that are not Kharcha data at all are refused, never half-loaded', () => {
  for (const x of [null, 0, 'x', [], {}, { v: 1 }, { v: 2, entries: [], categories: [], settings: {} }, { v: '1', entries: [], categories: OLD_CATS, settings: {} },
    { v: 1, entries: {}, categories: OLD_CATS, settings: {} }, { v: 1, entries: [], categories: OLD_CATS, settings: 'x' }, { v: 1, entries: [], categories: [], settings: {} }]) {
    assert.equal(clean(x), null, JSON.stringify(x));
  }
});

test('legacy: amounts written with thousands grouped, like "1,200" or "1,00,000", are read as numbers instead of dropping the item', () => {
  const out = clean(base({
    entries: [ent({ id: 'a', total: '1,200' }), ent({ id: 'b', total: '1,00,000.50', split: '2' }), ent({ id: 'c', total: ' 1,000,000 ' }), ent({ id: 'd', total: '12,50' }), ent({ id: 'e', total: '1,2,3' })],
    goals: [{ id: 'g', name: 'Bike', target: '80,000', log: [{ date: '2026-12-01', amt: '-1,500' }] }],
    payments: [{ id: 'p', who: 'Raj', amt: '2,500', date: '2026-12-01' }],
    settings: { budget: '15,000' },
  }));
  assert.deepEqual(out.entries.map((e) => [e.id, e.total, e.share]), [['a', 1200, 1200], ['b', 100000.5, 50000.25], ['c', 1000000, 1000000]]);
  assert.deepEqual([out.goals[0].target, out.goals[0].log[0].amt, out.payments[0].amt, out.settings.budget], [80000, -1500, 2500, 15000]);
});

test('legacy: a part payment or money put aside with no date but a timestamp takes that day, like an entry, instead of being dropped', () => {
  const ts = new Date(2026, 11, 20, 12).getTime();
  const out = clean(base({
    entries: [ent({ id: 'a', paidAll: true, split: 2, owedBy: 'Raj' })],
    goals: [{ id: 'g', name: 'Bike', target: 5000, log: [{ ts, amt: 500 }, { ts: 1e300, amt: 1 }, { amt: 2 }] }],
    payments: [{ id: 'p', who: 'Raj', amt: 20, ts }, { id: 'q', who: 'Raj', amt: 5, ts: 0 }],
  }));
  assert.deepEqual(out.goals[0].log, [{ ts, date: '2026-12-20', amt: 500 }]);
  assert.deepEqual(out.payments, [{ id: 'p', who: 'Raj', amt: 20, date: '2026-12-20', ts }]);
  assert.deepEqual(clean(out), out);
});
