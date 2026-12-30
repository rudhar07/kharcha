'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
globalThis.window = {};
require(path.join(__dirname, '..', 'js', 'review.js'));
const R = window.KharchaReview;
const e = (date, share) => ({ date, share, catId: 'f' });

test('review: today is not a no-spend day until the day is over', () => {
  const entries = [e('2026-12-20', 100), e('2026-12-25', 50)];
  // 20-30 Dec is 11 days, 2 logged; the 31st (today, nothing yet) doesn't count
  assert.equal(R.compute({ entries, year: 2026, today: '2026-12-31' }).noSpendDays, 9);
  // once today has an entry it is simply a logged day
  assert.equal(R.compute({ entries: entries.concat(e('2026-12-31', 5)), year: 2026, today: '2026-12-31' }).noSpendDays, 9);
  // a past year counts every day to 31 Dec
  assert.equal(R.compute({ entries, year: 2026, today: '2027-01-05' }).noSpendDays, 10);
  // nothing before today: no no-spend days at all
  assert.equal(R.compute({ entries: [e('2026-12-31', 5)], year: 2026, today: '2026-12-31' }).noSpendDays, 0);
});

test('review: the daily average starts the day you began logging, not 1 Jan', () => {
  // started on 22 Dec: 10 days to the 31st
  assert.equal(R.compute({ entries: [e('2026-12-22', 600), e('2026-12-30', 400)], year: 2026, today: '2026-12-31' }).avgPerDay, 100);
  // logging since last year: the whole year so far counts
  const both = [e('2025-06-01', 10), e('2026-01-01', 365)];
  assert.equal(R.compute({ entries: both, year: 2026, today: '2026-12-31' }).avgPerDay, 1);
});
