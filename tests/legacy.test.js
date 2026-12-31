'use strict';
// Data saved by older versions of Kharcha, and hand-edited or damaged files, loaded through clean()
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const K = require(path.join(__dirname, '..', 'js', 'core.js'));
const { clean, repeatsDueBy } = K;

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
