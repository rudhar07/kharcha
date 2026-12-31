/* Kharcha - Year in review. Exposes window.KharchaReview:
 *   compute({ entries, categories, goals, year, today? }) -> stats object | null   (pure, no DOM)
 *   image(opts) -> Promise<Blob>   (1080x1350 PNG, same look as recap.js)
 */
(function () {
  'use strict';

  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DAY_MS = 86400000;

  /* ---------- compute (pure) ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // 'YYYY-MM-DD' -> day number (UTC based, so DST never shifts it).
  function dayNum(s) {
    return Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY_MS);
  }

  function numToDate(n) {
    var d = new Date(n * DAY_MS);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function localISO(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function r2(n) { return Math.round(n * 100) / 100; }

  function num(x) { return typeof x === 'number' && isFinite(x) ? x : 0; }

  // Score a spelling of a name: prefer "Riya" over "riya" / "RIYA".
  function caseScore(s) {
    var hasUpper = s !== s.toLowerCase();
    var hasLower = s !== s.toUpperCase();
    if (hasUpper && hasLower) return /^\p{Lu}/u.test(s) ? 3 : 2;
    if (hasUpper) return 1;
    return 0;
  }

  // Group items by trimmed, case-insensitive key; keep the nicest spelling.
  function groupNames(list) {
    var map = {};
    list.forEach(function (it) {
      var raw = String(it.name || '').trim().replace(/\s+/g, ' ');
      if (!raw) return;
      var key = raw.toLowerCase();
      var g = map[key] || (map[key] = { count: 0, amount: 0, spell: {} });
      g.count++;
      g.amount += it.amount;
      g.spell[raw] = (g.spell[raw] || 0) + 1;
    });
    return Object.keys(map).map(function (k) {
      var g = map[k];
      var best = Object.keys(g.spell).sort(function (a, b) {
        return caseScore(b) - caseScore(a) || g.spell[b] - g.spell[a] || (a < b ? -1 : 1);
      })[0];
      return { name: best, count: g.count, amount: r2(g.amount) };
    }).sort(function (a, b) { return b.count - a.count || b.amount - a.amount || (a.name < b.name ? -1 : 1); });
  }

  function compute(input) {
    var o = input || {};
    var year = Number(o.year);
    if (!Number.isInteger(year)) return null;
    var prefix = year + '-';
    var entries = (o.entries || []).filter(function (e) {
      return e && typeof e.date === 'string' && e.date.indexOf(prefix) === 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date);
    });
    if (!entries.length) return null;

    var todayStr = typeof o.today === 'string' ? o.today : localISO(o.today instanceof Date ? o.today : new Date());
    var todayN = dayNum(todayStr);
    var startN = dayNum(year + '-01-01');
    var endN = dayNum(year + '-12-31');
    var lastN = Math.min(endN, todayN);                // last elapsed day of the year
    var elapsed = Math.max(0, lastN - startN + 1);
    // the daily average starts from the day you began logging, not 1 Jan, in the year you started
    var firstEver = (o.entries || []).reduce(function (m, e) {
      return e && typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date < m ? e.date : m;
    }, '9999-99-99');
    var avgDays = Math.max(1, lastN - Math.max(startN, dayNum(firstEver)) + 1);

    var catMap = {};
    (o.categories || []).forEach(function (c) { if (c && c.id) catMap[c.id] = c; });

    var total = 0;
    var byDay = {};
    var byCat = {};
    var byDow = [0, 0, 0, 0, 0, 0, 0];
    var months = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var biggestEntry = null;
    var friends = [];
    var notes = [];

    entries.forEach(function (e) {
      var share = num(e.share);
      total += share;
      byDay[e.date] = (byDay[e.date] || 0) + share;
      byCat[e.catId] = (byCat[e.catId] || 0) + share;
      months[+e.date.slice(5, 7) - 1] += share;
      byDow[new Date(dayNum(e.date) * DAY_MS).getUTCDay()] += share;
      if (!biggestEntry || share > biggestEntry.share) {
        biggestEntry = { date: e.date, share: r2(share), note: String(e.note || ''), catId: e.catId };
      }
      if (e.owedBy && String(e.owedBy).trim()) friends.push({ name: e.owedBy, amount: num(e.total) });
      if (e.note && String(e.note).trim()) notes.push({ name: e.note, amount: share });
    });
    total = r2(total);

    var days = Object.keys(byDay).sort();

    // Biggest day.
    var biggestDay = null;
    days.forEach(function (d) {
      if (!biggestDay || byDay[d] > biggestDay.amount) biggestDay = { date: d, amount: byDay[d] };
    });
    biggestDay.amount = r2(biggestDay.amount);

    // Longest streak of consecutive logged days.
    var best = { days: 0, from: null, to: null };
    var runStart = null;
    var prev = null;
    days.forEach(function (d) {
      var n = dayNum(d);
      if (prev === null || n !== prev + 1) runStart = n;
      prev = n;
      var len = n - runStart + 1;
      if (len > best.days) best = { days: len, from: numToDate(runStart), to: d };
    });

    // Categories.
    var topCats = Object.keys(byCat).map(function (id) {
      var c = catMap[id] || {};
      return {
        catId: id, emoji: c.emoji || '\uD83D\uDCE6', name: c.name || 'Other',
        amount: r2(byCat[id]), pct: total > 0 ? r2(byCat[id] / total * 100) : 0
      };
    }).sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);

    // Friend: the person most often in a split with you.
    var fr = groupNames(friends);
    var topFriend = fr.length ? fr[0] : null;

    // Place: most repeated note (needs at least 2).
    var pl = groupNames(notes);
    var topPlace = pl.length && pl[0].count >= 2 ? { note: pl[0].name, count: pl[0].count, amount: pl[0].amount } : null;

    // Weekday.
    var dow = 0;
    for (var i = 1; i < 7; i++) if (byDow[i] > byDow[dow]) dow = i;
    var busiestWeekday = { dow: dow, label: DOW[dow], amount: r2(byDow[dow]) };

    // Best / quietest month among months with spend.
    months = months.map(r2);
    var bestMonth = null;
    var quietestMonth = null;
    months.forEach(function (amt, idx) {
      if (!(amt > 0)) return;
      if (!bestMonth || amt > bestMonth.amount) bestMonth = { index: idx, amount: amt };
      if (!quietestMonth || amt < quietestMonth.amount) quietestMonth = { index: idx, amount: amt };
    });

    // Goals.
    var goalsSaved = 0;
    var goalsReached = 0;
    (o.goals || []).forEach(function (g) {
      if (!g) return;
      (g.log || []).forEach(function (l) {
        if (l && typeof l.date === 'string' && l.date.indexOf(prefix) === 0) goalsSaved += num(l.amt);
      });
      if (typeof g.done === 'number' && isFinite(g.done) && new Date(g.done).getFullYear() === year) goalsReached++;
    });

    // No-spend days: elapsed days from the first entry of the year with nothing logged.
    // Today only counts once something is logged; the day isn't over yet (like the Stats insights).
    var firstN = dayNum(days[0]);
    var nsEnd = lastN === todayN && !byDay[todayStr] ? lastN - 1 : lastN;
    var noSpendDays = 0;
    if (firstN <= nsEnd) {
      var logged = 0;
      days.forEach(function (d) { var n = dayNum(d); if (n >= firstN && n <= nsEnd) logged++; });
      noSpendDays = (nsEnd - firstN + 1) - logged;
    }

    return {
      year: year,
      total: total,
      entries: entries.length,
      days: days.length,
      daysElapsed: elapsed,
      avgPerDay: r2(total / avgDays),
      topCats: topCats,
      biggestDay: biggestDay,
      biggestEntry: biggestEntry,
      longestStreak: best,
      topFriend: topFriend,
      topPlace: topPlace,
      busiestWeekday: busiestWeekday,
      months: months,
      bestMonth: bestMonth,
      quietestMonth: quietestMonth,
      goalsSaved: r2(goalsSaved),
      goalsReached: goalsReached,
      noSpendDays: noSpendDays,
      firstDate: days[0],
      lastDate: days[days.length - 1]
    };
  }

  /* ---------- image (canvas) ---------- */

  var W = 1080;
  var H = 1350;
  var PAD = 88;
  var FONT = '-apple-system, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  var MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

  var THEMES = {
    dark: { bg: '#17160F', card: '#211F19', text: '#F6F4EF', muted: '#9D988D', line: '#2D2B27', paper: '#F6F4EF', glowA: 0.16 },
    light: { bg: '#F6F4EF', card: '#FFFFFF', text: '#17160F', muted: '#7A766C', line: '#E6E2D8', paper: '#17160F', glowA: 0.10 }
  };

  function font(weight, size) { return weight + ' ' + size + 'px ' + FONT; }

  function str(v) { return v == null ? '' : String(v); }

  function rgba(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(str(hex));
    var n = m ? parseInt(m[1], 16) : 0xE4572E;
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function spacing(ctx, v) { if (ctx.letterSpacing !== undefined) ctx.letterSpacing = v; }

  function fitSize(ctx, text, weight, size, maxW, minSize) {
    var s = size;
    ctx.font = font(weight, s);
    while (s > minSize && ctx.measureText(text).width > maxW) {
      s -= 2;
      ctx.font = font(weight, s);
    }
    return s;
  }

  function ellipsize(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var chars = Array.from(text);
    var lo = 0;
    var hi = chars.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(chars.slice(0, mid).join('').trimEnd() + '\u2026').width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return chars.slice(0, lo).join('').trimEnd() + '\u2026';
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function drawLogo(ctx, cx, cy, r, t, accent) {
    var gap = r * 0.09;
    var shift = r * 0.1;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx - gap, cy + shift, r, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = t.paper;
    ctx.beginPath();
    ctx.arc(cx + gap, cy - shift, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, o, t, accent) {
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    var innerW = W - PAD * 2;

    // Background + accent glow.
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W - 40, 40, 0, W - 40, 40, 620);
    g.addColorStop(0, rgba(accent, t.glowA));
    g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Brand mark.
    drawLogo(ctx, PAD + 30, 110, 28, t, accent);
    ctx.fillStyle = t.text;
    ctx.font = font(800, 42);
    ctx.fillText('Kharcha', PAD + 78, 125);

    // "2026 IN REVIEW".
    var y = 206;
    ctx.fillStyle = accent;
    ctx.font = font(700, 30);
    spacing(ctx, '3px');
    ctx.fillText(ellipsize(ctx, (str(o.year) ? str(o.year) + ' in review' : 'Year in review').toUpperCase(), innerW), PAD, y);
    spacing(ctx, '0px');

    ctx.fillStyle = t.muted;
    ctx.font = font(500, 32);
    ctx.fillText('You spent', PAD, y + 54);

    // Huge total.
    var total = str(o.total) || '\u20B90';
    var ts = fitSize(ctx, total, 800, 150, innerW, 72);
    ctx.fillStyle = t.text;
    spacing(ctx, '-4px');
    ctx.fillText(total, PAD - 4, y + 54 + 14 + ts * 0.78);
    spacing(ctx, '0px');

    // 12-bar month chart.
    var months = (o.months || []).slice(0, 12);
    while (months.length < 12) months.push(0);
    months = months.map(function (v) { return Math.max(0, Number(v) || 0); });
    var max = Math.max.apply(null, months);
    var chartTop = 412;
    var chartH = 100;
    var slot = innerW / 12;
    var bw = Math.min(46, slot - 18);
    months.forEach(function (v, i) {
      var cx = PAD + slot * i + slot / 2;
      var h = max > 0 && v > 0 ? Math.max(8, chartH * v / max) : 6;
      ctx.fillStyle = v > 0 ? accent : t.line;
      ctx.globalAlpha = v > 0 && v < max ? 0.45 : 1;
      roundRect(ctx, cx - bw / 2, chartTop + chartH - h, bw, h, Math.min(10, bw / 2));
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = v === max && v > 0 ? t.text : t.muted;
      ctx.font = font(v === max && v > 0 ? 700 : 500, 24);
      ctx.textAlign = 'center';
      ctx.fillText(MONTH_LETTERS[i], cx, chartTop + chartH + 36);
      ctx.textAlign = 'left';
    });

    // 2-column grid of lines.
    var lines = (o.lines || []).slice(0, 6);
    y = 588;
    var gapC = 16;
    var cardH = 100;
    var cw = (innerW - gapC) / 2;
    lines.forEach(function (l, i) {
      var x = PAD + (i % 2) * (cw + gapC);
      var cy = y + Math.floor(i / 2) * (cardH + gapC);
      ctx.fillStyle = t.card;
      roundRect(ctx, x, cy, cw, cardH, 26);
      ctx.fill();
      ctx.strokeStyle = t.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = t.muted;
      ctx.font = font(500, 24);
      ctx.fillText(ellipsize(ctx, str(l.label), cw - 52), x + 26, cy + 38);
      ctx.fillStyle = t.text;
      var v = str(l.value);
      var vs = fitSize(ctx, v, 750, 36, cw - 52, 24);
      ctx.font = font(750, vs);
      ctx.fillText(ellipsize(ctx, v, cw - 52), x + 26, cy + 80);
    });
    var rows = Math.ceil(lines.length / 2);
    y += rows ? rows * cardH + (rows - 1) * gapC : 0;

    // Category bars (one compact line each).
    var footerY = H - 78;
    var cats = (o.cats || []).slice(0, 4);
    if (cats.length) {
      y += 60;
      ctx.fillStyle = t.text;
      ctx.font = font(750, 34);
      ctx.fillText('Where it went', PAD, y);
      y += 20;
      ctx.fillStyle = t.line;
      ctx.fillRect(PAD, y, innerW, 2);
      var room = (footerY - 44 - 16) - (y + 10);
      var rowH = Math.min(62, room / cats.length);
      y += 10;
      // every row's bar and % end at the same place, set by the widest amount, so the bars line up
      ctx.font = font(700, 30);
      var amtW = cats.reduce(function (w, c) { return Math.max(w, ctx.measureText(str(c.amount)).width); }, 0);
      cats.forEach(function (c) {
        var mid = y + rowH / 2;
        var base = mid + 11;
        ctx.fillStyle = t.text;
        ctx.font = '34px ' + EMOJI_FONT;
        ctx.fillText(str(c.emoji), PAD, base + 1);

        var amt = str(c.amount);
        ctx.font = font(700, 30);
        ctx.textAlign = 'right';
        ctx.fillText(amt, PAD + innerW, base);

        var pct = Math.max(0, Math.min(100, Number(c.pct) || 0));
        var pctTxt = Math.round(pct) + '%';
        ctx.fillStyle = t.muted;
        ctx.font = font(500, 24);
        var pctW = Math.max(ctx.measureText('100%').width, ctx.measureText(pctTxt).width);
        var pctRight = PAD + innerW - amtW - 20;
        ctx.fillText(pctTxt, pctRight, base);
        ctx.textAlign = 'left';

        var nameX = PAD + 54;
        var nameW = 250;
        ctx.fillStyle = t.text;
        ctx.font = font(600, 30);
        ctx.fillText(ellipsize(ctx, str(c.name), nameW), nameX, base);

        var barX = nameX + nameW + 20;
        var barW = pctRight - pctW - 18 - barX;
        if (barW > 20) {
          var bh = 12;
          ctx.fillStyle = t.line;
          roundRect(ctx, barX, mid - bh / 2 + 2, barW, bh, bh / 2);
          ctx.fill();
          if (pct > 0) {
            ctx.fillStyle = accent;
            roundRect(ctx, barX, mid - bh / 2 + 2, Math.max(bh, barW * pct / 100), bh, bh / 2);
            ctx.fill();
          }
        }
        y += rowH;
      });
    }

    // Footer.
    ctx.fillStyle = t.line;
    ctx.fillRect(PAD, footerY - 44, innerW, 2);
    drawLogo(ctx, PAD + 14, footerY - 10, 13, t, accent);
    ctx.fillStyle = t.muted;
    ctx.font = font(500, 28);
    ctx.fillText('Made with Kharcha', PAD + 42, footerY);
  }

  function dataURLToBlob(url) {
    var parts = url.split(',');
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: 'image/png' });
  }

  function toBlob(canvas) {
    return new Promise(function (resolve, reject) {
      var fallback = function () {
        try { resolve(dataURLToBlob(canvas.toDataURL('image/png'))); } catch (e) { reject(e); }
      };
      if (canvas.toBlob) canvas.toBlob(function (b) { if (b) resolve(b); else fallback(); }, 'image/png');
      else fallback();
    });
  }

  function image(opts) {
    var o = opts || {};
    var t = THEMES[o.theme === 'light' ? 'light' : 'dark'];
    var accent = /^#[0-9a-f]{6}$/i.test(str(o.accent)) ? o.accent : '#E4572E';
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      var canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');
      draw(ctx, o, t, accent);
      return toBlob(canvas);
    });
  }

  window.KharchaReview = { compute: compute, image: image };
})();
