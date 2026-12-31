/* Kharcha insights: turns expense entries into up to 4 short, friendly sentences
   for the Stats screen. Pure, no dependencies.
   KharchaInsights.compute({ entries, categories, today, from, to, mode })
   -> [{ icon, text }] (0-4 items, most interesting first) */
(function (root) {
  'use strict';

  var DAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

  function parse(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function fmt(d) {
    var mm = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); } // b - a in days
  function currency() { return root.KharchaCur || { sym: '₹', loc: 'en-IN', scale: 1 }; }
  // whole units from 100 up; below that the paise or cents show, like money() in the app (never for yen or won)
  function money(n) {
    var c = currency(), frac = c.dp !== 0 && Math.abs(n) < 100 && Math.round(Math.abs(n) * 100) % 100 !== 0;
    return c.sym + (frac ? Math.round(n * 100) / 100 : Math.round(n)).toLocaleString(c.loc, { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: frac ? 2 : 0 });
  }
  function num(n) { n = Number(n); return isFinite(n) ? n : 0; }
  function times(x) { var r = Math.round(x * 10) / 10; return (r % 1 ? r.toFixed(1) : String(r)) + 'x'; }
  function isWeekend(d) { var w = d.getDay(); return w === 0 || w === 6; }

  function compute(opts) {
    try { return run(opts || {}); } catch (e) { return []; }
  }

  function run(o) {
    var today = parse(o.today), from = parse(o.from), to = parse(o.to);
    if (!today || !from || !to || to <= from) return [];
    var mode = o.mode === 'week' ? 'week' : 'month';
    // amount thresholds are in rupees; scale them to the currency you use
    var sc = currency().scale > 0 ? currency().scale : 1;
    var unit = mode;
    var cats = {};
    (Array.isArray(o.categories) ? o.categories : []).forEach(function (c) {
      if (c && c.id != null) cats[c.id] = c;
    });
    var entries = (Array.isArray(o.entries) ? o.entries : []).filter(function (e) {
      return e && typeof e.date === 'string' && parse(e.date);
    });
    if (!entries.length) return [];

    var todayKey = fmt(today);
    var tomorrow = addDays(today, 1);
    // Ignore future-dated entries for anything "up to today".
    var pastEntries = entries.filter(function (e) { return e.date <= todayKey; });
    var firstKey = pastEntries.reduce(function (m, e) { return e.date < m ? e.date : m; }, '9999-99-99');
    var firstDate = parse(firstKey);

    // Per-day totals and entry counts (up to today).
    // Totals leave out what a repeat adds (rent on the 1st): that's a date, not a weekday or weekend habit.
    var dayTotal = {}, dayCount = {}, logged = {};
    pastEntries.forEach(function (e) {
      if (!e.recurringId) { dayTotal[e.date] = (dayTotal[e.date] || 0) + num(e.share); logged[e.date] = true; }
      dayCount[e.date] = (dayCount[e.date] || 0) + 1;
    });

    var isCurrent = from <= today && today < to;
    var periodEnd = to < tomorrow ? to : tomorrow; // exclusive, elapsed only
    var fromKey = fmt(from), endKey = fmt(periodEnd);
    var thisWord = isCurrent ? 'this ' + unit : 'that ' + unit;
    // the current period is compared with the same days of the last one, so say so
    var prevWord = isCurrent ? 'this point last ' + unit : 'the ' + unit + ' before';

    var periodEntries = entries.filter(function (e) { return e.date >= fromKey && e.date < endKey; });
    var periodTotal = periodEntries.reduce(function (s, e) { return s + num(e.share); }, 0);
    var enoughPeriod = periodEntries.length >= 5;

    function catLabel(id) { var c = cats[id]; return c && c.name ? c.name : 'Other'; }
    function catIcon(id, fallback) { var c = cats[id]; return c && c.emoji ? c.emoji : fallback; }

    var out = [];
    function add(score, icon, text) { out.push({ score: score, icon: icon, text: text }); }

    var bigCat = null;
    // 7. One big spend share of the period.
    if (enoughPeriod && periodTotal >= 1000 * sc) {
      // rent or another repeat is no news: the big spend worth pointing out is one you chose
      var big = periodEntries.reduce(function (m, e) { return e.recurringId ? m : !m || num(e.share) > num(m.share) ? e : m; }, null);
      var share = big ? num(big.share) / periodTotal : 0;
      if (share >= 0.3) {
        var pct = Math.round(share * 100);
        bigCat = big.catId;
        add(50 + pct / 2, catIcon(big.catId, '💸'),
          'One ' + catLabel(big.catId) + ' spend of ' + money(big.share) + ' is ' + pct + '% of ' + thisWord);
      }
    }

    // 2. Biggest category move vs the previous period at the same point.
    if (enoughPeriod) {
      var n = daysBetween(from, periodEnd);
      var prevFrom = mode === 'week' ? addDays(from, -7) : new Date(from.getFullYear(), from.getMonth() - 1, 1);
      var prevTo = from;
      var prevEnd = addDays(prevFrom, n);
      if (prevEnd > prevTo) prevEnd = prevTo;
      var pf = fmt(prevFrom), pe = fmt(prevEnd);
      var prevAny = entries.some(function (e) { return e.date < pf; }) ||
        entries.some(function (e) { return e.date >= pf && e.date < pe; });
      if (prevAny && firstKey < pe) {
        var cur = {}, prev = {};
        // repeats land on their own dates, so rent would read 'Bills up ₹18,000' every rent week: leave them out
        periodEntries.forEach(function (e) { if (!e.recurringId) cur[e.catId] = (cur[e.catId] || 0) + num(e.share); });
        entries.forEach(function (e) {
          if (e.date >= pf && e.date < pe && !e.recurringId) prev[e.catId] = (prev[e.catId] || 0) + num(e.share);
        });
        var best = null;
        Object.keys(Object.assign({}, cur, prev)).forEach(function (id) {
          var c = cur[id] || 0, p = prev[id] || 0, d = c - p;
          var rel = p > 0 ? Math.abs(d) / p : Infinity;
          if (Math.abs(d) >= 200 * sc && rel >= 0.25 && (!best || Math.abs(d) > Math.abs(best.d))) {
            best = { id: id, d: d, rel: rel };
          }
        });
        if (best) {
          // A rise driven by the one big spend says the same thing twice.
          var dup = bigCat != null && String(best.id) === String(bigCat) && best.d > 0;
          add((dup ? 5 : 40) + Math.min(best.rel, 2) * 10 + Math.min(Math.abs(best.d) / (200 * sc), 10),
            catIcon(best.id, best.d > 0 ? '📈' : '📉'),
            catLabel(best.id) + ' is ' + (best.d > 0 ? 'up ' : 'down ') + money(Math.abs(best.d)) + ' vs ' + prevWord);
        }
      }
    }

    // Window for habit insights: last 8 weeks up to today, not before first entry.
    var winStart = addDays(today, -55);
    if (firstDate && firstDate > winStart) winStart = firstDate;
    var winDays = [];
    for (var d = winStart; d <= today; d = addDays(d, 1)) winDays.push(d);

    // 1. Weekend vs weekday.
    var weekendInsight = null;
    (function () {
      var we = { sum: 0, days: 0, data: 0 }, wd = { sum: 0, days: 0, data: 0 };
      winDays.forEach(function (day) {
        var k = fmt(day), b = isWeekend(day) ? we : wd;
        b.days++;
        b.sum += dayTotal[k] || 0;
        if (dayCount[k]) b.data++;
      });
      if (we.data < 3 || wd.data < 5) return;
      var a = we.sum / we.days, b = wd.sum / wd.days;
      if (a <= 0 && b <= 0) return;
      if (a >= b) {
        var up = b > 0 ? (a - b) / b : Infinity;
        if (up < 0.2) return;
        weekendInsight = 'we';
        var upText = !isFinite(up) ? 'You only spend on weekends'
          : up >= 1 ? 'You spend ' + times(1 + up) + ' as much a day on weekends'
          : 'You spend ' + Math.round(up * 100) + '% more a day on weekends';
        add(30 + Math.min(up, 2) * 10, '📅', upText);
      } else {
        var down = (b - a) / b;
        if (down < 0.2) return;
        weekendInsight = 'wd';
        add(30 + Math.min(down, 1) * 10, '📅',
          'You spend ' + Math.round(down * 100) + '% less a day on weekends');
      }
    })();

    // 4. Priciest weekday.
    (function () {
      if (winDays.length < 28) return;
      var sum = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
      winDays.forEach(function (day) { var w = day.getDay(); sum[w] += dayTotal[fmt(day)] || 0; cnt[w]++; });
      var avg = sum.map(function (s, i) { return cnt[i] ? s / cnt[i] : 0; });
      var top = 0;
      for (var i = 1; i < 7; i++) if (avg[i] > avg[top]) top = i;
      var others = avg.filter(function (_, i) { return i !== top; });
      var mean = others.reduce(function (s, v) { return s + v; }, 0) / others.length;
      if (avg[top] <= 0 || mean <= 0) return;
      var above = (avg[top] - mean) / mean;
      if (above < 0.25) return;
      // Saturday/Sunday topping the list just repeats the weekend line.
      if (weekendInsight === 'we' && (top === 0 || top === 6)) return;
      add(25 + Math.min(above, 2) * 8, '📅', DAY_NAMES[top] + ' are your priciest day: ' + money(avg[top]) + ' on average');
    })();

    // 6. No-spend days in the period.
    if (periodTotal > 0) {
      var noSpend = 0;
      var startNs = firstDate && firstDate > from ? firstDate : from;
      // today only counts once something is logged; the day isn't over yet
      var endNs = isCurrent && !dayCount[todayKey] ? today : periodEnd;
      for (var x = startNs; x < endNs; x = addDays(x, 1)) {
        if (!dayCount[fmt(x)]) noSpend++;
      }
      var need = mode === 'week' ? 1 : 2;
      if (noSpend >= need) {
        add(20 + Math.min(noSpend, 8) * 2, '🌿',
          noSpend + ' no-spend day' + (noSpend === 1 ? '' : 's') + ' ' + thisWord);
      }
    }

    // 5. Logging streak (only meaningful when looking at the current period).
    if (isCurrent) {
      var s = logged[todayKey] ? today : addDays(today, -1); // days you logged yourself, not ones a repeat filled in
      var streak = 0;
      while (logged[fmt(s)]) { streak++; s = addDays(s, -1); }
      if (streak >= 3) {
        add((streak >= 7 ? 28 : 15) + Math.min(streak, 30) / 2, '🔥', streak + '-day logging streak — nice');
      }
    }

    // 3. Typical day for the most frequent category in the period.
    if (enoughPeriod) {
      var catDays = {}, catSum = {};
      periodEntries.forEach(function (e) {
        catDays[e.catId] = catDays[e.catId] || {};
        catDays[e.catId][e.date] = true;
        catSum[e.catId] = (catSum[e.catId] || 0) + num(e.share);
      });
      var topCat = null, topDays = 0;
      Object.keys(catDays).forEach(function (id) {
        var k = Object.keys(catDays[id]).length;
        if (k > topDays || (k === topDays && (catSum[id] || 0) > (catSum[topCat] || 0))) { topCat = id; topDays = k; }
      });
      if (topCat != null && topDays >= 3 && catSum[topCat] > 0) {
        add(10 + Math.min(topDays, 20) / 4, catIcon(topCat, '🧾'),
          'A typical ' + catLabel(topCat) + ' day costs ' + money(catSum[topCat] / topDays));
      }
    }

    out.sort(function (a, b) { return b.score - a.score; });
    var limit = o.limit > 0 ? o.limit : 4; // limit: undocumented, for tests
    return out.slice(0, limit).map(function (i) { return { icon: i.icon, text: i.text }; });
  }

  var api = { compute: compute };
  root.KharchaInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
