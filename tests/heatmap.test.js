'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { CURRENCIES } = require(path.join(__dirname, '..', 'js', 'core.js'));
globalThis.window = {};
const H = require(path.join(__dirname, '..', 'js', 'heatmap.js'));

test('heatmap: a small day shows its cents or paise, not $0', () => {
  window.KharchaCur = CURRENCIES.USD;
  assert.equal(H.compact(0.4, true), '$0.40');
  assert.equal(H.compact(9.5, true), '$9.50');
  assert.equal(H.compact(12.5, true), '$13'); // no room in a day square
  assert.equal(H.compact(12.5), '$12.50');
  assert.equal(H.compact(12, true), '$12');
  assert.equal(H.compact(99.996, true), '$100');
  assert.equal(H.compact(150.4, true), '$150');
  assert.equal(H.compact(1520, true), '$1.5k');
  assert.equal(H.compact(15834, true), '$16k'); // 15.8k spills out of a day square at 360px
  assert.equal(H.compact(15834), '$15.8k');
  window.KharchaCur = CURRENCIES.INR;
  assert.equal(H.compact(0.3), '₹0.30');
  assert.equal(H.compact(0), '₹0');
  assert.match(H.html({ year: 2026, month: 11, values: { '2026-12-02': 0.45 }, today: '2026-12-31' }), /<span class="hm-amt">₹0\.45<\/span>/);
});

test('heatmap: yen and won days are whole units, even small ones', () => {
  window.KharchaCur = CURRENCIES.JPY;
  assert.equal(H.compact(9.5, true), '¥10');
  assert.equal(H.compact(42.4), '¥42');
  assert.equal(H.compact(1520, true), '¥1.5k');
  window.KharchaCur = CURRENCIES.KRW;
  assert.equal(H.compact(0.4), '₩0');
  assert.equal(H.compact(15834), '₩15.8k');
  window.KharchaCur = CURRENCIES.INR;
});

test('heatmap: in the year view a month still to come cannot be tapped (it used to open this month instead)', () => {
  const h = H.yearHtml({ year: 2027, values: { '2027-01-01': 500 }, today: '2027-01-01', current: 0 });
  const btn = (m) => h.match(new RegExp(`<button[^>]*data-m="${m}"[^>]*>`))[0];
  assert.doesNotMatch(btn(0), /disabled/);
  assert.match(btn(1), / disabled/);
  assert.match(btn(11), / disabled/);
  const past = H.yearHtml({ year: 2026, values: { '2026-12-31': 500 }, today: '2027-01-01', current: 11 });
  assert.doesNotMatch(past, / disabled/);
});
