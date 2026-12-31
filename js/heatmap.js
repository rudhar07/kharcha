/* Kharcha calendar heatmap — window.KharchaHeatmap.html({...}) month view, .yearHtml({...}) year view */
(function () {
  'use strict';

  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var CSS = [
    '.hm{width:100%}',
    '.hm-head,.hm-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}',
    '.hm-head{margin-bottom:6px}',
    '.hm-wd{text-align:center;font-size:11px;font-weight:600;color:var(--muted);letter-spacing:.02em}',
    '.hm-blank{aspect-ratio:1}',
    '.hm-day{appearance:none;-webkit-appearance:none;border:0;margin:0;font:inherit;cursor:pointer;',
    'aspect-ratio:1;min-width:0;border-radius:9px;padding:4px 0 0 5px;display:flex;flex-direction:column;',
    'align-items:flex-start;justify-content:space-between;text-align:left;overflow:hidden;',
    'background:var(--press);color:var(--ink);-webkit-tap-highlight-color:transparent;',
    'transition:transform .12s ease}',
    '.hm-day:active:not(:disabled){transform:scale(.92)}',
    '.hm-day:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '.hm-n{font-size:11px;font-weight:600;line-height:1;opacity:.85}',
    '.hm-amt{font-size:9.5px;font-weight:700;line-height:1;padding-bottom:5px;white-space:nowrap;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
    '.hm-l1{background:color-mix(in srgb,var(--accent) 18%,var(--card))}',
    '.hm-l2{background:color-mix(in srgb,var(--accent) 38%,var(--card))}',
    '.hm-l3{background:color-mix(in srgb,var(--accent) 62%,var(--card));color:#fff}',
    '.hm-l4{background:color-mix(in srgb,var(--accent) 88%,var(--card));color:#fff}',
    '.hm-l3 .hm-n,.hm-l4 .hm-n{opacity:1}',
    '.hm-today{box-shadow:inset 0 0 0 2px var(--ink)}',
    '.hm-day:disabled{cursor:default;opacity:.4;background:transparent;box-shadow:inset 0 0 0 1px var(--line)}',
    '.hm-foot{display:flex;align-items:center;justify-content:space-between;margin-top:10px;font-size:11px;color:var(--muted)}',
    '.hm-peak b{color:var(--ink);font-weight:700}',
    '.hm-legend{display:flex;align-items:center;gap:3px}',
    '.hm-legend i{display:block;width:10px;height:10px;border-radius:3px}','.hm-legend i:not([class]){background:var(--press)}',
    '.hm-legend span{margin:0 3px}',
    '@media (min-width:420px){.hm-n{font-size:12px}.hm-amt{font-size:11px}.hm-day{padding:6px 0 0 7px;border-radius:11px}.hm-amt{padding-bottom:7px}}',
    /* year view: 12 mini months */
    '.hy{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%}',
    '.hy-m{appearance:none;-webkit-appearance:none;border:0;margin:0;font:inherit;color:var(--ink);cursor:pointer;',
    'min-width:0;padding:7px 6px 8px;border-radius:12px;background:transparent;text-align:left;',
    'display:flex;flex-direction:column;gap:5px;-webkit-tap-highlight-color:transparent;transition:transform .12s ease,background .12s ease}',
    '.hy-m:active:not(:disabled){transform:scale(.96);background:var(--press)}',
    '.hy-m:disabled{cursor:default}',
    '.hy-m:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '.hy-cur{box-shadow:inset 0 0 0 1.5px var(--ink)}',
    '.hy-top{display:flex;align-items:baseline;justify-content:space-between;gap:4px;min-width:0}',
    '.hy-name{font-size:11px;font-weight:700;letter-spacing:.02em;line-height:1}',
    '.hy-tot{font-size:10px;font-weight:600;color:var(--muted);line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:-.02em}',
    '.hy-tot.hy-nil{opacity:.6}',
    '.hy-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1.5px}',
    '.hy-grid>i{display:block;aspect-ratio:1;border-radius:2px}',
    ':where(.hy-grid>i){background:var(--press)}', /* zero specificity so .hm-l1..4 win */
    '.hy-grid i.hy-b{background:transparent}',
    '.hy-grid i.hy-f{background:transparent;box-shadow:inset 0 0 0 .5px var(--line)}',
    '.hy-grid i.hy-t{box-shadow:0 0 0 1px var(--ink)}',
    '.hy-anim{animation:hy-in .22s ease-out both}',
    '@keyframes hy-in{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}',
    '.hm-anim{animation:hy-in .22s ease-out both}',
    '@media (prefers-reduced-motion:reduce){.hy-anim,.hm-anim{animation:none}.hy-m,.hm-day{transition:none}}'
  ].join('');

  function injectCss() {
    if (typeof document === 'undefined' || document.getElementById('kh-heatmap-style')) return;
    var s = document.createElement('style');
    s.id = 'kh-heatmap-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function compact(n, cell) {
    var cur = window.KharchaCur || {};
    n = cur.dp === 0 ? Math.round(n) : Math.round(n * 100) / 100; // yen and won are whole units
    var sym = cur.sym || '₹';
    if (cell && sym.trim().length > 1) sym = ''; // "AED ", "Rs " or "S$" won't fit in a day square: the number alone does
    // small amounts keep their paise or cents ($0.40, not $0); a day square only has room for them under 10
    if (n < (cell ? 10 : 100) && Math.round(n * 100) % 100) return sym + n.toFixed(2);
    n = Math.round(n);
    if (n < 1000) return sym + n;
    var k = n / 1000; // a day square has room for ₹16k, not ₹15.8k
    var s = k >= (cell ? 10 : 100) ? String(Math.round(k)) : (Math.round(k * 10) / 10).toFixed(1).replace(/\.0$/, '');
    return sym + s + 'k';
  }

  // sqrt scaling relative to the month's max, so one huge day doesn't wash out the rest
  function level(v, max) {
    if (!(v > 0) || !(max > 0)) return 0;
    var r = Math.sqrt(v / max);
    return r <= 0.3 ? 1 : r <= 0.55 ? 2 : r <= 0.8 ? 3 : 4;
  }

  function html(opts) {
    injectCss();
    var year = opts.year, month = opts.month, values = opts.values || {};
    var today = opts.today || '';
    var money = opts.money || function (n) { return '₹' + Math.round(n).toLocaleString('en-IN'); };
    var days = new Date(year, month + 1, 0).getDate();
    var lead = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-first
    var prefix = year + '-' + pad(month + 1) + '-';

    var max = 0, d, key, v;
    for (d = 1; d <= days; d++) {
      key = prefix + pad(d);
      if (today && key > today) continue;
      v = Number(values[key]) || 0;
      if (v > max) max = v;
    }

    var out = '<div class="hm"><div class="hm-head" aria-hidden="true">';
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (w) { out += '<span class="hm-wd">' + w + '</span>'; });
    out += '</div><div class="hm-grid">';
    for (var i = 0; i < lead; i++) out += '<span class="hm-blank" aria-hidden="true"></span>';

    for (d = 1; d <= days; d++) {
      key = prefix + pad(d);
      var future = !!today && key > today;
      v = future ? 0 : (Number(values[key]) || 0);
      var lv = level(v, max);
      var cls = 'hm-day' + (lv ? ' hm-l' + lv : '') + (key === today ? ' hm-today' : '');
      var label = DAYS[new Date(year, month, d).getDay()] + ', ' + d + ' ' + MONTHS[month] +
        (future ? '' : ': ' + (v > 0 ? money(v) : 'no spend'));
      out += '<button type="button" class="' + cls + '" data-act="drill" data-date="' + key + '"' +
        ' data-level="' + lv + '" aria-label="' + label + '"' + (future ? ' disabled' : '') + '>' +
        '<span class="hm-n">' + d + '</span>' +
        (v > 0 ? '<span class="hm-amt">' + compact(v, true) + '</span>' : '') +
        '</button>';
    }
    out += '</div><div class="hm-foot"><span class="hm-peak">' +
      (max > 0 ? 'Peak <b>' + money(max) + '</b>' : 'No spend yet') + '</span>' +
      '<span class="hm-legend" aria-hidden="true"><span>Less</span><i></i><i class="hm-l1"></i><i class="hm-l2"></i>' +
      '<i class="hm-l3"></i><i class="hm-l4"></i><span>More</span></span></div></div>';
    return out;
  }

  // Year view: 12 mini month calendars, intensity relative to the year's peak day
  function yearHtml(opts) {
    injectCss();
    var year = opts.year, values = opts.values || {};
    var today = opts.today || '';
    var current = opts.current;
    var money = opts.money || function (n) { return '₹' + Math.round(n).toLocaleString('en-IN'); };
    var FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
      'September', 'October', 'November', 'December'];

    var max = 0, m, d, key, v, days, prefix;
    var totals = [];
    for (m = 0; m < 12; m++) {
      days = new Date(year, m + 1, 0).getDate();
      prefix = year + '-' + pad(m + 1) + '-';
      var t = 0;
      for (d = 1; d <= days; d++) {
        key = prefix + pad(d);
        if (today && key > today) continue;
        v = Number(values[key]) || 0;
        if (v > 0) { t += v; if (v > max) max = v; }
      }
      totals.push(t);
    }

    var out = '<div class="hy hy-anim">';
    for (m = 0; m < 12; m++) {
      days = new Date(year, m + 1, 0).getDate();
      prefix = year + '-' + pad(m + 1) + '-';
      var lead = (new Date(year, m, 1).getDay() + 6) % 7; // Monday-first, like the month view
      var tot = totals[m];
      var futureMonth = !!today && (prefix + '01') > today;
      var label = FULL[m] + ' ' + year + ': ' + (futureMonth ? 'upcoming' : tot > 0 ? money(tot) : 'no spend');
      out += '<button type="button" class="hy-m' + (m === current ? ' hy-cur' : '') + '" data-act="heat-month" data-m="' + m + '"' +
        ' aria-label="' + label + '"' + (m === current ? ' aria-current="true"' : '') + (futureMonth ? ' disabled' : '') + '>' +
        '<span class="hy-top" aria-hidden="true"><span class="hy-name">' + MONTHS[m] + '</span>' +
        '<span class="hy-tot' + (tot > 0 ? '' : ' hy-nil') + '">' + (tot > 0 ? compact(tot) : futureMonth ? '' : compact(0)) + '</span></span>' +
        '<span class="hy-grid" aria-hidden="true">';
      for (var i = 0; i < lead; i++) out += '<i class="hy-b"></i>';
      for (d = 1; d <= days; d++) {
        key = prefix + pad(d);
        if (today && key > today) { out += '<i class="hy-f"></i>'; continue; }
        var lv = level(Number(values[key]) || 0, max);
        var cls = (lv ? 'hm-l' + lv : '') + (key === today ? (lv ? ' ' : '') + 'hy-t' : '');
        out += cls ? '<i class="' + cls + '"></i>' : '<i></i>';
      }
      out += '</span></button>';
    }
    return out + '</div>';
  }

  var api = { html: html, yearHtml: yearHtml, compact: compact, level: level };
  if (typeof window !== 'undefined') window.KharchaHeatmap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
