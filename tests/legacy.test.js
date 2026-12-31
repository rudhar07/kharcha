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
