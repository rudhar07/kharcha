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
