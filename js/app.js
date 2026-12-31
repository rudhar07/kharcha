'use strict';
(() => {
  /* ================= helpers ================= */
  const KEY = 'kharcha.v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { uid, r2, pad, ymd, parseYmd, addDays, today0, weekStart, monthStart, dayDiff, firstGrapheme, MODES, DEFAULT_CATS, fresh, clean, logBudget, nextMonthly, repeatNext, repeatAfter, repeatsDueBy, amountValue: amountIn, isExpr, parseSms, shareOf: shareIn, usualMode, CURRENCIES, decimals, roundTo, personKey, payKey, balances, recordPayment, settleUp, reconcile, toCsv, csvName, tripBalances, tripRoom, recordTripPayment, hasPerson, renamePerson, daysLogged, settleEntry } = window.KharchaCore;
  let CUR = CURRENCIES.INR; // set from your settings in applyTheme
  // yen and won have no paise or cents: amounts, sums and shares round to whole units for them, to paise for the rest
  const dp = () => decimals(CUR);
  const rm = (n) => roundTo(n, dp());
  const amountValue = (s) => amountIn(s, dp());
  const shareOf = (d, total) => shareIn(d, total, dp());
  // a keypad key; for yen and won an empty space where the decimal point would be
  const keyBtn = (k, label, aria) => (k === '.' && !dp() ? '<span aria-hidden="true"></span>' : `<button class="${/^[0-9.]$/.test(k) ? '' : 'op'}" data-act="key" data-k="${k}" aria-label="${aria || k}">${label || k}</button>`);
  // one number formatter per locale and style, made once: toLocaleString builds a new one on every call
  const NF = {};
  const nf = (frac) => NF[CUR.loc + frac] || (NF[CUR.loc + frac] = new Intl.NumberFormat(CUR.loc, { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 }));
  const money = (n) => {
    n = rm(n);
    const frac = Math.round(Math.abs(n) * 100) % 100 !== 0;
    // the minus goes before the symbol (−₹50, not ₹-50), and a rounding leftover like -0 is just ₹0
    return (n < 0 ? '−' : '') + CUR.sym + nf(frac).format(Math.abs(n));
  };
  // totals and summaries: whole units from 100 up, but a $0.40 coffee stays $0.40 instead of $0
  const moneyR = (n) => money(Math.abs(n) >= 100 ? Math.round(n) : n);

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const shortDate = (d) => `${d.getDate()} ${MON[d.getMonth()]}`;
  const shortDateY = (d) => shortDate(d) + (d.getFullYear() !== today0().getFullYear() ? ` ${d.getFullYear()}` : ''); // with the year when it isn't this one
  const dayLabel = (s) => {
    const d = parseYmd(s), t = today0(), diff = dayDiff(t, d);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return `${DOW[d.getDay()]}, ${shortDate(d)}` + (d.getFullYear() !== t.getFullYear() ? ` ${d.getFullYear()}` : '');
  };

  const MARK = '<svg class="mark" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="116" fill="#17160F"/><path d="M238 116a150 150 0 0 0 0 300z" fill="#E4572E" transform="translate(-6 14)"/><path d="M274 96a150 150 0 0 1 0 300z" fill="#F6F4EF" transform="translate(6 6)"/></svg>';
  const ICON = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6z"/><path d="M13 10l4 4M17 10l-4 4"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.6-2-1-1 .9a4.6 4.6 0 0 1-2.3-2.3l.9-1-1-2z"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  };

  /* ================= state ================= */
  // Rebuild saved or restored data field by field, so a damaged or hand-edited file can't break the app.
  let rawAtRisk = null; // unreadable saved data that couldn't be set aside: it is never saved over
  let S = (() => {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      const j = JSON.parse(raw), d = clean(j);
      if (d) {
        // readable, but some items in it couldn't be kept: a copy of it as it was is set aside before the first save
        const fewer = ['entries', 'categories', 'recurring', 'trips', 'goals', 'favs', 'payments', 'settledPayments'].some((k) => Array.isArray(j[k]) && j[k].length > d[k].length);
        if (fewer) {
          try { if (!Object.keys(localStorage).some((k) => k.startsWith(`${KEY}.unreadable-`) && localStorage.getItem(k) === raw)) localStorage.setItem(`${KEY}.unreadable-${Date.now()}`, raw); } catch (e) { /* no room */ }
        }
        reconcile(d); // part payments that already cover what's owed (a hand-edited backup) square that person off
        return d;
      }
    } catch (e) { /* fall through */ }
    // saved data that can't be read is kept aside, never overwritten, so it can still be rescued
    // one copy is enough: reopening the app before anything new is saved must not fill the phone with copies
    if (raw) {
      try {
        const kept = Object.keys(localStorage).some((k) => k.startsWith(`${KEY}.unreadable-`) && localStorage.getItem(k) === raw);
        if (!kept) localStorage.setItem(`${KEY}.unreadable-${Date.now()}`, raw);
      } catch (e) {
        // no room for a second copy: move it instead, so the first save can't write over the only one
        try { localStorage.removeItem(KEY); localStorage.setItem(`${KEY}.unreadable-${Date.now()}`, raw); }
        catch (e2) { try { localStorage.setItem(KEY, raw); } catch (e3) { /* still held below */ } rawAtRisk = raw; } // until it can be set aside, it is never saved over
      }
    }
    return fresh();
  })();
  // saved data that couldn't be read when the app opened, kept aside (newest last) so it can be saved to a file
  const setAside = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(`${KEY}.unreadable-`)).sort().slice(-3); } catch (e) { return []; } };
  const save = (json) => { // json: S already as text (an Undo snapshot), so it isn't turned into text again
    if (rawAtRisk !== null) {
      try { localStorage.setItem(`${KEY}.unreadable-${Date.now()}`, rawAtRisk); rawAtRisk = null; }
      catch (e) { toast('Not saved: older data on this phone could not be read and there\'s no room to set it aside', null, { label: 'Save a copy', act: 'rescue-raw' }); return false; }
    }
    try { localStorage.setItem(KEY, json || JSON.stringify(S)); return true; }
    catch (e) { toast('Could not save — phone storage may be full'); return false; }
  };

  const ui = { tab: 'home', prevTab: 'home', statsMode: 'week', statsOffset: 0, range: null };
  const STATS_TABS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['range', 'Custom'], ['trips', 'Trips']];
  let sheet = null;      // { type: 'add', d } | { type: 'collect' }
  let eraseArmed = false;
  let eraseKeep = null;  // the Undo of an erase that hasn't yet removed the unreadable copies

  const catOf = (id) => S.categories.find((c) => c.id === id) || { emoji: '📦', name: 'Other' };
  const sumRange = (from, to) => r2(S.entries.reduce((a, e) => (e.date >= from && e.date < to ? a + e.share : a), 0));
  const inRange = (from, to) => S.entries.filter((e) => e.date >= from && e.date < to);
  // part payments dated in a range (all of them with no range), settled ones too: what the CSV exports
  const paysIn = (from, to) => (S.payments || []).concat(S.settledPayments || []).filter((x) => x.amt && (!from || (x.date >= from && x.date < to)));
  const sorted = (list) => list.slice().sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1));
  const firstDay = () => S.entries.reduce((m, e) => (e.date < m ? e.date : m), '9999'); // the day you started logging
  const pending = () => S.entries.filter((e) => (e.paidAll || e.iOwe) && !e.settled && e.owedAmt > 0);
  function monthCatSpend(catId) {
    const t = today0(), ms = ymd(monthStart(t)), me = ymd(new Date(t.getFullYear(), t.getMonth() + 1, 1));
    return r2(S.entries.reduce((a, e) => (e.catId === catId && e.date >= ms && e.date < me ? a + e.share : a), 0));
  }
  // where this month is heading: everyday spending at its pace so far, plus repeats like rent counted on their own dates, not once a day
  // (in the month you started, at the pace of the days since your first entry, not since the 1st)
  function monthPace(ms, me, elapsed, mdays) {
    const end = ymd(me), live = new Set((S.recurring || []).map((r) => r.id));
    let fixed = repeatsDue(end), flow = 0;
    inRange(ymd(ms), end).forEach((e) => { if (live.has(e.recurringId)) fixed += e.share; else flow += e.share; });
    return Math.round(fixed + flow + (flow / daysLogged(S.entries, ms, elapsed)) * (mdays - elapsed));
  }
  // repeats still to come before a date, like Netflix on the 14th or the maid next Saturday
  function repeatsDue(end) {
    const td = ymd(today0());
    let sum = 0;
    (S.recurring || []).forEach((r) => {
      for (let x = r.next, i = 0; x > td && x < end && i < 6; x = repeatAfter(r, x), i++) sum += r.share;
    });
    return r2(sum);
  }
  const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  // a monthly repeat's day as "the …": 31 lands on every month's last day, so it says so
  const monthDay = (n) => (n === 31 ? 'last day' : ordinal(n));
  // add every repeat that has come due, each missed week or month once (catches up after the app wasn't opened for a while)
  function runRecurring() {
    const td = ymd(today0());
    let n = 0;
    (S.recurring || []).forEach((r) => {
      repeatsDueBy(r, td).forEach((date) => {
        const e = {
          id: uid(), ts: Date.now() + n, date, total: r.total, split: r.split, share: r.share, catId: r.catId, mode: r.mode,
          note: r.note, paidAll: r.paidAll, iOwe: r.iOwe, owedBy: r.owedBy,
          owedAmt: r.paidAll ? r2(r.total - r.share) : r.iOwe ? r.share : 0, settled: false, recurringId: r.id,
        };
        if (r.custom) e.custom = r.custom;
        if (r.parts) e.parts = r.parts.slice();
        S.entries.push(e); n++;
        r.next = repeatAfter(r, date);
      });
    });
    if (n) save();
    return n;
  }
  const CAT_COLORS = ['#E4572E', '#2F9E6B', '#3B7BE8', '#8A5CDB', '#D6407A', '#D99A1E', '#17A2B8', '#7A8B2E', '#B8562E', '#5B6CE0', '#C2410C', '#0F9488'];
  function catColor(c) { const i = S.categories.findIndex((x) => x.id === c.id); return CAT_COLORS[(i < 0 ? 0 : i) % CAT_COLORS.length]; }
  const tripOf = (id) => (S.trips || []).find((t) => t.id === id);
  // a name typed again for a trip that's still open picks that trip instead of making a second one
  function tripNamed(name) {
    const k = name.toLowerCase(), same = (S.trips || []).find((t) => !t.closed && t.name.toLowerCase() === k);
    if (same) return same;
    const t = { id: uid(), name, ts: Date.now() };
    S.trips = S.trips || []; S.trips.push(t);
    return t;
  }
  // keep tagging the trip you picked for an entry in the last 3 days, so a Goa trip needs one tap to start
  // one-tap adds (favourites, Add again) take the tag but don't stretch those 3 days, or the trip would never end
  function activeTripId() {
    const since = Date.now() - 3 * 864e5;
    const t = (S.trips || []).filter((x) => !x.closed && x.used > since).sort((a, b) => b.used - a.used)[0];
    return t ? t.id : null;
  }
  // a one-tap add put on a trip says so, since nothing else on screen shows it
  const tripNote = (e) => (e.tripId && tripOf(e.tripId) ? ` · 🧳 ${tripOf(e.tripId).name}` : '');
  // unnamed people are never lumped together: each unnamed entry is its own person
  // the nicest spelling of a person's name across entries ("Rahul" over "rahul")
  function displayName(k, fallback) {
    let best = '';
    for (const e of S.entries) {
      const n = (e.owedBy || '').trim();
      if (!n || personKey(e) !== k) continue;
      if (!best || (best === best.toLowerCase() && n !== n.toLowerCase())) best = n;
    }
    // a friend with part payments and no entries left is known by the name on those
    if (!best) (S.payments || []).forEach((p) => { if (p.who && payKey(p) === k && (!best || (best === best.toLowerCase() && p.who !== p.who.toLowerCase()))) best = p.who; });
    return best || fallback;
  }
  // expenses you log again and again (same category, bill and split) in the last 30 days
  // ones a repeat adds by itself (rent, the weekly maid) are left out: a tap would pay them twice
  function repeats() {
    const from = ymd(addDays(today0(), -30));
    const live = new Set(S.categories.filter((c) => !c.archived).map((c) => c.id));
    const m = new Map();
    S.entries.forEach((e) => {
      if (e.date < from || !live.has(e.catId) || e.recurringId) return;
      const k = `${e.catId}|${e.total}|${e.share}`;
      const x = m.get(k) || { e, n: 0 };
      x.n++; if (e.ts > x.e.ts) x.e = e;
      m.set(k, x);
    });
    return [...m.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.e);
  }

  /* ================= rendering: shared bits ================= */
  function itemRow(e, onTrip) { // onTrip: the trip whose own page this is, where naming it on every row is noise
    const c = catOf(e.catId);
    const meta = [];
    const rep = e.recurringId && (S.recurring || []).find((x) => x.id === e.recurringId); // a stopped repeat's entries no longer say they repeat
    if (rep) meta.push(rep.freq === 'weekly' ? '🔁 weekly' : '🔁 monthly');
    if (e.tripId && tripOf(e.tripId) && e.tripId !== onTrip) meta.push(`🧳 ${esc(tripOf(e.tripId).name)}`);
    if (e.custom) meta.push(`${money(e.total)} · custom split`);
    else if (e.split > 1) meta.push(`${money(e.total)} ÷ ${e.split}`);
    meta.push(MODES[e.mode] || 'UPI');
    let owe = '';
    if (e.paidAll && e.owedAmt > 0) {
      owe = e.settled
        ? `<span class="owe done">Collected</span>`
        : `<span class="owe">+${money(e.owedAmt)} to collect</span>`;
    } else if (e.iOwe && e.owedAmt > 0) {
      owe = e.settled
        ? `<span class="owe done">Paid back</span>`
        : `<span class="owe neg">you owe ${money(e.owedAmt)}</span>`;
    }
    return `<button class="item ${e.id === ui.flashId ? 'flash' : ''}" data-act="edit" data-id="${e.id}" data-swipe="1">
      <span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span>
      <span class="grow"><span class="t">${esc(c.name)}</span>${e.note ? `<span class="desc">${esc(e.note)}</span>` : ''}<span class="m">${meta.join(' · ')}</span></span>
      <span class="amt num">${money(e.share)}${owe}</span>
    </button>`;
  }

  // tiny 7-day trend for the Today card
  function spark7() {
    const t = today0(), vals = [];
    for (let i = 6; i >= 0; i--) { const d = addDays(t, -i); vals.push(sumRange(ymd(d), ymd(addDays(d, 1)))); }
    const max = Math.max(...vals, 1), W = 100, H = 38, step = W / 6;
    const pts = vals.map((v, i) => [i * step, H - 3 - (v / max) * (H - 8)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    return `<button class="spark" data-act="jump" data-mode="week" aria-label="Last 7 days, open this week">
      <svg viewBox="-5 -5 ${W + 10} ${H + 10}" width="${W + 10}" height="${H + 10}" aria-hidden="true">
        <path d="${line}L${W},${H}L0,${H}Z" class="spark-area"/><path d="${line}" class="spark-line"/>
        ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === 6 ? 4 : 2.2}" class="${i === 6 ? 'spark-now' : 'spark-dot'}"/>`).join('')}
      </svg><span>Last 7 days</span></button>`;
  }

  /* ----- smart category: guess from a description or a shop name ----- */
  const CAT_HINTS = {
    food: ['swiggy', 'zomato', 'biryani', 'pizza', 'lunch', 'dinner', 'breakfast', 'restaurant', 'dominos', 'kfc', 'mcdonalds', 'burger', 'thali', 'dosa'],
    cab: ['uber', 'ola', 'rapido', 'taxi', 'cab', 'blusmart'],
    auto: ['auto', 'rickshaw'],
    metro: ['metro', 'dmrc', 'train', 'irctc', 'local'],
    chai: ['chai', 'tea', 'coffee', 'starbucks', 'chaayos'],
    groceries: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery', 'groceries', 'vegetables', 'sabzi', 'milk', 'kirana'],
    shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'decathlon'],
    fun: ['netflix', 'pvr', 'inox', 'bookmyshow', 'movie', 'spotify', 'hotstar', 'prime'],
    bills: ['electricity', 'recharge', 'jio', 'airtel', 'wifi', 'broadband', 'bill', 'rent', 'gas', 'water'],
    health: ['pharmacy', 'medicine', 'medicines', 'apollo', 'doctor', 'hospital', '1mg', 'pharmeasy', 'clinic'],
  };
  const DEFAULT_EMOJI = Object.fromEntries(DEFAULT_CATS.map(([e, n]) => [n.toLowerCase(), e]));
  const NOT_HINTS = new Set(['the', 'and', 'with', 'for', 'from', 'paid', 'sent', 'upi', 'txn', 'ref', 'bank', 'acct', 'account', 'debited', 'credited', 'rs', 'inr']);
  const hintWords = (s) => (String(s || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !NOT_HINTS.has(w));
  function guessCat(text) {
    const words = hintWords(text);
    if (!words.length) return null;
    const live = S.categories.filter((c) => !c.archived), liveIds = new Set(live.map((c) => c.id));
    // your own history first: past descriptions that share a word
    const score = new Map();
    S.entries.forEach((e) => {
      if (!e.note || !liveIds.has(e.catId)) return;
      if (hintWords(e.note).some((w) => words.includes(w))) score.set(e.catId, (score.get(e.catId) || 0) + 1);
    });
    if (score.size) return [...score.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const c of live) { const n = c.name.toLowerCase(); if (words.some((w) => w === n || w === `${n}s`)) return c.id; }
    for (const [name, keys] of Object.entries(CAT_HINTS)) {
      // a starter category you renamed (Food to Khana) still keeps its emoji, so its hints still find it
      const c = live.find((x) => x.name.toLowerCase() === name) || live.find((x) => x.emoji === DEFAULT_EMOJI[name]);
      if (c && keys.some((k) => words.includes(k))) return c.id;
    }
    return null;
  }

  // while you type a description, offer the category it looks like
  function catHintHtml(d) {
    const g = d.note && d.note.trim().length >= 3 ? guessCat(d.note) : null;
    if (!g || g === d.catId) return '';
    const c = catOf(g);
    return `<button class="chip cat-hint" data-act="cat-switch" data-id="${g}">Looks like ${esc(c.emoji)} ${esc(c.name)} · switch</button>`;
  }

  /* ----- favourites: a place you go often, with its usual amount and split ----- */
  const favKey = (s) => String(s || '').trim().toLowerCase();
  function favList() {
    const pinned = (S.favs || []).filter((f) => S.categories.some((c) => c.id === f.catId && !c.archived)).map((f) => ({ ...f, pinned: true }));
    const have = new Set(pinned.map((f) => favKey(f.name)));
    // descriptions used 3+ times in the last 90 days become suggestions, using the latest amount
    const from = ymd(addDays(today0(), -90)), m = new Map();
    S.entries.forEach((e) => {
      const k = favKey(e.note);
      if (!k || e.date < from || have.has(k) || catOf(e.catId).archived || e.recurringId) return;
      const x = m.get(k) || { n: 0, e };
      x.n++; if (e.ts > x.e.ts) x.e = e;
      m.set(k, x);
    });
    const auto = [...m.values()].filter((x) => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4)
      .map(({ e }) => ({ id: `a-${e.id}`, name: e.note, catId: e.catId, total: e.total, split: e.split, share: e.share, mode: e.mode, custom: e.custom, parts: e.parts }));
    return pinned.concat(auto).slice(0, 8);
  }
  const favChip = (f) => `<button class="chip fav-chip" data-act="fav-add" data-id="${f.id}"><span class="fav-nm">${f.pinned ? '⭐ ' : ''}${esc(catOf(f.catId).emoji)} ${esc(f.name)}</span> <span class="num">${money(f.total)}${f.custom ? ` · ${money(f.share)}` : f.split > 1 ? ` ÷ ${f.split}` : ''}</span></button>`;
  function addFromFav(id, date) {
    const f = favList().find((x) => x.id === id);
    if (!f) return;
    const snap = JSON.stringify(S);
    const e = {
      id: uid(), ts: Date.now(), date: date || ymd(today0()), total: f.total, split: f.split, share: f.share, catId: f.catId, mode: f.mode,
      note: f.name, paidAll: false, iOwe: false, owedBy: '', owedAmt: 0, settled: false,
    };
    if (f.custom) e.custom = f.custom;
    if (f.parts) e.parts = f.parts.slice();
    const trip = activeTripId();
    if (trip) e.tripId = trip;
    S.entries.push(e);
    flash(e.id);
    buzz(15);
    if (sheet) { sheet.done = true; closeSheet(); }
    commit(snap, `Added ${money(e.share)} · ${f.name}${e.date !== ymd(today0()) ? ` · ${dayLabel(e.date)}` : ''}${tripNote(e)}`);
  }
  function saveFav(entry, on) {
    const k = favKey(entry.note || catOf(entry.catId).name);
    S.favs = (S.favs || []).filter((f) => favKey(f.name) !== k);
    if (!on) return;
    const f = { id: uid(), name: entry.note || catOf(entry.catId).name, catId: entry.catId, total: entry.total, split: entry.split, share: entry.share, mode: entry.mode };
    if (entry.custom) f.custom = entry.custom;
    if (entry.parts) f.parts = entry.parts.slice();
    S.favs.unshift(f);
    S.favs = S.favs.slice(0, 20);
  }
  const isFav = (d) => (S.favs || []).some((f) => favKey(f.name) === favKey(d.note || (d.catId ? catOf(d.catId).name : '')));

  /* ----- voice add: "auto 197 split 2" ----- */
  let listening = null, voiceEl = null, voiceSkip = false;
  // Safari sometimes never says it stopped, so never wait on it: forget the session as soon as it's done
  function stopVoice() { const l = listening; listening = null; if (l) { try { l.stop(); } catch (e) { /* already stopped */ } } }
  // one overlay with three states: ready (holding +), listening, and type-or-dictate (always works on iPhone)
  function voiceUI(state, msg) {
    if (!voiceEl) {
      voiceEl = document.createElement('div');
      voiceEl.id = 'listen';
      voiceEl.setAttribute('role', 'dialog');
      voiceEl.setAttribute('aria-label', 'Add by voice');
      document.body.appendChild(voiceEl);
      // on Home nothing else holds a Back step, so the card takes one: Back closes the card, not the app
      if (!sheet && ui.tab === 'home') history.pushState({ kh: 'voice' }, '');
    }
    const ex = '"auto 197 split 2"';
    const body = {
      ready: `<div class="mic">🎤</div><b>Let go, then speak</b><span>Say something like<br>${ex}</span>`,
      listening: `<div class="mic live">🎤</div><b>Listening…</b><span id="listen-heard">Say something like<br>${ex}</span>
        <div class="l-btns"><button class="btn small accent" data-act="voice-done">Done</button><button class="btn small" data-act="voice-type">⌨️ Type instead</button></div>`,
      type: `<div class="mic still">⌨️</div><b>${esc(msg || 'Type or dictate it')}</b><span>Tap the box, then the 🎤 on your keyboard, and say ${ex}</span>
        <div class="say-row"><input class="txt" id="kh-say" placeholder="auto 197 split 2" aria-label="What you spent, like auto 197 split 2" autocomplete="off" autocapitalize="off" enterkeyhint="done"><button class="btn small accent" data-act="voice-say">Add</button></div>
        <div class="l-btns"><button class="btn small" data-act="voice-retry">🎤 Try voice again</button></div>`,
    }[state];
    voiceEl.innerHTML = `<div class="listen-card"><button class="icon-btn l-x" data-act="voice-close" aria-label="Close">${ICON.close}</button>${body}</div>`;
  }
  // keepStep: the sheet opening next takes over the card's Back step
  function closeVoice(keepStep) {
    voiceSkip = true; stopVoice();
    if (voiceEl) { const el = voiceEl; voiceEl = null; el.classList.add('out'); setTimeout(() => { el.remove(); reloadIfIdle(); }, 250); }
    if (!keepStep && history.state && history.state.kh === 'voice') { ignorePop = true; history.back(); }
  }
  function handleSaid(text) {
    const V = window.KharchaVoice;
    text = String(text || '').trim();
    if (!text) return;
    const r = V && V.parse(text, { categories: S.categories.filter((c) => !c.archived), guess: guessCat });
    if (!r) { voiceUI('type', `Heard "${text}" but no amount in it`); const i = $('#kh-say'); if (i) i.value = text; return; }
    if (r.amount >= 1e8) { voiceUI('type', `Heard "${text}" but that amount is too big`); const i = $('#kh-say'); if (i) i.value = text; return; }
    closeVoice(true);
    voiceEntry(r, text);
  }
  function startVoice() {
    const V = window.KharchaVoice;
    if (!V) return;
    if (!V.supported()) { voiceUI('type', "Voice isn't available in this browser"); return; }
    if (listening) return;
    buzz(20);
    voiceSkip = false;
    voiceUI('listening');
    let mine = null;
    const forget = () => { if (listening === mine) listening = null; };
    mine = listening = V.listen({
      lang: 'en-IN',
      onHear: (t) => { if (listening !== mine) return; const h = $('#listen-heard'); if (h) h.textContent = `"${t}"`; },
      onResult: (text) => { const live = listening === mine; forget(); if (live && !voiceSkip) handleSaid(text); },
      onError: (code) => {
        const live = listening === mine;
        forget();
        if (!live || voiceSkip) return;
        const msg = {
          // the way to unblock it differs: iPhone and iPad in the Settings app, Android and the rest in the browser
          denied: /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
            ? 'Microphone is blocked. Allow it in Settings → Safari → Microphone'
            : "Microphone is blocked. Allow it for Kharcha in your browser's site settings",
          dictation: 'Turn on Dictation: Settings → General → Keyboard → Enable Dictation',
          nothing: "Didn't hear anything",
          network: 'Voice needs an internet connection',
          unsupported: "Voice isn't available here",
        }[code] || 'Voice stopped';
        voiceUI('type', msg);
      },
      onEnd: forget,
    });
    // if Safari never reports back at all, don't leave Listening… on screen
    setTimeout(() => { if (listening === mine) { stopVoice(); voiceUI('type', "Didn't hear anything"); } }, 12000);
  }
  function voiceEntry(r, heard) {
    if (!sheet || sheet.type !== 'add' || sheet.d.id || sheet.d.recId) openAdd();
    const d = sheet.d;
    d.amountStr = String(rm(r.amount));
    d.custom = null; d.exactStr = '';
    // "dinner 900 split" with no number: open on the split buttons with none picked, so the person taps how many
    d.askSplit = !!r.askSplit;
    if (d.askSplit) { d.split = 1; d.splitTouched = true; }
    else if (r.split > 1) { d.split = r.split; d.splitTouched = true; }
    if (r.note) d.note = r.note;
    if (r.catId) { d.catId = r.catId; if (!d.splitTouched) d.split = usualSplit(r.catId); catMode(d); }
    d.step = r.catId ? 3 : 2;
    renderSheet();
    toast(`Heard "${heard}"`);
  }

  /* ----- saving goals ----- */
  const goalSaved = (g) => r2((g.log || []).reduce((a, l) => a + l.amt, 0));
  // whole percent, counted in paise so 29 of 100 reads 29%, not 28%
  const goalPct = (g, saved) => Math.min(100, Math.floor(Math.round(saved * 100) / g.target));
  function goalPace(g, saved) {
    if (saved >= g.target) return g.done ? `Reached on ${shortDateY(new Date(g.done))} 🎉` : 'Reached 🎉';
    const left = r2(g.target - saved);
    if (!g.by) return `${money(left)} to go`;
    const days = dayDiff(parseYmd(g.by), today0());
    if (days < 0) return `${money(left)} to go · target date passed`;
    const weeks = Math.max(1, Math.ceil((days + 1) / 7));
    return `${money(left)} to go · ${money(Math.ceil(left / weeks))} a week to make it by ${shortDateY(parseYmd(g.by))}`;
  }
  function ring(pct, size, stroke, inner) {
    const h = size / 2, r = (size - stroke) / 2, c = +(2 * Math.PI * r).toFixed(1);
    const off = +(c * (1 - Math.max(0, Math.min(1, pct)))).toFixed(1);
    return `<span class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${h}" cy="${h}" r="${r}" class="ring-bg" stroke-width="${stroke}"/><circle cx="${h}" cy="${h}" r="${r}" class="ring-fg ${pct >= 1 ? 'full' : ''}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="--full:${c}" transform="rotate(-90 ${h} ${h})"/></svg><span class="ring-in">${inner}</span></span>`;
  }
  function goalsHome() {
    const gs = S.goals || [];
    if (!gs.length) {
      return S.entries.length >= 5 ? `<button class="card goal-start" data-act="goal-new"><span class="em">🎯</span><span class="grow"><b>Start a saving goal</b><span class="sub" style="display:block;margin:0">Goa trip, a new phone, an emergency fund…</span></span>${ICON.chev}</button>` : '';
    }
    return `<div class="h3-row"><h3>Saving goals</h3><button class="link" data-act="goal-new">+ New goal</button></div><div class="goals">${gs.map((g) => {
      const saved = goalSaved(g), pct = saved / g.target;
      return `<button class="card goal ${pct >= 1 ? 'done' : ''}" data-act="goal-open" data-id="${g.id}">${ring(pct, 56, 6, `<span class="ring-e">${esc(g.emoji)}</span>`)}<span class="grow"><b>${esc(g.name)}</b><span class="num gl">${money(Math.floor(saved))} <span class="label">of ${money(g.target)} · ${goalPct(g, saved)}%</span></span><span class="sub gs">${goalPace(g, saved)}</span></span>${ICON.chev}</button>`;
    }).join('')}</div>`;
  }

  // days in a row with at least one entry, up to today (or yesterday if today is still empty)
  // what a repeat adds by itself (the maid, rent) isn't you logging, so it doesn't keep a streak going
  function logStreak() {
    const days = new Set(S.entries.filter((e) => !e.recurringId).map((e) => e.date));
    let d = today0();
    if (!days.has(ymd(d))) d = addDays(d, -1);
    let n = 0;
    while (days.has(ymd(d)) && n < 999) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ================= home ================= */
  function homeView() {
    const t = today0(), td = ymd(t);
    const todayTot = sumRange(td, ymd(addDays(t, 1)));
    const todayCount = S.entries.filter((e) => e.date === td).length;
    const ws = weekStart(t), ms = monthStart(t), me = new Date(t.getFullYear(), t.getMonth() + 1, 1);
    const week = sumRange(ymd(ws), ymd(addDays(ws, 7)));
    const month = sumRange(ymd(ms), ymd(me));
    const tile = (v) => (Math.abs(v) >= 100 ? Math.round(v) : v); // whole units from 100 up so they always fit, but a $0.40 week isn't $0

    let budget = '';
    const B = Number(S.settings.budget) || 0;
    if (B > 0) {
      const pct = Math.min(100, (month / B) * 100);
      const left = r2(B - month);
      const daysLeft = dayDiff(me, t);
      const elapsed = dayDiff(t, ms) + 1, mdays = dayDiff(me, ms);
      const pace = daysLogged(S.entries, ms, elapsed) >= 3 && elapsed < mdays && month > 0 ? monthPace(ms, me, elapsed, mdays) : 0;
      const paceTxt = pace ? ` · on pace for ${money(pace)}${pace > B ? ' ⚠️' : ''}` : '';
      // what a day can take once the repeats still due this month (Netflix, the maid) are set aside
      const due = daysLeft > 1 ? repeatsDue(ymd(me)) : 0, free = r2(left - due);
      const perDay = daysLeft === 1 ? ' · last day of the month'
        : !due ? ` · about ${money(Math.floor(left / daysLeft))} a day for the next ${daysLeft} days`
          : free > 0 ? ` · about ${money(Math.floor(free / daysLeft))} a day for the next ${daysLeft} days, after ${money(due)} of repeats`
            : ` · ${money(due)} of repeats still to come`;
      const note = left >= 0
        ? `${money(left)} left${perDay}${paceTxt}`
        : `Over budget by ${money(-left)}${paceTxt}`;
      budget = `<div class="card budget ${left < 0 ? 'over' : ''}">
        <div class="line"><span class="label">${MONTH[t.getMonth()]} budget</span><span class="num"><b>${money(month)}</b> <span class="label">of ${money(B)}</span></span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="sub">${note}</div>
      </div>`;
    }

    const cb = S.categories.filter((c) => !c.archived && c.budget > 0);
    if (cb.length) {
      budget += `<div class="card cat-budgets"><div class="label" style="margin-bottom:4px">Category budgets · ${MONTH[t.getMonth()]}</div>${cb.map((c) => {
        const spent = monthCatSpend(c.id), pct = (spent / c.budget) * 100;
        const cls = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : '';
        return `<div class="cb-row ${cls}">
          <span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span>
          <div class="cb-main"><div class="cb-line"><b>${esc(c.name)}</b><span class="num">${money(spent)} <span class="label">of ${money(c.budget)}</span></span></div>
          <div class="track"><i style="width:${Math.min(100, pct)}%"></i></div></div>
        </div>`;
      }).join('')}</div>`;
    }

    let collect = '';
    const bals = balances(S.entries, S.payments);
    if (bals.size) {
      // net each person first, less what they've paid back in part, like the Balances sheet does
      const nets = new Map([...bals].map(([k, b]) => [k, b.net]));
      const get = r2([...nets.values()].filter((v) => v > 0).reduce((a, v) => a + v, 0));
      const owe = r2(-[...nets.values()].filter((v) => v < 0).reduce((a, v) => a + v, 0));
      const people = [...nets.values()].filter((v) => v !== 0).length || bals.size;
      collect = `<button class="card collect" data-act="collect">
        <span class="em">🤝</span>
        <span class="grow bal">
          ${get ? `<span><span class="label">To collect</span><span class="mid num" style="display:block;--len:${money(get).length}">${money(get)}</span></span>` : ''}
          ${!get && !owe ? '<span><span class="label">Balances</span><span class="mid" style="display:block">All even</span></span>' : ''}
          ${owe ? `<span><span class="label">You owe</span><span class="mid num neg" style="display:block;--len:${money(owe).length}">${money(owe)}</span></span>` : ''}
        </span>
        <span class="label">${people === 1 ? '1 person' : `${people} people`}</span>${ICON.chev}
      </button>`;
    }

    // Monday and Tuesday: how last week went
    let weekly = '';
    if (t.getDay() === 1 || t.getDay() === 2) {
      const lw = addDays(ws, -7), pw = addDays(ws, -14);
      const last = sumRange(ymd(lw), ymd(ws)), prev = sumRange(ymd(pw), ymd(lw));
      if (last > 0) {
        const byCat = new Map();
        inRange(ymd(lw), ymd(ws)).forEach((e) => byCat.set(e.catId, (byCat.get(e.catId) || 0) + e.share));
        const [topId, topV] = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
        const first = firstDay(), pct = prev && first <= ymd(pw) ? Math.round(((last - prev) / prev) * 100) : null;
        weekly = `<button class="card weekly" data-act="jump-lastweek">
          <span class="label">Last week</span>
          <span class="mid num" style="display:block">${moneyR(last)}</span>
          <span class="sub" style="display:block;margin:0">${pct === null ? (first > ymd(lw) ? 'Your first week' : first > ymd(pw) ? 'Your first full week' : 'Nothing the week before') : pct === 0 ? 'Same as the week before' : `<span class="${pct > 0 ? 'neg' : 'pos'}">${pct > 0 ? '↑' : '↓'} ${Math.abs(pct)}%</span> vs the week before`} · top ${esc(catOf(topId).emoji)} ${esc(catOf(topId).name)} ${moneyR(topV)}</span>
        </button>`;
      }
    }
    const rep = repeats();
    const quick = rep.length ? `<h3>Add again · one tap</h3><div class="chips quick">${rep.map((e) => {
      const c = catOf(e.catId);
      const amt = `${money(e.total)}${e.custom ? ` · ${money(e.share)}` : e.split > 1 ? ` ÷ ${e.split}` : ''}`;
      return `<button class="chip" data-act="repeat" data-id="${e.id}" aria-label="Add ${esc(c.name)} ${amt} again">${esc(c.emoji)} <span class="num">${amt}</span></button>`;
    }).join('')}</div>` : '';

    // last 14 days, grouped by day
    const from = ymd(addDays(t, -13));
    const recent = sorted(S.entries.filter((e) => e.date >= from));
    let list = '';
    if (!S.entries.length) {
      list = `<div class="empty"><div class="e e-mark">${MARK}</div><b>No kharcha yet</b>Tap the + below to add your first expense.</div>`;
    } else if (!recent.length) {
      list = `<div class="empty"><b>Quiet two weeks</b>Older entries are in Stats.</div>`;
    } else {
      const groups = new Map();
      recent.forEach((e) => { if (!groups.has(e.date)) groups.set(e.date, []); groups.get(e.date).push(e); });
      for (const [date, es] of groups) {
        const tot = r2(es.reduce((a, e) => a + e.share, 0));
        list += `<div class="day-head"><h2>${dayLabel(date)}</h2><span class="num">${money(tot)}</span></div>
          <div class="list">${es.map(itemRow).join('')}</div>`;
      }
    }

    return `
      <div class="top">
        <h1><span class="brand-row">${MARK}Kharcha</span><button class="h1-date" data-act="home-date">${DOW[t.getDay()]}, ${shortDate(t)} <span>· add for a past day</span></button><input type="date" id="kh-home-date" class="vh" max="${td}" tabindex="-1" aria-hidden="true"></h1>
        <span class="top-btns"><button class="icon-btn" data-act="search" aria-label="Search">${ICON.search}</button><button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></span>
      </div>
      <div class="stack">
        <div class="card hero">
          <div class="hero-top"><div style="min-width:0">
          <div class="label">Spent today</div>
          <div class="big num" style="--len:${money(todayTot).length}" data-count="today" data-v="${todayTot}">${money(todayTot)}</div>
          <div class="sub">${todayCount ? `${todayCount} ${todayCount === 1 ? 'entry' : 'entries'}` : 'Nothing yet today'}${(() => { const s = logStreak(); return s >= 2 ? ` <span class="streak">🔥 ${s}-day streak</span>` : ''; })()}</div>
          </div>${S.entries.length ? spark7() : ''}</div>
          <div class="row2">
            <button class="card" data-act="jump" data-mode="week" style="text-align:left;background:var(--bg)"><div class="label">This week</div><div class="mid num" style="--len:${money(tile(week)).length}" data-count="week" data-v="${tile(week)}">${money(tile(week))}</div></button>
            <button class="card" data-act="jump" data-mode="month" style="text-align:left;background:var(--bg)"><div class="label">${MONTH[t.getMonth()]}</div><div class="mid num" style="--len:${money(tile(month)).length}" data-count="month" data-v="${tile(month)}">${money(tile(month))}</div></button>
          </div>
        </div>
        ${budget}
        ${collect}
      </div>
      ${new Date().getHours() >= 20 && !todayCount && S.entries.length ? `<button class="card nudge" data-act="add"><span class="em">🌙</span><span class="grow"><b>Nothing logged today</b><span class="sub" style="display:block;margin:0">Any auto, chai or food to add before bed?</span></span><span class="nudge-plus">+</span></button>` : ''}
      ${weekly}
      ${(() => {
        // late December to mid January: your year in review
        const m = t.getMonth(), dd = t.getDate();
        if (!((m === 11 && dd >= 15) || (m === 0 && dd <= 15))) return '';
        const yr = m === 11 ? t.getFullYear() : t.getFullYear() - 1;
        if (!S.entries.some((e) => e.date.startsWith(`${yr}-`))) return '';
        return `<button class="card rev-card" data-act="review-open" data-y="${yr}"><span class="rev-e">🎉</span><span class="grow"><b>Your ${yr} in review</b><span class="sub" style="display:block;margin:0">Total, top categories, longest streak, top split buddy…</span></span>${ICON.chev}</button>`;
      })()}
      ${repeatPromptCard()}
      ${(() => { const f = favList(); return f.length ? `<h3>Favourites · one tap adds</h3><div class="chips quick">${f.map(favChip).join('')}</div>` : ''; })()}
      ${goalsHome()}
      ${quick}
      ${list}`;
  }

  /* ================= stats ================= */
  function period(mode, offset) {
    const t = today0();
    let start, end, label;
    if (mode === 'day') {
      start = addDays(t, offset); end = addDays(start, 1);
      label = offset === 0 ? 'Today' : offset === -1 ? 'Yesterday' : dayLabel(ymd(start));
    } else if (mode === 'week') {
      start = addDays(weekStart(t), offset * 7); end = addDays(start, 7);
      const last = addDays(end, -1);
      label = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : start.getFullYear() !== last.getFullYear() ? `${shortDate(start)} ${start.getFullYear()} – ${shortDate(last)} ${last.getFullYear()}` : `${shortDate(start)} – ${shortDate(last)}${last.getFullYear() !== t.getFullYear() ? ` ${last.getFullYear()}` : ''}`;
    } else if (mode === 'range') {
      // your own dates, like 26 to 30 Dec; an offset steps back by the same number of days
      const r = ui.range || { from: ymd(addDays(t, -6)), to: ymd(t) };
      const s0 = parseYmd(r.from), e0 = addDays(parseYmd(r.to), 1), len = dayDiff(e0, s0);
      start = addDays(s0, offset * len); end = addDays(e0, offset * len);
      const e1 = parseYmd(r.to), y0 = s0.getFullYear(), y1 = e1.getFullYear();
      label = r.from === r.to ? dayLabel(r.from) : y0 !== y1 ? `${shortDate(s0)} ${y0} – ${shortDate(e1)} ${y1}` : `${shortDate(s0)} – ${shortDate(e1)}${y0 !== t.getFullYear() ? ` ${y0}` : ''}`;
    } else {
      start = new Date(t.getFullYear(), t.getMonth() + offset, 1); end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      label = `${MONTH[start.getMonth()]} ${start.getFullYear()}`;
    }
    const days = dayDiff(end, start);
    const current = t >= start && t < end;
    const elapsed = current ? dayDiff(t, start) + 1 : days;
    return { start, end, from: ymd(start), to: ymd(end), label, days, current, elapsed };
  }

  function tripsView() {
    const tabs = `<div class="top"><h1>Stats</h1><button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></div>
      <div class="seg stats-seg" role="tablist">${STATS_TABS.map(([m, l]) => `<button class="${m === 'trips' ? 'on' : ''}" role="tab" aria-selected="${m === 'trips'}" data-act="smode" data-mode="${m}">${l}</button>`).join('')}</div>`;
    const trips = (S.trips || []).slice().sort((a, b) => b.ts - a.ts);
    const t = ui.tripId && tripOf(ui.tripId);
    if (!t) {
      if (!trips.length) return tabs + `<div class="empty"><div class="e">🧳</div><b>No trips yet</b>When adding an expense, tap "+ New" under Trip or event to start one, like "Goa trip".</div>`;
      return tabs + `<h3>Your trips and events</h3><div class="list">${trips.map((x) => {
        const es = S.entries.filter((e) => e.tripId === x.id);
        const mine = r2(es.reduce((a, e) => a + e.share, 0)), bills = r2(es.reduce((a, e) => a + e.total, 0));
        const dates = es.map((e) => e.date).sort();
        const d0 = parseYmd(dates[0] || ymd(today0())), d1 = parseYmd(dates[dates.length - 1] || ymd(today0())), y0 = d0.getFullYear(), y1 = d1.getFullYear();
        const range = dates.length ? (dates[0] === dates[dates.length - 1] ? dayLabel(dates[0]) : y0 !== y1 ? `${shortDate(d0)} ${y0} – ${shortDate(d1)} ${y1}` : `${shortDate(d0)} – ${shortDate(d1)}${y1 !== today0().getFullYear() ? ` ${y1}` : ''}`) : 'No entries yet';
        return `<button class="item" data-act="trip-open" data-id="${x.id}"><span class="em">🧳</span><span class="grow"><span class="t">${esc(x.name)}${x.closed ? ' · closed' : ''}</span><span class="m">${es.length ? `${range} · ${es.length} ${es.length === 1 ? 'entry' : 'entries'} · bills ${money(bills)}` : range}</span></span><span class="amt num">${money(mine)}</span></button>`;
      }).join('')}</div>`;
    }
    const es = sorted(S.entries.filter((e) => e.tripId === t.id));
    const mine = r2(es.reduce((a, e) => a + e.share, 0)), bills = r2(es.reduce((a, e) => a + e.total, 0));
    // this trip's open entries with each person, less the part payments made toward this trip
    const bal = [...tripBalances(S.entries, S.payments, t.id).values()].filter((g) => g.owed)
      .map((g) => ({ ...g, name: displayName(g.k, 'Someone'), room: tripRoom(S, t.id, g.k) }));
    // part payments from Balances belong to the person, not a trip: say so rather than pass trip totals off as what's left
    const all = bal.length ? balances(S.entries, S.payments) : null;
    const partly = bal.filter((g) => all.get(g.k) && all.get(g.k).pays.some((p) => !p.trip)).map((g) => esc(g.name));
    const oweRow = (g) => {
      const who = g.k.startsWith('?') ? '' : esc(g.name);
      return `<div class="ins"><span class="ins-i" aria-hidden="true">${g.owed > 0 ? '🤝' : '💸'}</span><span class="grow">
        <span>${esc(g.name)} ${g.owed > 0 ? `owes you <b class="num">${money(g.owed)}</b>` : `<span class="neg">you owe <b class="num">${money(-g.owed)}</b></span>`}</span>
        ${g.paid ? `<span class="trip-paid num">${money(Math.abs(g.paid))} paid · <b>${money(Math.abs(g.net))} left</b></span>` : ''}
        ${g.room.max ? `<button class="paste-btn" data-act="pay" data-k="${esc(g.k)}" data-trip="${t.id}">+ ${g.net > 0 ? `${who || 'They'} paid part of it` : `I paid ${who || 'them'} part of it`}</button>` : ''}
      </span></div>`;
    };
    const byCat = new Map();
    es.forEach((e) => byCat.set(e.catId, (byCat.get(e.catId) || 0) + e.share));
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    return tabs + `
      <div class="pnav"><button class="icon-btn" data-act="trip-back" aria-label="All trips">${ICON.left}</button><b>🧳 ${esc(t.name)}</b><span style="width:44px"></span></div>
      <div class="card hero">
        <div class="label">You spent</div>
        <div class="big num fit" style="--len:${money(mine).length}">${money(mine)}</div>
        <div class="sub">${es.length} ${es.length === 1 ? 'entry' : 'entries'} · full bills ${money(bills)}</div>
      </div>
      ${bal.length ? `<h3>Who owes what</h3><div class="card" style="padding:6px 16px">${bal.map(oweRow).join('')}</div>${partly.length ? `<p class="hint">Part payments with ${partly.join(', ')} made from Balances aren't tied to a trip, so they aren't taken off here.</p>` : ''}` : ''}
      ${cats.length ? `<h3>By category</h3><div class="card" style="padding:8px 16px">${cats.map(([id, v]) => { const c = catOf(id); return `<div class="cat-row"><span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span><div><div class="nm">${esc(c.name)} <span>${mine ? Math.round((v / mine) * 100) : 0}%</span></div><div class="track"><i style="width:${cats[0][1] ? (v / cats[0][1]) * 100 : 0}%"></i></div></div><span class="v num">${money(v)}</span></div>`; }).join('')}</div>` : ''}
      ${es.length ? `<h3>Entries</h3><div class="list">${es.map((e) => itemRow(e, t.id)).join('')}</div>` : ''}
      <div class="btn-grid" style="margin-top:16px">
        <button class="btn" data-act="trip-close" data-id="${t.id}">${t.closed ? 'Reopen trip' : 'Close trip'}</button>
        <button class="btn danger" data-act="trip-del" data-id="${t.id}">Delete trip</button>
      </div>
      <p class="hint">Closed trips stop showing when you add expenses. Deleting a trip keeps its expenses and part payments, just without the tag.</p>`;
  }

  // the 12 months ending at the viewed month, tap one to open it
  function yearTrend(off) {
    const t = today0(), months = [];
    // each month's total from one pass over the entries
    const from = ymd(new Date(t.getFullYear(), t.getMonth() + off - 11, 1)), to = ymd(new Date(t.getFullYear(), t.getMonth() + off + 1, 1));
    const perMonth = new Map();
    S.entries.forEach((e) => { if (e.date >= from && e.date < to) { const k = e.date.slice(0, 7); perMonth.set(k, (perMonth.get(k) || 0) + e.share); } });
    for (let i = 11; i >= 0; i--) {
      const s = new Date(t.getFullYear(), t.getMonth() + off - i, 1);
      months.push({ o: off - i, label: MON[s.getMonth()][0], full: `${MONTH[s.getMonth()]} ${s.getFullYear()}`, v: r2(perMonth.get(ymd(s).slice(0, 7)) || 0) });
    }
    const max = Math.max(...months.map((m) => m.v), 0);
    if (!max) return '';
    const avg = months.filter((m) => m.v).reduce((a, m) => a + m.v, 0) / months.filter((m) => m.v).length;
    return `<h3>Last 12 months</h3><div class="card">
      <div class="chart-top"><span>Average ${moneyR(avg)} a month</span><span class="num">Peak ${moneyR(max)}</span></div>
      <div class="chart year">${months.map((m, i) => `<button class="b ${m.v ? '' : 'zero'} ${m.o === off ? 'today' : ''}" data-act="goto-month" data-o="${m.o}" aria-label="${m.full}: ${money(m.v)}"><span style="height:${Math.max(2, (m.v / max) * 100)}%;--i:${i}"></span><i>${m.label}</i></button>`).join('')}</div>
    </div>`;
  }

  function rangeQuick(k) {
    const t = today0(), td = ymd(t);
    if (k === '7') return { from: ymd(addDays(t, -6)), to: td };
    if (k === '30') return { from: ymd(addDays(t, -29)), to: td };
    if (k === 'year') return { from: `${t.getFullYear()}-01-01`, to: td };
    const first = S.entries.reduce((m, e) => (e.date < m ? e.date : m), td);
    return { from: first, to: td };
  }
  function rangePicker() {
    const r = ui.range, td = ymd(today0());
    const n = dayDiff(addDays(parseYmd(r.to), 1), parseYmd(r.from));
    return `<div class="card range-pick">
        <label class="rp"><span class="label">From</span><input type="date" data-range="from" value="${r.from}" max="${td}" aria-label="From date"></label>
        <span class="rp-arrow" aria-hidden="true">→</span>
        <label class="rp"><span class="label">To</span><input type="date" data-range="to" value="${r.to}" max="${td}" aria-label="To date"></label>
      </div>
      <div class="chips rp-quick">${(() => { let lit = false; return [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['year', 'This year'], ['all', 'All time']].map(([k, l]) => {
        const q = rangeQuick(k), on = !lit && q.from === r.from && q.to === r.to;
        if (on) lit = true;
        return `<button class="chip ${on ? 'on' : ''}" data-act="range-quick" data-k="${k}">${l}</button>`;
      }).join(''); })()}</div>
      <p class="rp-days">${n === 1 ? '1 day' : `${n} days`} · tap a date to change it</p>`;
  }

  function statsView() {
    if (ui.statsMode === 'trips') return tripsView();
    if (ui.statsMode === 'range' && !ui.range) ui.range = { from: ymd(addDays(today0(), -6)), to: ymd(today0()) };
    const mode = ui.statsMode, off = ui.statsOffset;
    const p = period(mode, off);
    const entries = inRange(p.from, p.to);
    const total = r2(entries.reduce((a, e) => a + e.share, 0));

    // comparison
    const prev = period(mode, off - 1);
    let prevTo = prev.to;
    const unit = mode === 'day' ? 'day' : mode === 'week' ? 'week' : 'month';
    let cmpText = mode === 'day' ? (off === 0 ? 'yesterday' : 'the day before') : mode === 'range' ? `the ${p.days === 1 ? 'day' : `${p.days} days`} before` : `the ${unit} before`;
    if (p.current && mode !== 'day' && mode !== 'range') {
      prevTo = ymd(addDays(prev.start, Math.min(p.elapsed, prev.days)));
      cmpText = `by this point last ${unit}`;
    }
    const prevTot = sumRange(prev.from, prevTo);
    let cmp = '';
    // started logging partway through the period before: it isn't a fair comparison, so none is shown
    if ((total || prevTot) && firstDay() <= prev.from) {
      if (!prevTot) cmp = S.entries.some((e) => e.date < p.from) ? `<div class="cmp flat">Nothing spent ${cmpText}</div>` : ''; // nothing logged before this at all (like All time): no comparison
      else {
        const pct = Math.round(((total - prevTot) / prevTot) * 100);
        const cls = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
        const arrow = pct > 0 ? '↑' : pct < 0 ? '↓' : '=';
        cmp = `<div class="cmp ${cls}">${arrow} ${Math.abs(pct)}% vs ${money(prevTot)} ${cmpText}</div>`;
      }
    }

    const n = entries.length;
    let sub = mode === 'day'
      ? `${n} ${n === 1 ? 'entry' : 'entries'}`
      : `${money(total / daysLogged(S.entries, p.start, p.elapsed))} a day on average · ${n} ${n === 1 ? 'entry' : 'entries'}`;
    // month-end projection from the pace so far
    if (mode === 'month' && p.current && daysLogged(S.entries, p.start, p.elapsed) >= 3 && p.elapsed < p.days && total > 0) sub += `<br>On pace for <b class="num">${moneyR(monthPace(p.start, p.end, p.elapsed, p.days))}</b> by ${shortDate(addDays(p.end, -1))}`;

    // daily bars
    let chart = '';
    if (mode !== 'day' && (mode !== 'range' || (p.days > 1 && p.days <= 62))) {
      const td = ymd(today0());
      const vals = [];
      const perDay = new Map(); // one pass over this period's entries, not one pass over all of them per day
      entries.forEach((e) => perDay.set(e.date, (perDay.get(e.date) || 0) + e.share));
      for (let i = 0; i < p.days; i++) {
        const d = addDays(p.start, i), k = ymd(d);
        vals.push({ k, d, v: r2(perDay.get(k) || 0) });
      }
      const max = Math.max(...vals.map((x) => x.v), 0);
      const bars = vals.map((x, i) => {
        const h = max ? Math.max(2, (x.v / max) * 100) : 2;
        const lab = mode === 'week' ? 'MTWTFSS'[i] : mode === 'range' && p.days <= 14 ? x.d.getDate() : (i === 0 || (i + 1) % 5 === 0 ? x.d.getDate() : '');
        const future = x.k > td;
        return `<button class="b ${x.v ? '' : 'zero'} ${x.k === td ? 'today' : ''}" data-act="drill" data-date="${x.k}" ${future ? 'disabled' : ''} aria-label="${dayLabel(x.k)}: ${money(x.v)}"><span style="height:${h}%;--i:${i}"></span><i>${lab}</i></button>`;
      }).join('');
      chart = `<div class="card">
        <div class="chart-top"><span>Each day · tap a bar</span><span class="num">${max ? `Peak ${money(max)}` : ''}</span></div>
        <div class="chart ${mode}">${bars}</div>
      </div>`;
    }
    // Month: calendar heatmap instead of 31 thin bars
    if (mode === 'month' && window.KharchaHeatmap) {
      try {
        const values = {};
        entries.forEach((e) => { values[e.date] = (values[e.date] || 0) + e.share; });
        const yr = p.start.getFullYear();
        const zoom = `<div class="seg heat-seg">${[['m', 'Month'], ['y', 'Year']].map(([k, l]) => `<button class="${(ui.heatYear ? 'y' : 'm') === k ? 'on' : ''}" data-act="heat-view" data-v="${k}">${l}</button>`).join('')}</div>`;
        if (ui.heatYear && window.KharchaHeatmap.yearHtml) {
          const yv = {};
          inRange(`${yr}-01-01`, `${yr + 1}-01-01`).forEach((e) => { yv[e.date] = (yv[e.date] || 0) + e.share; });
          chart = `<div class="card heat-zoom"><div class="chart-top" style="margin-bottom:10px;align-items:center"><span>${yr} · tap a month · pinch out to zoom in</span>${zoom}</div>${window.KharchaHeatmap.yearHtml({ year: yr, values: yv, today: ymd(today0()), money, current: p.start.getMonth() })}</div>`;
        } else {
          chart = `<div class="card heat-zoom"><div class="chart-top" style="margin-bottom:10px;align-items:center"><span>Each day · pinch for the year</span>${zoom}</div><div class="hm-anim">${window.KharchaHeatmap.html({ year: yr, month: p.start.getMonth(), values, today: ymd(today0()), money })}</div></div>`;
        }
      } catch (e) { /* keep the bars */ }
    }
    let insights = '';
    if (mode !== 'day' && mode !== 'range' && window.KharchaInsights) {
      try {
        const list = window.KharchaInsights.compute({ entries: S.entries, categories: S.categories, today: ymd(today0()), from: p.from, to: p.to, mode });
        if (list.length) insights = `<h3>Insights</h3><div class="card insights">${list.map((i) => `<div class="ins"><span class="ins-i" aria-hidden="true">${esc(i.icon)}</span><span>${esc(i.text)}</span></div>`).join('')}</div>`;
      } catch (e) { /* no insights */ }
    }

    // categories
    const byCat = new Map();
    entries.forEach((e) => byCat.set(e.catId, (byCat.get(e.catId) || 0) + e.share));
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    const catMax = cats.length ? cats[0][1] : 0;
    const catHtml = cats.length
      ? `<h3>By category</h3><div class="card" style="padding:8px 16px">${cats.length > 1 && mode !== 'day' ? donut(cats, total) : ''}${cats.map(([id, v]) => {
        const c = catOf(id);
        return `<button class="cat-row" data-act="cat-open" data-id="${id}" aria-label="${esc(c.name)}: ${money(v)}, open its trend">
          <span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span>
          <div><div class="nm">${esc(c.name)} <span>${Math.round((v / total) * 100)}%${mode === 'month' && c.budget ? ` · budget ${money(c.budget)}` : ''}</span></div><div class="track"><i style="width:${(v / catMax) * 100}%"></i></div></div>
          <span class="v num">${money(v)}</span>
        </button>`;
      }).join('')}</div>`
      : `<div class="empty"><div class="e">🌿</div><b>Nothing spent</b>${p.current ? 'Nothing logged yet in this period.' : 'No entries in this period.'}</div>`;

    let listHtml = '';
    if (mode === 'range' && n) {
      // every entry in the range, grouped by day with each day's total
      const groups = new Map();
      sorted(entries).forEach((e) => { if (!groups.has(e.date)) groups.set(e.date, []); groups.get(e.date).push(e); });
      let shown = 0;
      listHtml = `<div class="h3-row"><h3>All ${n} ${n === 1 ? 'entry' : 'entries'}</h3><button class="link" data-act="range-csv">Export CSV</button></div>`;
      for (const [date, es] of groups) {
        if (shown >= 300) break;
        shown += es.length;
        listHtml += `<div class="day-head"><h2>${dayLabel(date)}</h2><span class="num">${money(r2(es.reduce((a, e) => a + e.share, 0)))}</span></div><div class="list">${es.map(itemRow).join('')}</div>`;
      }
      if (shown < n) listHtml += `<p class="hint" style="text-align:center">Showing the latest ${shown}. Pick fewer days to see the rest.</p>`;
    } else if (mode === 'range' && paysIn(p.from, p.to).length) {
      const np = paysIn(p.from, p.to).length; // no entries, but part payments with friends still export
      listHtml = `<div class="h3-row"><h3>${np === 1 ? '1 part payment' : `${np} part payments`}</h3><button class="link" data-act="range-csv">Export CSV</button></div>`;
    } else if (mode === 'day') listHtml = `<button class="btn full small" data-act="add" data-date="${p.from}" style="margin-top:12px">+ Add for ${p.label === 'Today' ? 'today' : p.label === 'Yesterday' ? 'yesterday' : p.label}</button>`;
    if (mode === 'day' && n) listHtml += `<h3>Entries</h3><div class="list">${sorted(entries).map(itemRow).join('')}</div>`;
    else if (n > 1 && mode !== 'range') listHtml = `<h3>Biggest spends</h3><div class="list">${entries.slice().sort((a, b) => b.share - a.share).slice(0, 5).map(itemRow).join('')}</div>`;

    return `
      <div class="top">
        <h1>Stats</h1>
        <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
      </div>
      <div class="seg stats-seg" role="tablist">
        ${STATS_TABS.map(([m, l]) => `<button class="${m === mode ? 'on' : ''}" role="tab" aria-selected="${m === mode}" data-act="smode" data-mode="${m}">${l}</button>`).join('')}
      </div>
      ${mode === 'day' && ui.drillFrom ? `<button class="chip back-chip" data-act="undrill">← Back to ${period(ui.drillFrom.mode, ui.drillFrom.offset).label.replace(/^(This|Last) /, (w) => w.toLowerCase())}</button>` : ''}
      ${mode === 'range' ? rangePicker() : `<div class="pnav">
        <button class="icon-btn" data-act="sprev" aria-label="Previous ${unit}">${ICON.left}</button>
        <b>${p.label}</b>
        <button class="icon-btn" data-act="snext" aria-label="Next ${unit}" ${off >= 0 ? 'disabled' : ''}>${ICON.right}</button>
      </div>`}
      <div class="stack">
        <div class="card hero">
          <div class="label">Spent</div>
          <div class="big num fit" style="--len:${money(total).length}" data-count="stats-${mode}-${off}" data-v="${total}">${money(total)}</div>
          <div class="sub">${sub}</div>
          ${cmp}
        </div>
        ${chart}
        ${mode === 'month' && n && window.KharchaRecap ? `<button class="btn full small" data-act="recap"><span aria-hidden="true">📤</span>Share ${MONTH[p.start.getMonth()]} recap</button>` : ''}
        ${mode === 'month' && window.KharchaReview && S.entries.some((e) => e.date.startsWith(`${p.start.getFullYear()}-`)) ? `<button class="btn full small" data-act="review-open" data-y="${p.start.getFullYear()}"><span aria-hidden="true">🎉</span>${p.start.getFullYear()} in review</button>` : ''}
      </div>
      ${mode === 'month' ? yearTrend(off) : ''}
      ${insights}
      ${catHtml}
      ${listHtml}`;
  }

  /* ================= settings ================= */
  function settingsView() {
    const cats = S.categories.filter((c) => !c.archived);
    return `
      <div class="top">
        <button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button>
        <h1 style="flex:1;margin-left:4px">Settings</h1>
      </div>

      <h3>Monthly budget</h3>
      <div class="card">
        <label class="field"><span class="prefix">${CUR.sym.trim()}</span>
          <input type="number" inputmode="numeric" min="0" step="1" placeholder="No budget" aria-label="Monthly budget" data-set="budget" value="${S.settings.budget || ''}">
        </label>
        <p class="hint">Shows how much is left this month on Home. Leave empty for no budget.</p>
      </div>

      <h3>Category budgets</h3>
      <div class="card" style="padding:10px 12px">
        ${cats.map((c) => `<label class="cat-edit"><span class="em" style="width:40px;height:40px" data-cat-em="${c.id}">${esc(c.emoji)}</span><span style="flex:1;font-weight:600" data-cat-label="${c.id}">${esc(c.name)}</span><span class="field" style="width:130px;flex:none"><span class="prefix">${CUR.sym.trim()}</span><input type="number" inputmode="numeric" min="0" step="1" placeholder="None" data-cat-budget="${c.id}" value="${c.budget || ''}" aria-label="Monthly budget for ${esc(c.name)}"></span></label>`).join('')}
        <p class="hint">Optional monthly limit per category. Home shows a bar for each, and you get a heads-up at 80%.</p>
      </div>

      <h3>Categories</h3>
      <div class="card" style="padding:10px 12px">
        ${cats.map((c) => `<div class="cat-edit">
          <input class="txt emo" value="${esc(c.emoji)}" data-cat-emoji="${c.id}" aria-label="Emoji for ${esc(c.name)}">
          <input class="txt" value="${esc(c.name)}" data-cat-name="${c.id}" maxlength="24" aria-label="Category name">
          <button class="x" data-act="cat-del" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">×</button>
        </div>`).join('')}
        <button class="btn full small" data-act="cat-add" style="margin-top:8px">+ Add category</button>
        <p class="hint">Tap an emoji to change it. Removing a category keeps your past entries.</p>
        ${S.categories.some((c) => c.archived) ? `<p class="hint" style="margin-bottom:6px">Removed, with their entries kept. Tap one to bring it back:</p><div class="chips">${S.categories.filter((c) => c.archived).map((c) => `<button class="chip" data-act="cat-restore" data-id="${c.id}" aria-label="Bring back ${esc(c.name)}" style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">↩ ${esc(c.emoji)} ${esc(c.name)}</button>`).join('')}</div>` : ''}
      </div>

      ${(S.recurring || []).length ? `<h3>Repeats</h3><div class="card" style="padding:4px 14px">${S.recurring.map((r) => {
        const c = catOf(r.catId);
        return `<div class="rec-row"><button class="rec-open" data-act="rec-edit" data-id="${r.id}" aria-label="Change ${esc(r.note || c.name)}"><span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span><span class="grow"><b>${esc(r.note || c.name)} · <span class="num">${money(r.share)}</span></b><small>${r.freq === 'weekly' ? `Every week on ${DAY_NAMES[Number.isInteger(r.wday) ? r.wday : parseYmd(r.next).getDay()]}` : `Every month on the ${monthDay(r.day)}`} · next ${dayLabel(r.next)}</small></span></button><button class="x" data-act="rec-del" data-id="${r.id}" aria-label="Stop repeating ${esc(r.note || c.name)}">×</button></div>`;
      }).join('')}<p class="hint">Tap one to change its amount or day. Changing or stopping a repeat keeps the entries it already added.</p></div>` : ''}

      <h3>Saving goals</h3>
      <div class="card">
        <button class="btn full" data-act="goal-new">🎯 New saving goal</button>
        <p class="hint">${(S.goals || []).length ? `${S.goals.length} goal${S.goals.length > 1 ? 's' : ''} on Home. Tap one there to add money or edit it.` : 'Save up for a trip, a phone or a rainy day, and watch the ring fill up on Home.'}</p>
      </div>

      ${(S.favs || []).length ? `<h3>Favourites</h3><div class="card" style="padding:4px 14px">${S.favs.map((f) => `<div class="rec-row"><span class="em" style="--c:${catColor(catOf(f.catId))}">${esc(catOf(f.catId).emoji)}</span><span class="grow"><b>${esc(f.name)}</b><small class="num">${money(f.total)}${f.split > 1 ? ` ÷ ${f.split}` : ''}${f.share < f.total ? ` · your share ${money(f.share)}` : ''}</small></span><button class="x" data-act="fav-del" data-id="${f.id}" aria-label="Remove ${esc(f.name)}">×</button></div>`).join('')}<p class="hint">Star an entry while adding it to save it here.</p></div>` : ''}

      <h3>Daily reminder</h3>
      <div class="card">
        <label class="field"><span style="flex:1;font-weight:600">Remind me at</span><input type="time" data-set="remindAt" value="${S.settings.remindAt || '22:00'}" style="flex:none;width:150px"></label>
        <button class="btn full dark" data-act="reminder" style="margin-top:10px"><span aria-hidden="true">⏰</span>Add to my calendar</button>
        <p class="hint">Adds a repeating alarm "Log today's kharcha" to your phone's calendar that opens Kharcha. Remove it from your calendar any time.</p>
      </div>

      <h3>Your UPI ID</h3>
      <div class="card">
        <label class="field"><input type="text" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. yourname@okaxis" aria-label="Your UPI ID" data-set="upi" maxlength="60" value="${esc(S.settings.upi || '')}"></label>
        <p class="hint">Optional. Added to WhatsApp reminders from To collect, so friends know where to pay.</p>
      </div>

      <h3>Look</h3>
      <div class="seg">
        ${['auto', 'light', 'dark'].map((t) => `<button class="${S.settings.theme === t ? 'on' : ''}" data-act="theme" data-theme="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div>

      <h3>Currency</h3>
      <div class="card">
        <label class="field"><select data-set="currency" aria-label="Currency" class="cur-select">${Object.entries(CURRENCIES).map(([k, c]) => `<option value="${k}" ${(S.settings.currency || 'INR') === k ? 'selected' : ''}>${esc(c.sym.trim())} · ${esc(c.name)}</option>`).join('')}</select></label>
        <p class="hint">Changes the symbol and number format only. Amounts you've logged stay as they are.</p>
      </div>

      <h3>Accent colour</h3>
      <div class="swatches">${Object.entries(ACCENTS).map(([k, c]) => `<button class="swatch ${(S.settings.accent || 'orange') === k ? 'on' : ''}" style="--sw:${c}" data-act="accent" data-accent="${k}" aria-label="${k[0].toUpperCase() + k.slice(1)}"></button>`).join('')}</div>

      <h3>Your data</h3>
      <div class="card stack">
        <div class="btn-grid">
          <button class="btn" data-act="csv">Export CSV</button>
          <button class="btn" data-act="backup">Backup file</button>
        </div>
        ${setAside().map((k) => { const d = new Date(Number(k.slice(KEY.length + 12)) || 0); return `<button class="btn full" data-act="rescue-old" data-k="${esc(k)}">Save older data kept from ${esc(shortDateY(d))}</button>`; }).join('')}
        <label class="btn full">Restore from backup<input type="file" accept="application/json,.json" data-act-file="restore" hidden></label>
        <button class="btn full danger ${eraseArmed ? 'armed' : ''}" data-act="erase">${eraseArmed ? 'Tap again to erase everything' : 'Erase all data'}</button>
        <p class="hint">${S.entries.length} ${S.entries.length === 1 ? 'entry' : 'entries'} saved on this phone. ${S.settings.lastBackup ? `Last backup ${(() => { const d = backupDays(); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; })()}.` : '<b>No backup yet.</b>'} Everything stays on this device, with no account and no server. Backup file opens your share sheet, so you can save it to Google Drive, Files or WhatsApp.</p>
      </div>

      ${installed() ? '' : `<h3>Install on your phone</h3>
      <div class="card">
        <p class="sub" style="margin:0">iPhone (Safari): tap <b>Share</b> → <b>Add to Home Screen</b>.<br>Android (Chrome): tap <b>⋮</b> → <b>Add to Home screen</b>.<br>It then opens full screen and works offline.</p>
      </div>`}`;
  }

  // opened from the Home Screen icon: no need to explain how to install it
  const installed = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);

  // totals roll up to their new value instead of jumping
  const lastCounts = {};
  function runCounts() {
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('[data-count]').forEach((el) => {
      const k = el.dataset.count, to = Number(el.dataset.v) || 0;
      const from = k in lastCounts ? lastCounts[k] : 0;
      lastCounts[k] = to;
      if (still || from === to) return;
      const t0 = performance.now(), dur = 600;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = p < 1 ? moneyR(from + (to - from) * e) : money(to);
        if (p < 1 && el.isConnected) requestAnimationFrame(step);
      };
      el.textContent = moneyR(from);
      requestAnimationFrame(step);
    });
  }

  // the first time entries show on Home, the top row slides over once to show it can be swiped
  function maybeSwipeHint() {
    if (S.settings.swipeHinted || ui.tab !== 'home' || sheet) return;
    const t = $('#toast');
    if (t && !t.hidden) return; // wait for a quiet moment, not right after a save
    const row = $('#view [data-swipe]');
    if (!row) return;
    S.settings.swipeHinted = true; save();
    setTimeout(() => {
      if (!row.isConnected) return;
      row.classList.add('swipe-hint');
      row.addEventListener('animationend', () => row.classList.remove('swipe-hint'), { once: true });
    }, 700);
  }

  // buttons that pick one option (theme, split, payer, date, Paid with…) tell screen readers which one is picked
  const PICKS = ['theme', 'accent', 'heat-view', 'range-quick', 'cmode', 'payer', 'repeat-freq', 'rec-freq', 'rec-wday', 'split', 'custom', 'set-date', 'mode', 'trip-pick', 'pick'];
  function markPicked(root) {
    root.querySelectorAll(PICKS.map((a) => `button[data-act="${a}"]`).join(',')).forEach((b) => { if (!b.closest('.stepper')) b.setAttribute('aria-pressed', b.classList.contains('on')); });
    root.querySelectorAll('button[data-act="repeat-toggle"], button[data-act="rec-follow"]').forEach((b) => b.setAttribute('aria-pressed', !!b.querySelector('.sw.on')));
  }
  function render() {
    document.body.classList.toggle('settings', ui.tab === 'settings');
    document.body.classList.toggle('empty-app', !S.entries.length);
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
    $('#view').innerHTML = ui.tab === 'home' ? homeView() : ui.tab === 'stats' ? statsView() : settingsView();
    markPicked($('#view'));
    runCounts();
    if (ui.tab === 'home') { maybeSwipeHint(); setTimeout(checkMilestones, 600); setTimeout(maybeBackupNudge, 1800); }
    if (ui.enter) { const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); ui.enter = false; }
  }

  /* ================= add / edit sheet ================= */
  // the split a category opens with: the most common in your last 5 entries in it, so one dinner ÷ 3 doesn't make the next solo lunch ÷ 3
  function usualSplit(catId) {
    const recent = sorted(S.entries.filter((e) => e.catId === catId && !e.custom && !e.tripId && !e.recurringId)).slice(0, 5);
    if (!recent.length) return catOf(catId).lastSplit || 1;
    const n = new Map();
    recent.forEach((e) => n.set(e.split, (n.get(e.split) || 0) + 1));
    return recent.reduce((best, e) => (n.get(e.split) > n.get(best) ? e.split : best), recent[0].split); // a tie goes to the newest
  }
  // a new entry's Paid with follows its category's usual way to pay, until you tap Paid with yourself
  function catMode(d) { if (!d.id && !d.recId && !d.modeTouched && d.catId) d.mode = usualMode(S.entries, d.catId, S.settings.lastMode); }
  function catOrder() {
    // most used in the last 60 days first, then your own order
    const from = ymd(addDays(today0(), -60));
    const uses = new Map();
    S.entries.forEach((e) => { if (e.date >= from) uses.set(e.catId, (uses.get(e.catId) || 0) + 1); });
    return S.categories
      .map((c, i) => ({ c, i, u: uses.get(c.id) || 0 }))
      .filter((x) => !x.c.archived)
      .sort((a, b) => b.u - a.u || a.i - b.i)
      .map((x) => x.c);
  }

  // the keypad string may be a sum like "120+77-10"
  const fmtTerm = (t) => { const [i, f] = t.split('.'); return (i === '' && f === undefined) ? '' : Number(i || 0).toLocaleString(CUR.loc) + (f !== undefined ? '.' + f : ''); };
  // example text that fits the category, so it's obvious what to write
  function notePlaceholder(name) {
    const n = name.toLowerCase();
    if (/food|eat|lunch|dinner|break|snack|swigg|zomato|restau|cafe/.test(n)) return 'e.g. Biryani at Paradise with college friends';
    if (/chai|tea|coffee/.test(n)) return 'e.g. Chai break with the team';
    if (/auto|cab|uber|ola|metro|bus|train|travel|fuel|petrol|rapido/.test(n)) return 'e.g. Office to home';
    if (/shop|cloth|amazon|flipkart/.test(n)) return 'e.g. Sneakers from the mall';
    if (/fun|movie|party|outing|trip/.test(n)) return "e.g. Movie night for Riya's birthday";
    if (/grocer|veg|milk|kirana|blinkit|zepto/.test(n)) return 'e.g. Weekly veggies and milk';
    if (/bill|rent|recharge|electric|wifi/.test(n)) return 'e.g. Phone recharge for the month';
    if (/health|med|doctor|gym/.test(n)) return 'e.g. Cough syrup from the chemist';
    return 'e.g. What it was, where, or the occasion';
  }
  // your last few different descriptions for this category, newest first
  function recentNotes(catId) {
    const out = [];
    for (const e of sorted(S.entries)) {
      const n = (e.note || '').trim();
      if (e.catId === catId && n && !out.includes(n)) out.push(n);
      if (out.length === 3) break;
    }
    return out;
  }
  function amountHtml(s) {
    if (!s) return `<div class="amount num ph"><span class="rs">${CUR.sym.trim()}</span>0</div>`;
    if (isExpr(s)) {
      const expr = s.split(/([+-])/).map((t) => (t === '+' ? ' + ' : t === '-' ? ' − ' : fmtTerm(t))).join('');
      const v = amountValue(s);
      const shown = money(Math.max(0, v)).slice(CUR.sym.length);
      return `<div class="expr num">${expr}</div><div class="amount num ${shown.length > 11 ? 'xlong' : shown.length > 8 ? 'long' : ''} ${v > 0 ? '' : 'ph'}"><span class="rs">=${CUR.sym.trim()}</span>${shown}</div>`;
    }
    const [i, f] = s.split('.');
    const shown = Number(i || 0).toLocaleString(CUR.loc) + (f !== undefined ? '.' + f : '');
    return `<div class="amount num ${shown.length > 11 ? 'xlong' : shown.length > 8 ? 'long' : ''}"><span class="rs">${CUR.sym.trim()}</span>${shown}</div>`;
  }

  // header date button + the one hidden date input it opens (showPicker where supported)
  function dateChip(d) {
    if (d.recId) return `<span class="date-chip">🔁 ${d.repFreq === 'weekly' ? 'Weekly' : 'Monthly'}</span>`; // a repeat has no one date
    return `<button class="date-chip" data-act="pick-date" aria-label="Date: ${dayLabel(d.date)}, tap to change">📅 ${dayLabel(d.date)}</button>
      <input type="date" id="kh-date" class="vh" data-field="date" value="${d.date}" max="${ymd(today0())}" tabindex="-1" aria-hidden="true">`;
  }
  function dateRow(d) {
    const t = today0();
    const opts = [0, 1, 2].map((n) => ymd(addDays(t, -n)));
    const custom = !opts.includes(d.date);
    const lab = (k, i) => (i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${DOW[parseYmd(k).getDay()]} ${parseYmd(k).getDate()}`);
    return `<div class="chips date-row">${opts.map((k, i) => `<button class="chip ${d.date === k ? 'on' : ''}" data-act="set-date" data-date="${k}">${lab(k, i)}</button>`).join('')}<button class="chip ${custom ? 'on' : ''}" data-act="pick-date">📅 ${custom ? dayLabel(d.date) : 'Other date'}</button></div>`;
  }
  // pull the amount (and shop name) out of a copied bank / UPI SMS
  async function pasteAmount() {
    let txt = '';
    try { txt = await navigator.clipboard.readText(); } catch (e) { toast('Copy the bank or UPI SMS first, then allow paste'); return; }
    const r = parseSms(txt);
    if (!r) { toast('No amount found in what you copied'); return; }
    if (r.credit) { toast(`That message is ${money(r.amount)} coming in, not a spend`); return; }
    if (!sheet || !sheet.d) return;
    sheet.d.amountStr = String(rm(r.amount));
    if (r.note && !sheet.d.note) sheet.d.note = r.note;
    if (!sheet.d.catId) { const g = guessCat(sheet.d.note); if (g) { sheet.d.catId = g; sheet.d.catGuess = true; catMode(sheet.d); } }
    renderSheet();
    toast(`Got ${money(r.amount)}${r.note ? ` · ${r.note}` : ''} from the message`);
  }
  function pickDate() {
    const i = $('#kh-date');
    if (!i) return;
    try { if (i.showPicker) { i.showPicker(); return; } } catch (e) { /* fall back below */ }
    i.focus(); i.click();
  }

  function sheetAdd() {
    const d = sheet.d;
    const title = d.recId ? 'Edit repeat' : d.id ? 'Edit kharcha' : 'New kharcha';
    if (d.step === 1) {
      const keys = ['1', '2', '3', 'del', '4', '5', '6', '+', '7', '8', '9', '-', 'C', '.', '0', '='];
      const keyLabel = { del: ICON.del, '-': '−', C: 'C' };
      const keyAria = { del: 'Delete', '+': 'Plus', '-': 'Minus', C: 'Clear', '=': 'Equals' };
      return `
        <div class="sh-top">
          <button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button>
          <h2>${title}</h2>
          ${dateChip(d)}
        </div>
        <div class="sh-body" style="display:flex;flex-direction:column">
          <div class="amount-wrap"><div id="amt">${amountHtml(d.amountStr)}</div><p class="sub">How much was the full bill?</p>${d.recId ? '' : `${dateRow(d)}<span class="amt-tools"><button class="paste-btn" data-act="paste">📋 Paste from SMS</button><button class="paste-btn" data-act="voice">🎤 Say it</button></span>`}${d.id || d.recId ? '' : (() => { const f = favList(); return f.length ? `<div class="chips fav-row">${f.map(favChip).join('')}</div>` : ''; })()}</div>
        </div>
        <div class="sh-foot">
          <div class="keypad">${keys.map((k) => keyBtn(k, keyLabel[k], keyAria[k])).join('')}</div>
          <button class="btn full dark" id="next" data-act="next" style="margin-top:10px" ${amountValue(d.amountStr) > 0 ? '' : 'disabled'}>Next</button>
        </div>`;
    }
    if (d.step === 2) {
      return `
        <div class="sh-top">
          <span class="sh-lead"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button><button class="icon-btn" data-act="step" data-step="1" aria-label="Back">${ICON.back}</button></span>
          <h2>${title}</h2>
          ${dateChip(d)}
        </div>
        <div class="sh-body">
          <div class="ask"><div class="num">${money(amountValue(d.amountStr))}</div><p>${d.catGuess && d.catId ? `Looks like ${esc(catOf(d.catId).emoji)} ${esc(catOf(d.catId).name)}. Tap it, or pick another` : 'What was it for?'}</p></div>
          <div class="cat-grid">${catOrder().map((c, i) => `<button style="--i:${i}" class="${c.id === d.catId ? 'on' : ''}" data-act="pick" data-id="${c.id}"><span class="e" style="--c:${catColor(c)}">${esc(c.emoji)}</span><span>${esc(c.name)}</span></button>`).join('')}</div>
        </div>`;
    }
    // step 3
    const total = amountValue(d.amountStr), share = shareOf(d, total), c = catOf(d.catId);
    const shared = isShared(d, total, share);
    const splitBtn = (n) => `<button class="${!d.custom && !d.askSplit && d.split === n ? 'on' : ''}" data-act="split" data-n="${n}"><b>÷ ${n}</b><small class="num">${n === 1 ? 'Just me' : money(rm(total / n))}</small></button>`;
    const more = !d.custom && !d.askSplit && d.split >= 6;
    // each friend once ("Aman", not also "aman"), the ones you split with lately first
    const names = [...new Set(sorted(S.entries).filter((e) => (e.owedBy || '').trim()).map(personKey))].map((k) => displayName(k, k));
    const customPanel = !d.custom ? '' : `<div class="card custom-box">
        <div class="seg">${[['exact', 'My exact share'], ['shares', 'By shares']].map(([k, l]) => `<button class="${d.custom === k ? 'on' : ''}" data-act="cmode" data-mode="${k}">${l}</button>`).join('')}</div>
        ${d.custom === 'exact'
          ? `<label class="field" style="margin-top:12px"><span class="prefix">${CUR.sym.trim()}</span><input type="text" inputmode="${dp() ? 'decimal' : 'numeric'}" data-field="exactStr" value="${esc(d.exactStr)}" placeholder="What was your part?" aria-label="My exact share" autocomplete="off" maxlength="10"></label>
             <p class="hint">For when it wasn't even: say you had the bigger dish, enter exactly what yours cost.</p>`
          : `<div class="parts">
               <div><span class="label">You</span><div class="stepper"><button data-act="parts" data-who="me" data-n="-1" aria-label="Fewer shares for you">−</button><b class="num">${d.partsMe}</b><button data-act="parts" data-who="me" data-n="1" aria-label="More shares for you">+</button></div></div>
               <div><span class="label">Everyone else</span><div class="stepper"><button data-act="parts" data-who="others" data-n="-1" aria-label="Fewer shares for others">−</button><b class="num">${d.partsOthers}</b><button data-act="parts" data-who="others" data-n="1" aria-label="More shares for others">+</button></div></div>
             </div>
             <p class="hint">For 2 : 1 : 1, you are 2 and everyone else is 1 + 1 = 2.</p>`}
      </div>`;
    const payer = !(d.custom || d.split > 1) ? '' : `
        <div class="sec-label">Who paid the bill?</div>
        <div class="seg payer">${[['each', 'Each their own'], ['me', 'I paid all'], ['friend', 'Friend paid']].map(([k, l]) => `<button class="${d.payer === k ? 'on' : ''}" data-act="payer" data-p="${k}">${l}</button>`).join('')}</div>
        ${d.payer === 'each' ? '' : `<div class="owe-box" style="padding:10px 0 0">
          <input class="txt" style="width:100%" data-field="owedBy" value="${esc(d.owedBy)}" placeholder="${d.payer === 'me' ? 'Who owes you? (optional)' : 'Who paid? (optional)'}" aria-label="${d.payer === 'me' ? 'Who owes you' : 'Who paid'}" list="kh-names" maxlength="40" autocomplete="off">
          <datalist id="kh-names">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
          <p id="sh-owe">${oweText(d, total, share)}</p>
        </div>`}`;
    return `
      <div class="sh-top">
        <span class="sh-lead"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button>${d.id || d.recId ? '' : `<button class="icon-btn" data-act="step" data-step="2" aria-label="Back">${ICON.back}</button>`}</span>
        <h2>${title}</h2>
        ${dateChip(d)}
      </div>
      <div class="sh-body">
        <div class="card summary-row" style="padding:0">
          <button class="summary" data-act="step" data-step="2" aria-label="Change category">
            <span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span>
            <span class="grow"><b>${esc(c.name)}</b><span class="edit" style="display:block">Change</span></span>
          </button>
          <button class="summary" data-act="step" data-step="1" aria-label="Change amount">
            <span class="grow"><span class="sub" style="display:block;margin:0">Full bill</span><b class="num">${money(total)}</b><span class="edit" style="display:block">Change</span></span>
          </button>
        </div>

        <div class="share-box">
          <div class="label">${shared ? 'Your share' : 'Your expense'}</div>
          <div class="big num" id="sh-share" style="--len:${money(share).length}">${money(share)}</div>
          <div class="sub num" id="sh-sub">${shareSub(d, total, share)}</div>
        </div>

        <div class="sec-label">${d.askSplit ? 'You said split. Between how many?' : 'Split between'}</div>
        <div class="splits">
          ${[1, 2, 3, 4, 5].map(splitBtn).join('')}
          <button class="${more ? 'on' : ''}" data-act="split" data-n="${more ? d.split : 6}"><b>${more ? `÷ ${d.split}` : '6+'}</b><small>${more ? money(share) : 'More'}</small></button>
          <button class="${d.custom ? 'on' : ''}" data-act="custom"><b>Custom</b><small>Unequal</small></button>
        </div>
        ${more ? `<div class="stepper"><button data-act="split" data-n="${d.split - 1}" aria-label="Fewer people">−</button><b class="num">${d.split} people</b><button data-act="split" data-n="${Math.min(50, d.split + 1)}" aria-label="More people">+</button></div>` : ''}
        ${customPanel}
        ${payer}

        <div class="sec-label">Description <span class="opt">optional</span></div>
        <input class="txt" style="width:100%" data-field="note" value="${esc(d.note)}" placeholder="${esc(notePlaceholder(c.name))}" aria-label="Description" maxlength="140" autocomplete="off" enterkeyhint="done">
        <div id="cat-hint">${catHintHtml(d)}</div>
        ${d.recId ? '' : (() => { const on = d.fav === undefined ? isFav(d) : d.fav; return `<button class="chip fav-toggle ${on ? 'on' : ''}" data-act="fav-toggle" aria-pressed="${on}">${on ? '⭐ Favourite' : '☆ Save as favourite'}</button>`; })()}
        ${(() => {
          const recent = recentNotes(d.catId).filter((n) => n !== d.note.trim());
          return recent.length ? `<div class="chips note-chips">${recent.map((n) => `<button class="chip" data-act="use-note" data-note="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '';
        })()}

        ${d.recId ? '' : `<div class="sec-label">Trip or event <span class="opt">optional</span></div>
        <div class="chips trip-chips">
          ${(S.trips || []).filter((t) => !t.closed || t.id === d.tripId).map((t) => `<button class="chip ${d.tripId === t.id ? 'on' : ''}" data-act="trip-pick" data-id="${t.id}">🧳 ${esc(t.name)}</button>`).join('')}
          ${d.newTrip ? '' : `<button class="chip" data-act="trip-new">+ New</button>`}
        </div>
        ${d.newTrip ? `<div class="field" style="margin-top:8px"><input class="txt" id="kh-trip-name" placeholder="e.g. Goa trip, Riya's wedding" aria-label="Trip or event name" maxlength="30" autocomplete="off" enterkeyhint="done"><button class="btn small dark" data-act="trip-create">Add</button></div>` : ''}`}

        <div class="sec-label">Paid with</div>
        <div class="chips">${Object.entries(MODES).map(([k, v]) => `<button class="chip ${d.mode === k ? 'on' : ''}" data-act="mode" data-mode="${k}">${v}</button>`).join('')}</div>

        ${d.recId ? repeatEditCard(d) : d.id ? '' : `<div class="card" style="padding:0;margin-top:16px"><button class="toggle" data-act="repeat-toggle"><span class="grow"><b>Repeat this</b><small>${d.repeat ? (d.repeatFreq === 'weekly' ? `Adds this every ${DAY_NAMES[parseYmd(d.date).getDay()]}` : `Adds this on the ${monthDay(parseYmd(d.date).getDate())} of every month`) : 'For rent, subscriptions, the gym, a weekly maid'}</small></span><span class="sw ${d.repeat ? 'on' : ''}"></span></button>
          ${d.repeat ? `<div class="seg rep-freq">${[['monthly', 'Every month'], ['weekly', 'Every week']].map(([k, l]) => `<button class="${(d.repeatFreq || 'monthly') === k ? 'on' : ''}" data-act="repeat-freq" data-f="${k}">${l}</button>`).join('')}</div>` : ''}</div>`}
        ${d.recId ? `<button class="btn full danger" data-act="rec-del" data-id="${d.recId}" style="margin:18px 0 6px">Stop repeating</button>`
          : d.id ? `${followCard(d)}<button class="btn full danger" data-act="delete" style="margin:18px 0 6px">Delete entry</button>` : '<div style="height:16px"></div>'}
      </div>
      <div class="sh-foot">
        <button class="btn full accent" id="sh-save" data-act="save" ${share > 0 && share <= total && !d.askSplit ? '' : 'disabled'}>${saveLabel(d, share)}</button>
      </div>`;
  }

  /* ----- editing a repeat ----- */
  const recOf = (id) => (S.recurring || []).find((r) => r.id === id);
  // the latest date a repeat has already added, so an edit never adds that one again
  const lastAdded = (id) => S.entries.reduce((m, e) => (e.recurringId === id && e.date > m ? e.date : m), '');
  const recNextOf = (d, r) => repeatNext(r, d.repFreq, d.repDay, d.repWday, lastAdded(r.id), ymd(today0()));
  function repeatEditCard(d) {
    const r = recOf(d.recId);
    if (!r) return '';
    const next = recNextOf(d, r), weekly = d.repFreq === 'weekly';
    return `<div class="sec-label">Repeats</div><div class="card" style="padding:12px 0 0">
      <div class="seg rep-freq">${[['monthly', 'Every month'], ['weekly', 'Every week']].map(([k, l]) => `<button class="${d.repFreq === k ? 'on' : ''}" data-act="rec-freq" data-f="${k}">${l}</button>`).join('')}</div>
      ${weekly ? `<div class="seg rec-days">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<button class="${d.repWday === i ? 'on' : ''}" data-act="rec-wday" data-w="${i}" aria-label="${DAY_NAMES[i]}">${DOW[i]}</button>`).join('')}</div>`
        : `<div class="rec-on"><span>On the</span><div class="stepper"><button data-act="rec-day" data-n="-1" aria-label="Earlier day" ${d.repDay <= 1 ? 'disabled' : ''}>−</button><b class="num">${monthDay(d.repDay)}</b><button data-act="rec-day" data-n="1" aria-label="Later day" ${d.repDay >= 31 ? 'disabled' : ''}>+</button></div></div>`}
      <p class="hint" style="margin:0 14px 12px">${next <= ymd(today0()) ? `The one due ${dayLabel(next)} gets added when you save.` : `Next one on ${dayLabel(next)}.`} Entries it already added stay as they are.</p>
    </div>`;
  }
  // an entry a repeat added can also change the repeat, so a raised rent is fixed from the entry itself
  function followCard(d) {
    const r = d.id && d.recurringId && recOf(d.recurringId);
    if (!r) return '';
    const name = r.note || catOf(r.catId).name;
    return `<div class="card" style="padding:0;margin-top:16px"><button class="toggle" data-act="rec-follow"><span class="grow"><b>Also change future ${esc(name)}</b><small>${d.alsoRep ? `From ${dayLabel(r.next)} it adds what you save here` : `Next one on ${dayLabel(r.next)} stays ${money(r.share)}`}</small></span><span class="sw ${d.alsoRep ? 'on' : ''}"></span></button></div>`;
  }

  // ----- split maths shared by the sheet and saving
  const isShared = (d, total, share) => (d.custom ? share > 0 && share < total : d.split > 1);
  function shareSub(d, total, share) {
    if (d.askSplit) return 'Tap how many people below';
    if (d.custom === 'exact') return share > total ? 'More than the full bill' : `Your part of ${money(total)}`;
    if (d.custom === 'shares') return `${d.partsMe} of ${d.partsMe + d.partsOthers} shares of ${money(total)}`;
    return d.split === 1 ? 'Not split' : `${money(total)} ÷ ${d.split} people`;
  }
  function oweText(d, total, share) {
    const name = (d.owedBy || '').trim();
    if (d.payer === 'friend') return `You owe ${name ? esc(name) : 'them'} <b class="num">${money(share)}</b>`;
    const others = r2(total - share);
    if (!d.custom && d.split === 2) return `${name ? esc(name) + ' owes' : 'They owe'} you <b class="num">${money(others)}</b>`;
    return `The others owe you <b class="num">${money(others)}</b>${!d.custom ? ` · about ${money(share)} each` : ''}`;
  }
  const saveLabel = (d, share) => (d.askSplit ? 'Pick how many to split between' : d.id || d.recId ? 'Save changes' : `Add ${money(share)}`);
  // live update while typing an exact share or a name, without redrawing the inputs
  function updateShareUI() {
    const d = sheet && sheet.d;
    if (!d || d.step !== 3) return;
    const total = amountValue(d.amountStr), share = shareOf(d, total);
    const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
    set('#sh-share', money(share));
    { const el = $('#sh-share'); if (el) el.style.setProperty('--len', money(share).length); }
    set('#sh-sub', shareSub(d, total, share));
    set('#sh-owe', oweText(d, total, share));
    const btn = $('#sh-save');
    if (btn) { btn.textContent = saveLabel(d, share); btn.disabled = !(share > 0 && share <= total) || !!d.askSplit; }
  }

  function sheetCollect() {
    const p = pending();
    const groups = new Map();
    sorted(p).forEach((e) => {
      const k = personKey(e);
      const nm = (e.owedBy || '').trim();
      if (!groups.has(k)) groups.set(k, { name: nm || 'Not named', items: [] });
      const g = groups.get(k);
      if (nm && g.name === g.name.toLowerCase() && nm !== nm.toLowerCase()) g.name = nm; // prefer "Rahul" over "rahul"
      g.items.push(e);
    });
    const names = new Map(); // each person's name looked up once, not once per entry
    const nameOf = (k) => { if (!names.has(k)) names.set(k, displayName(k, 'they')); return names.get(k); };
    let body = '';
    const bals = balances(S.entries, S.payments);
    // a friend whose entries were renamed or deleted still shows with what they paid, until it's evened out
    bals.forEach((b, k) => { if (!groups.has(k)) groups.set(k, { name: displayName(k, 'Not named'), items: [] }); });
    if (!groups.size) body = `<div class="empty"><div class="e">✅</div><b>All square</b>Nobody owes anybody.</div>`;
    for (const [k, g] of groups) {
      const b = bals.get(k), net = b.net; // what's left once part payments are taken off
      const pays = sorted(b.pays);
      const line = net > 0 ? `owes you <span class="num">${money(net)}</span>` : net < 0 ? `<span class="neg">you owe <span class="num">${money(-net)}</span></span>` : 'even';
      body += `<div class="person">
        <div class="person-head"><b>${esc(g.name)} · ${line}</b><span class="ph-btns">${net > 0 && g.items.length ? `<button class="remind" data-act="remind" data-k="${esc(k)}" aria-label="Remind ${esc(g.name)} on WhatsApp">${ICON.wa}Remind</button>` : ''}${g.items.length > 1 || pays.length ? `<button class="settle" data-act="settle-all" data-k="${esc(k)}" aria-label="Settle all with ${esc(g.name)}">Settle all</button>` : ''}</span></div>
        <div class="list">${g.items.map((e) => {
          const c = catOf(e.catId);
          const who = e.paidAll ? `you paid ${money(e.total)}` : `${esc(nameOf(personKey(e)))} paid ${money(e.total)}`;
          return `<div class="item" data-act="edit" data-id="${e.id}" role="button" tabindex="0">
            <span class="em" style="--c:${catColor(c)}">${esc(c.emoji)}</span>
            <span class="grow"><span class="t">${esc(e.note || c.name)}</span><span class="m">${dayLabel(e.date)} · ${who}</span></span>
            <span class="amt num ${e.iOwe ? 'neg' : ''}">${e.iOwe ? '−' : '+'}${money(e.owedAmt)}</span>
            <button class="settle" data-act="settle" data-id="${e.id}" aria-label="Settle ${esc(e.note || c.name)}, ${dayLabel(e.date)}">Settle</button>
          </div>`;
        }).join('')}${pays.map((x) => {
          const what = x.amt > 0 ? 'Paid you back' : 'You paid back';
          return `<div class="item">
            <span class="em" aria-hidden="true">💸</span>
            <span class="grow"><span class="t">${what}</span><span class="m">${dayLabel(x.date)} · ${g.items.length ? 'part payment' : 'entry deleted'}${x.trip && tripOf(x.trip) ? ` · 🧳 ${esc(tripOf(x.trip).name)}` : ''}</span></span>
            <span class="amt num">${x.amt > 0 ? '−' : '+'}${money(Math.abs(x.amt))}</span>
            <button class="settle soft" data-act="pay-del" data-id="${x.id}" aria-label="Remove ${what.toLowerCase()} ${money(Math.abs(x.amt))}, ${dayLabel(x.date)}">Remove</button>
          </div>`;
        }).join('')}</div>
        ${!g.items.length && net ? `<p class="hint">${net < 0 ? `${esc(g.name)} paid you back ${money(-net)} for an entry that's since been deleted, so you owe it to them` : `You paid ${esc(g.name)} back ${money(net)} for an entry that's since been deleted, so they owe it to you`}. Remove it if that's wrong, or if their entries are under another name now, rename ${esc(g.name)} to that.</p>` : ''}
        ${net ? `<button class="paste-btn" data-act="pay" data-k="${esc(k)}">+ ${net > 0 ? `${k.startsWith('?') ? 'They' : esc(g.name)} paid part of it` : `I paid ${k.startsWith('?') ? 'them' : esc(g.name)} part of it`}</button>` : ''}<button class="paste-btn rn" data-act="rename" data-k="${esc(k)}" aria-label="${k.startsWith('?') ? 'Give this friend a name' : `Rename ${esc(g.name)}`}">${k.startsWith('?') ? 'Give a name' : 'Rename'}</button>
      </div>`;
    }
    return `
      <div class="sh-top">
        <button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button>
        <h2>Balances</h2>
        <span style="width:44px"></span>
      </div>
      <div class="sh-body">${body}<p class="hint" style="text-align:center;margin:6px 0 20px">+ they owe you · − you owe them</p></div>`;
  }

  /* ----- rename a friend everywhere at once, or merge them into a friend already there ----- */
  const many = (n, one, more) => `${n} ${n === 1 ? one : more || `${one}s`}`;
  function renameInfo() {
    const k = sheet.k, old = k.startsWith('?') ? '' : displayName(k, '');
    const n = (sheet.name || '').trim().slice(0, 40).trim(), nk = n.toLowerCase();
    const into = n && nk !== k && hasPerson(S, nk) ? displayName(nk, n) : '';
    const es = S.entries.filter((e) => personKey(e) === k);
    const ps = (S.payments || []).filter((p) => payKey(p) === k);
    const rs = (S.recurring || []).filter((r) => (r.owedBy || '').trim() && personKey(r) === k);
    const what = [es.length && many(es.length, 'entry', 'entries'), ps.length && many(ps.length, 'part payment'), rs.length && many(rs.length, 'repeat')].filter(Boolean);
    const list = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what[what.length - 1]}` : what[0] || 'nothing';
    const same = !n || (!into && es.concat(rs).every((x) => x.owedBy === n) && ps.every((p) => p.who === n)); // "riya" to "Riya" still counts
    const hint = !n ? 'Type the new name'
      : into ? `<b>${esc(into)}</b> is already in Kharcha. Saving moves ${esc(old || 'this friend')}'s ${list} to ${esc(into)}, so they show as one person.`
        : same ? 'That\'s the name already' : `Changes the name on ${list}${old ? ` with ${esc(old)}` : ''}.`;
    return { old, n, into, same, hint, label: into ? `Merge into ${into}` : 'Save name' };
  }
  function sheetRename() {
    const k = sheet.k, r = renameInfo();
    const names = [...new Set(sorted(S.entries).filter((e) => (e.owedBy || '').trim() && personKey(e) !== k).map(personKey))].map((x) => displayName(x, x));
    return `<div class="sh-top"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button><h2>${r.old ? `Rename ${esc(r.old)}` : 'Give a name'}</h2><span style="width:44px"></span></div>
      <div class="sh-body">
        <div class="sec-label">Name</div>
        <input class="txt" style="width:100%" id="kh-rename" value="${esc(sheet.name)}" placeholder="e.g. Rahul" aria-label="New name" list="kh-rn-names" maxlength="40" autocomplete="off" enterkeyhint="go">
        <datalist id="kh-rn-names">${names.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <p class="hint" id="rn-hint" aria-live="polite">${r.hint}</p>
        <button class="btn full accent" id="rn-save" data-act="rename-save" style="margin-top:14px" ${r.same ? 'disabled' : ''}>${esc(r.label)}</button>
        <div style="height:24px"></div></div>`;
  }
  // live while typing, without redrawing the input
  function updateRename() {
    const r = renameInfo(), h = $('#rn-hint'), b = $('#rn-save');
    if (h) h.innerHTML = r.hint;
    if (b) { b.textContent = r.label; b.disabled = r.same; }
  }
  function saveRename() {
    const k = sheet.k, r0 = renameInfo();
    if (r0.same) return;
    const snap = JSON.stringify(S);
    const r = renamePerson(S, k, r0.into || r0.n); // merging takes the name as that friend already has it
    if (!r.ok) { closeSheet(); return; }
    const nm = displayName(r.key, r0.n);
    closeSheet(); // back to Balances
    sheetMovedAt = performance.now();
    commit(snap, r.merged ? `Merged ${r0.old || 'them'} into ${nm}` : r0.old ? `Renamed ${r0.old} to ${nm}` : `Named them ${nm}`);
  }

  /* ----- part payment: "Rahul paid me ₹500" or "I paid Rahul ₹200", at most what's left ----- */
  // from a trip page it's that trip's part, at most what's left with the person overall: net is signed, max what can be paid
  const payRoom = () => {
    if (sheet.trip) return tripOf(sheet.trip) ? tripRoom(S, sheet.trip, sheet.k) : { net: 0, max: 0 };
    const b = balances(S.entries, S.payments).get(sheet.k);
    return b ? { net: b.net, max: Math.abs(b.net) } : { net: 0, max: 0 };
  };
  function payHint(v, room) {
    const left = Math.abs(room.net), trip = sheet.trip ? ' on this trip' : '';
    if (v > room.max) return `<span class="neg">${room.max < left ? `Only ${money(room.max)} is left with them overall` : `That's more than the ${money(left)} left${trip}`}</span>`;
    if (v === room.max) return room.max < left ? 'That settles everything with them' : trip ? 'That settles this trip with them' : 'That settles it all';
    return v > 0 ? `${money(r2(left - v))} will be left${trip}` : `How much? ${money(left)} is left${trip}`;
  }
  function sheetPay() {
    const k = sheet.k, room = payRoom(), net = room.max ? room.net : 0, v = amountValue(sheet.d.amountStr);
    const name = k.startsWith('?') ? '' : displayName(k, '');
    const title = !net ? 'Part payment' : net > 0 ? `${esc(name || 'They')} paid you` : `You paid ${esc(name || 'them')}`;
    const top = `<div class="sh-top"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button><h2>${title}</h2><span style="width:44px"></span></div>`;
    if (!net) return top + `<div class="sh-body"><div class="empty"><div class="e">✅</div><b>All square</b>Nothing is left to pay here.</div></div>`;
    const keys = ['1', '2', '3', 'del', '4', '5', '6', '+', '7', '8', '9', '-', 'C', '.', '0', '='];
    const keyLabel = { del: ICON.del, '-': '−', C: 'C' };
    const keyAria = { del: 'Delete', '+': 'Plus', '-': 'Minus', C: 'Clear', '=': 'Equals' };
    return top + `
      <div class="sh-body" style="display:flex;flex-direction:column">
        <div class="amount-wrap"><div id="amt">${amountHtml(sheet.d.amountStr)}</div><p class="sub" id="pay-sub">${payHint(v, room)}</p>${sheet.trip ? `<p class="sub">🧳 ${esc(tripOf(sheet.trip).name)}</p>` : ''}</div>
      </div>
      <div class="sh-foot">
        <div class="keypad">${keys.map((x) => keyBtn(x, keyLabel[x], keyAria[x])).join('')}</div>
        <button class="btn full dark" id="next" data-act="pay-save" style="margin-top:10px" ${v > 0 && v <= room.max ? '' : 'disabled'}>Record payment</button>
      </div>`;
  }
  function savePay() {
    const k = sheet.k, v = amountValue(sheet.d.amountStr);
    const name = k.startsWith('?') ? '' : displayName(k, '');
    const snap = JSON.stringify(S);
    const trip = sheet.trip && tripOf(sheet.trip);
    const r = trip ? recordTripPayment(S, trip.id, k, v, ymd(today0()), Date.now()) : recordPayment(S, k, v, ymd(today0()), Date.now());
    if (r.error === 'over') { toast(`That's more than the ${money(r.max)} left`); return; }
    if (!r.ok) return;
    closeSheet(); // back to Balances, or the trip page
    sheetMovedAt = performance.now();
    buzz();
    let msg = r.amt > 0 ? `${name || 'They'} paid ${money(r.amt)}` : `Paid ${name || 'them'} ${money(-r.amt)}`;
    const on = trip && !r.all ? ` on ${trip.name}` : '';
    msg += r.settled ? (on ? ` · ${trip.name} settled` : ' · all settled up') : r.amt > 0 ? ` · ${money(r.left)} left${on}` : ` · you still owe ${money(-r.left)}${on}`;
    commit(snap, msg);
  }

  /* ----- saving goal sheet ----- */
  function sheetGoal() {
    const g = sheet.g;
    const goal = g.id && (S.goals || []).find((x) => x.id === g.id);
    const top = (title, right) => `<div class="sh-top"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button><h2>${title}</h2>${right || '<span style="width:44px"></span>'}</div>`;
    if (g.id && !goal) return top('Saving goal') + `<div class="sh-body"><div class="empty"><div class="e">🎯</div><b>Goal removed</b>Tap Undo if that was a mistake.</div></div>`;
    if (g.edit) {
      return top(goal ? 'Edit goal' : 'New saving goal') + `<div class="sh-body">
        <div class="sec-label">What are you saving for?</div>
        <div class="cat-edit"><input class="txt emo" data-gfield="emoji" value="${esc(g.emoji)}" aria-label="Emoji"><input class="txt" id="kh-goal-name" data-gfield="name" value="${esc(g.name)}" maxlength="30" placeholder="e.g. Goa trip" aria-label="Goal name"></div>
        ${goal ? '' : `<div class="chips goal-ideas">${[['🏖️', 'Goa trip'], ['📱', 'New phone'], ['🛟', 'Emergency fund'], ['🎁', 'Gifts']].map(([e, n]) => `<button class="chip" data-act="goal-idea" data-e="${e}" data-n="${n}">${e} ${n}</button>`).join('')}</div>`}
        <div class="sec-label">Target amount</div>
        <label class="field"><span class="prefix">${CUR.sym.trim()}</span><input type="number" inputmode="numeric" min="1" step="1" data-gfield="targetStr" value="${esc(g.targetStr)}" placeholder="10000" aria-label="Target amount"></label>
        <div class="sec-label">By when?<span class="opt">optional</span></div>
        <label class="field"><input type="date" data-gfield="by" value="${esc(g.by)}" min="${ymd(today0())}" aria-label="Target date"></label>
        <p class="hint">With a date, Kharcha tells you how much to put aside each week.</p>
        <button class="btn full accent" data-act="goal-save" style="margin-top:14px">${goal ? 'Save changes' : 'Create goal'}</button>
        ${goal ? `<button class="btn full danger ${g.armed ? 'armed' : ''}" data-act="goal-del" style="margin-top:8px">${g.armed ? 'Tap again to delete this goal' : 'Delete goal'}</button>` : ''}
        <div style="height:24px"></div></div>`;
    }
    const saved = goalSaved(goal), pct = saved / goal.target;
    const log = goal.log.slice().reverse().slice(0, 40);
    return top(`${esc(goal.emoji)} ${esc(goal.name)}`, `<button class="icon-btn txt-btn" data-act="goal-edit">Edit</button>`) + `<div class="sh-body">
      <div class="goal-big">${ring(pct, 150, 12, `<b class="num">${goalPct(goal, saved)}%</b>`)}
        <div class="mid num">${money(saved)} <span class="label">of ${money(goal.target)}</span></div>
        <div class="sub">${goalPace(goal, saved)}</div></div>
      <div class="sec-label">Put money aside</div>
      <label class="field"><span class="prefix">${CUR.sym.trim()}</span><input type="number" inputmode="${dp() ? 'decimal' : 'numeric'}" min="0" step="${dp() ? 'any' : '1'}" id="kh-goal-amt" data-gfield="addStr" value="${esc(g.addStr || '')}" placeholder="Amount" aria-label="Amount"></label>
      <div class="chips" style="margin-top:8px">${[100, 500, 1000, 5000].map((n) => `<button class="chip" data-act="goal-chip" data-n="${n}">+${money(n)}</button>`).join('')}</div>
      <div class="btn-grid" style="margin-top:12px"><button class="btn" data-act="goal-take">Take out</button><button class="btn accent" data-act="goal-add">Add to goal</button></div>
      ${log.length ? `<h3>History</h3><div class="list">${log.map((l) => `<div class="item"><span class="em">${l.amt > 0 ? '💰' : '↩️'}</span><span class="grow"><span class="t">${l.amt > 0 ? 'Added' : 'Took out'}</span><span class="m">${dayLabel(l.date)}</span></span><span class="amt num ${l.amt < 0 ? 'neg' : 'pos'}">${l.amt > 0 ? '+' : '−'}${money(Math.abs(l.amt))}</span></div>`).join('')}</div>` : `<p class="hint" style="text-align:center;margin-top:16px">Each time you put money aside for this, add it here.</p>`}
      <div style="height:24px"></div></div>`;
  }

  // where the money went, at a glance: a donut of the top categories, the rest as Other
  function donut(cats, total) {
    const top = cats.slice(0, 5), rest = r2(cats.slice(5).reduce((a, [, v]) => a + v, 0));
    const segs = top.map(([id, v]) => ({ v, c: catColor(catOf(id)), l: catOf(id).name }));
    if (rest > 0) segs.push({ v: rest, c: 'var(--line)', l: `${cats.length - 5} more` }); // not 'Other', which is also a default category
    const R = 42, C = 2 * Math.PI * R;
    let acc = 0;
    const arcs = segs.map((s, i) => {
      const len = (s.v / total) * C, gap = segs.length > 1 ? Math.min(2, len / 3) : 0;
      const out = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${s.c}" stroke-width="16" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${(C - len + gap).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 60 60)" style="--i:${i}"><title>${esc(s.l)}: ${money(s.v)}</title></circle>`;
      acc += len;
      return out;
    }).join('');
    return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 120 120" width="132" height="132" role="img" aria-label="${esc(`Total ${moneyR(total)}: ${segs.map((s) => `${s.l} ${Math.round((s.v / total) * 100)}%`).join(', ')}`)}">${arcs}<text x="60" y="57" text-anchor="middle" class="d-l">Total</text><text x="60" y="74" text-anchor="middle" class="d-v ${moneyR(total).length > 10 ? 'xxlong' : moneyR(total).length > 9 ? 'xlong' : moneyR(total).length > 7 ? 'long' : ''}">${esc(moneyR(total))}</text></svg>
      <div class="d-legend" aria-hidden="true">${segs.map((s) => `<span><i style="background:${s.c}"></i><span class="d-n">${esc(s.l)}</span> <b>${Math.round((s.v / total) * 100)}%</b></span>`).join('')}</div></div>`;
  }

  /* ----- one category: its trend and its entries ----- */
  function sheetCat() {
    const c = catOf(sheet.catId), p = sheet.p;
    const end = addDays(parseYmd(p.to), -1), t = end > today0() ? today0() : end, months = []; // the six months ending with the one you're looking at, not past today
    for (let i = 5; i >= 0; i--) {
      const s = new Date(t.getFullYear(), t.getMonth() - i, 1), e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
      months.push({ label: MON[s.getMonth()], full: `${MONTH[s.getMonth()]} ${s.getFullYear()}`, v: r2(inRange(ymd(s), ymd(e)).filter((x) => x.catId === sheet.catId).reduce((a, x) => a + x.share, 0)) });
    }
    const mx = Math.max(...months.map((m) => m.v), 1);
    const used = months.filter((m) => m.v);
    const avg = used.length ? used.reduce((a, m) => a + m.v, 0) / used.length : 0;
    const es = sorted(inRange(p.from, p.to).filter((x) => x.catId === sheet.catId));
    const tot = r2(es.reduce((a, x) => a + x.share, 0));
    const first = months[0].v, last = months[5].v;
    const trend = first && last ? Math.round(((last - first) / first) * 100) : null;
    return `<div class="sh-top"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button><h2>${esc(c.emoji)} ${esc(c.name)}</h2><span style="width:44px"></span></div>
      <div class="sh-body">
        <div class="card hero"><div class="label">${esc(p.label)}</div><div class="big num fit" style="--len:${money(tot).length}">${money(tot)}</div>
          <div class="sub">${es.length} ${es.length === 1 ? 'entry' : 'entries'}${avg ? ` · about ${moneyR(avg)} a month` : ''}${c.budget ? ` · budget ${money(c.budget)}` : ''}</div>
          ${trend !== null ? `<div class="cmp ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat'}">${trend > 0 ? '↑' : trend < 0 ? '↓' : '='} ${Math.abs(trend)}% vs ${months[0].label}</div>` : ''}</div>
        <div class="card" style="margin-top:10px"><div class="chart-top"><span>Last 6 months</span><span class="num">${used.length ? `Peak ${moneyR(mx)}` : ''}</span></div>
          <div class="chart year">${months.map((m, i) => `<div class="b ${m.v ? '' : 'zero'} ${i === 5 ? 'today' : ''}" role="img" aria-label="${m.full}: ${money(m.v)}"><span style="height:${Math.max(2, (m.v / mx) * 100)}%;--i:${i}"></span><i>${m.label}</i></div>`).join('')}</div></div>
        ${es.length ? `<h3>Entries · ${esc(p.label)}</h3><div class="list">${es.map(itemRow).join('')}</div>` : ''}
        <div style="height:24px"></div></div>`;
  }

  /* ----- year in review ----- */
  function reviewTiles(R) {
    const t = [];
    const sd = (s) => shortDate(parseYmd(s));
    if (R.biggestDay) t.push({ i: '📅', l: 'Biggest day', v: moneyR(R.biggestDay.amount), s: sd(R.biggestDay.date) });
    if (R.longestStreak && R.longestStreak.days > 1) t.push({ i: '🔥', l: 'Longest streak', v: `${R.longestStreak.days} days`, s: `${sd(R.longestStreak.from)} – ${sd(R.longestStreak.to)}` });
    if (R.topFriend) t.push({ i: '🤝', l: 'Top split buddy', v: R.topFriend.name, s: `${R.topFriend.count} split${R.topFriend.count === 1 ? '' : 's'}` });
    if (R.topPlace) t.push({ i: '📍', l: 'Most repeated', v: R.topPlace.note, s: `${R.topPlace.count} times · ${moneyR(R.topPlace.amount)}` });
    if (R.bestMonth) t.push({ i: '📈', l: 'Biggest month', v: MONTH[R.bestMonth.index], s: moneyR(R.bestMonth.amount) });
    if (R.quietestMonth && R.bestMonth && R.quietestMonth.index !== R.bestMonth.index) t.push({ i: '🌿', l: 'Quietest month', v: MONTH[R.quietestMonth.index], s: moneyR(R.quietestMonth.amount) });
    if (R.busiestWeekday) t.push({ i: '🗓️', l: 'Spendiest weekday', v: R.busiestWeekday.label, s: `${moneyR(R.busiestWeekday.amount)} in all` });
    if (R.biggestEntry) t.push({ i: '💸', l: 'Biggest single spend', v: moneyR(R.biggestEntry.share), s: R.biggestEntry.note || catOf(R.biggestEntry.catId).name });
    if (R.noSpendDays > 0) t.push({ i: '🧘', l: 'No-spend days', v: String(R.noSpendDays), s: R.noSpendDays === 1 ? 'day with nothing logged' : 'days with nothing logged' });
    if (R.goalsSaved > 0) t.push({ i: '🎯', l: 'Saved in goals', v: moneyR(R.goalsSaved), s: R.goalsReached ? `${R.goalsReached} goal${R.goalsReached > 1 ? 's' : ''} reached` : 'and counting' });
    return t;
  }
  function sheetReview() {
    const yr = sheet.year, cur = today0().getFullYear();
    const R = window.KharchaReview ? window.KharchaReview.compute({ entries: S.entries, categories: S.categories, goals: S.goals || [], year: yr }) : null;
    const top = `<div class="sh-top"><button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button>
      <div class="yr-nav"><button class="icon-btn" data-act="rev-year" data-d="-1" aria-label="Previous year" ${S.entries.some((e) => e.date < `${yr}-01-01`) ? '' : 'disabled'}>${ICON.left}</button><h2>${yr} in review</h2><button class="icon-btn" data-act="rev-year" data-d="1" aria-label="Next year" ${yr >= cur ? 'disabled' : ''}>${ICON.right}</button></div>
      <span style="width:44px"></span></div>`;
    if (!R) return top + `<div class="sh-body"><div class="empty"><div class="e">🗓️</div><b>Nothing in ${yr}</b>No entries were logged that year.</div></div>`;
    const mx = Math.max(...R.months, 1);
    const tiles = reviewTiles(R);
    return top + `<div class="sh-body review">
      <div class="card hero rev-hero">
        <div class="label">You spent in ${yr}${yr === cur ? ' so far' : ''}</div>
        <div class="big num">${moneyR(R.total)}</div>
        <div class="sub">${R.entries} ${R.entries === 1 ? 'entry' : 'entries'} · ${R.days} ${R.days === 1 ? 'day' : 'days'} logged · ${moneyR(R.avgPerDay)} a day</div>
      </div>
      <div class="card"><div class="chart-top"><span>Month by month</span></div>
        <div class="chart year">${R.months.map((v, i) => `<button class="b ${v ? '' : 'zero'} ${R.bestMonth && R.bestMonth.index === i ? 'today' : ''}" data-act="rev-month" data-y="${yr}" data-m="${i}" aria-label="${MONTH[i]}: ${money(v)}"><span style="height:${Math.max(2, (v / mx) * 100)}%;--i:${i}"></span><i>${MON[i][0]}</i></button>`).join('')}</div></div>
      ${R.topCats.length ? `<h3>Where it went</h3><div class="card" style="padding:8px 16px">${R.topCats.map((c) => { const cat = S.categories.find((x) => x.id === c.catId); return `<div class="cat-row"><span class="em" style="--c:${cat ? catColor(cat) : '#888'}">${esc(c.emoji)}</span><div><div class="nm">${esc(c.name)} <span>${Math.round(c.pct)}%</span></div><div class="track"><i style="width:${(c.amount / R.topCats[0].amount) * 100}%"></i></div></div><span class="v num">${moneyR(c.amount)}</span></div>`; }).join('')}</div>` : ''}
      ${tiles.length ? `<h3>Highlights</h3><div class="rev-tiles">${tiles.map((x, i) => `<div class="card rev-tile" style="--i:${i}"><span class="rt-i">${x.i}</span><span class="label">${x.l}</span><b>${esc(x.v)}</b><small>${esc(x.s)}</small></div>`).join('')}</div>` : ''}
      ${window.KharchaReview.image ? `<button class="btn full accent" data-act="rev-share" style="margin-top:16px"><span aria-hidden="true">📤</span>Share my ${yr}</button>` : ''}
      <div style="height:24px"></div></div>`;
  }
  async function shareReview() {
    const yr = sheet && sheet.year;
    const R = yr && window.KharchaReview.compute({ entries: S.entries, categories: S.categories, goals: S.goals || [], year: yr });
    if (!R) return;
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    toast('Making your year image…');
    try {
      const blob = await window.KharchaReview.image({
        year: yr, total: moneyR(R.total), months: R.months, theme: dark ? 'dark' : 'light', accent: ACCENTS[S.settings.accent] || ACCENTS.orange,
        lines: reviewTiles(R).slice(0, 6).map((x) => ({ label: x.l, value: x.v })),
        cats: R.topCats.slice(0, 4).map((c) => ({ emoji: c.emoji, name: c.name, amount: moneyR(c.amount), pct: Math.round(c.pct) })),
      });
      const name = `kharcha-${yr}-in-review.png`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `My ${yr} in kharcha` }); $('#toast').hidden = true; return; }
        catch (err) { if (err && err.name === 'AbortError') { $('#toast').hidden = true; return; } }
      }
      download(name, blob, 'image/png');
      toast('Year image downloaded');
    } catch (e) { toast('Could not make the year image'); }
  }

  /* ----- search ----- */
  // café matches cafe and CAFE: case and accents don't matter
  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // each entry's searchable text, built once per search instead of on every letter typed
  let hayCache = null;
  function searchResults(q) {
    const terms = fold(q).split(/\s+/).filter(Boolean);
    const td = ymd(today0());
    if (!hayCache || hayCache.day !== td || hayCache.cur !== CUR) hayCache = { day: td, cur: CUR, m: new WeakMap() };
    const hays = hayCache.m;
    if (!terms.length) return `<div class="empty"><div class="e">🔍</div><b>Find any kharcha</b>Search by description, category, a friend's name or an amount, like "biryani", "Rahul" or "197".</div>`;
    const hits = sorted(S.entries.filter((e) => {
      let hay = hays.get(e);
      if (hay === undefined) {
        const c = catOf(e.catId);
        hay = fold([e.note, c.emoji, c.name, e.owedBy, e.tripId && tripOf(e.tripId) ? tripOf(e.tripId).name : '', String(e.total), String(e.share), e.total.toFixed(2), e.share.toFixed(2), money(e.share), money(e.total), MODES[e.mode], dayLabel(e.date), e.date].join(' '));
        hays.set(e, hay);
      }
      return terms.every((t) => hay.includes(t));
    }));
    if (!hits.length) return S.entries.length ? `<div class="empty"><b>Nothing found</b>Try another word or amount.</div>` : `<div class="empty"><b>Nothing to search yet</b>Expenses you add will show up here.</div>`;
    const tot = r2(hits.reduce((a, e) => a + e.share, 0));
    const shown = hits.slice(0, 150);
    let html = `<div class="day-head" style="margin-top:6px"><h2>${hits.length} ${hits.length === 1 ? 'entry' : 'entries'}</h2><span class="num">${money(tot)} in all</span></div><div class="list">`;
    let last = '';
    shown.forEach((e) => {
      if (e.date !== last) { html += `<div class="sr-date">${dayLabel(e.date)}</div>`; last = e.date; }
      html += itemRow(e);
    });
    html += '</div>';
    if (hits.length > shown.length) html += `<p class="hint" style="text-align:center">Showing the latest ${shown.length}. Add another word to narrow it down.</p>`;
    return html;
  }
  function sheetSearch() {
    return `
      <div class="sh-top">
        <button class="icon-btn" data-act="close" aria-label="Close">${ICON.close}</button>
        <input class="txt search-in" id="kh-search" type="search" value="${esc(sheet.q || '')}" placeholder="Search kharcha" aria-label="Search kharcha" autocomplete="off" enterkeyhint="search">
      </div>
      <div class="sh-body" id="sr-results">${searchResults(sheet.q || '')}<div style="height:20px"></div></div>`;
  }

  // when a tap opens a sheet or moves to the next step, the second tap of a quick double tap lands on the new screen: ignore it
  let sheetMovedAt = 0;
  function renderSheet() {
    if (!sheet) return;
    const el = $('#sheet');
    const body = $('.sh-body', el);
    const keep = body ? body.scrollTop : 0;
    el.innerHTML = sheet.type === 'add' ? sheetAdd() : sheet.type === 'search' ? sheetSearch() : sheet.type === 'goal' ? sheetGoal() : sheet.type === 'review' ? sheetReview() : sheet.type === 'cat' ? sheetCat() : sheet.type === 'pay' ? sheetPay() : sheet.type === 'rename' ? sheetRename() : sheetCollect();
    markPicked(el);
    { const h = $('h2', el); el.setAttribute('aria-label', h ? h.textContent.trim() : 'Search'); } // the sheet is a dialog: name it after its title
    const nb = $('.sh-body', el);
    if (nb && sheet.keepScroll) nb.scrollTop = keep;
    const st = sheet.d ? sheet.d.step : 0;
    if (nb && sheet.lastStep && st !== sheet.lastStep) { nb.classList.add(st > sheet.lastStep ? 'fwd' : 'back'); sheetMovedAt = performance.now(); }
    sheet.lastStep = st;
    sheet.keepScroll = false;
  }

  let sheetOpener = null;
  // while a sheet is open the page behind it can't be reached by Tab or a screen reader
  const setBehind = (off) => ['#view', '#tabs'].forEach((s) => { const n = $(s); if (n) n.inert = off; });
  function showSheet() {
    const el = $('#sheet');
    const already = el.classList.contains('open') && history.state && history.state.kh === 'sheet';
    renderSheet();
    if (already) { el.scrollTop = 0; return; } // swapping one sheet for another: no new history step
    sheetOpener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    el.hidden = false;
    el.tabIndex = -1;
    sheetMovedAt = performance.now();
    setBehind(true);
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    document.body.classList.add('locked');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
    if (history.state && history.state.kh === 'voice') history.replaceState({ kh: 'sheet' }, '');
    else history.pushState({ kh: 'sheet' }, '');
  }
  let lastDraft = null;
  function hideSheet() {
    const was = sheet;
    sheet = null;
    // closing a new, unsaved entry with an amount typed: keep it so it can be brought back
    if (was && was.type === 'add' && !was.done && !was.d.id && !was.d.recId && amountValue(was.d.amountStr) > 0) {
      lastDraft = was.d;
      toast(`Entry of ${money(amountValue(was.d.amountStr))} discarded`, null, { label: 'Restore', act: 'restore-draft' });
    }
    const el = $('#sheet');
    el.classList.remove('open');
    document.body.classList.remove('locked');
    setBehind(false);
    if (sheetOpener && sheetOpener.isConnected) { try { sheetOpener.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    sheetOpener = null;
    setTimeout(() => { if (!sheet) { el.hidden = true; el.innerHTML = ''; reloadIfIdle(); } }, 280);
  }
  let ignorePop = false;
  function backToSearch(prev) {
    sheet = { ...prev }; renderSheet();
    const nb = $('.sh-body', $('#sheet'));
    if (nb && prev.scroll) nb.scrollTop = prev.scroll; // back where you were in a long list
  }
  function closeSheet() {
    if (!sheet) return;
    if (sheet.backTo) { backToSearch(sheet.backTo); return; } // same history step, just swap back
    const viaHistory = history.state && history.state.kh === 'sheet';
    hideSheet(); // close at once so a second tap can't save or go back twice
    if (viaHistory) { ignorePop = true; history.back(); }
  }

  function openAdd(entry, date) {
    dropUndo();
    sheet = {
      type: 'add',
      d: entry
        ? {
          id: entry.id, ts: entry.ts, amountStr: String(rm(entry.total)), catId: entry.catId, split: entry.split, mode: entry.mode, note: entry.note || '', date: entry.date,
          payer: entry.paidAll ? 'me' : entry.iOwe ? 'friend' : 'each', owedBy: entry.owedBy || '', settled: !!entry.settled,
          // a By shares entry without its ratio opens as an exact share, so saving never changes the amount
          custom: entry.custom === 'shares' && !entry.parts ? 'exact' : entry.custom || null,
          exactStr: entry.custom === 'exact' || (entry.custom === 'shares' && !entry.parts) ? String(rm(entry.share)) : '',
          partsMe: entry.parts ? entry.parts[0] : 1, partsOthers: entry.parts ? entry.parts[1] : 1, step: 3, tripId: entry.tripId || null, recurringId: entry.recurringId || null,
        }
        : {
          amountStr: '', catId: null, split: 1, mode: S.settings.lastMode || 'upi', note: '', date: date && date <= ymd(today0()) ? date : ymd(today0()),
          payer: 'each', owedBy: '', custom: null, exactStr: '', partsMe: 1, partsOthers: 1, step: 1, tripId: activeTripId(),
        },
    };
    showSheet();
  }
  // change a repeat (the rent went up, the maid's day moved): the same sheet, with how often and which day in place of a date
  function openRepeat(r) {
    dropUndo();
    const weekly = r.freq === 'weekly', t = today0();
    sheet = {
      type: 'add',
      d: {
        recId: r.id, amountStr: String(rm(r.total)), catId: r.catId, split: r.split, mode: r.mode, note: r.note || '', date: r.next,
        payer: r.paidAll ? 'me' : r.iOwe ? 'friend' : 'each', owedBy: r.owedBy || '',
        custom: r.custom === 'shares' && !r.parts ? 'exact' : r.custom || null,
        exactStr: r.custom === 'exact' || (r.custom === 'shares' && !r.parts) ? String(rm(r.share)) : '',
        partsMe: r.parts ? r.parts[0] : 1, partsOthers: r.parts ? r.parts[1] : 1, step: 3, tripId: null,
        // the other frequency starts on today's weekday or date, so switching to it lands somewhere sensible
        repFreq: weekly ? 'weekly' : 'monthly', repDay: weekly ? t.getDate() : r.day,
        repWday: !weekly ? t.getDay() : Number.isInteger(r.wday) ? r.wday : parseYmd(r.next).getDay(),
      },
    };
    showSheet();
  }
  // what a repeat adds, taken from a saved entry or the repeat sheet
  function ruleFrom(r, e) {
    ['catId', 'total', 'split', 'share', 'mode', 'note', 'paidAll', 'iOwe', 'owedBy'].forEach((k) => { r[k] = e[k]; });
    delete r.custom; delete r.parts;
    if (e.custom) r.custom = e.custom;
    if (e.parts) r.parts = e.parts.slice();
  }
  function saveRepeat() {
    const d = sheet.d, r = recOf(d.recId);
    if (!r) { closeSheet(); toast('That repeat was stopped'); return; }
    const total = amountValue(d.amountStr);
    if (!(total > 0) || !d.catId) return;
    if (total >= 1e8) { toast('That amount is too big'); return; }
    const share = shareOf(d, total);
    if (!(share > 0) || share > total) { toast(`Your share has to be more than ${money(0)} and at most the full bill`); return; }
    const payer = isShared(d, total, share) ? d.payer : 'each';
    const snap = JSON.stringify(S);
    const next = recNextOf(d, r);
    const e = {
      catId: d.catId, total, split: d.custom ? Math.max(2, d.split) : d.split, share, mode: d.mode, note: d.note.trim(),
      paidAll: payer === 'me', iOwe: payer === 'friend', owedBy: payer !== 'each' ? d.owedBy.trim() : '',
    };
    if (d.custom) { e.custom = d.custom; if (d.custom === 'shares') e.parts = [d.partsMe, d.partsOthers]; }
    ruleFrom(r, e);
    r.next = next;
    if (d.repFreq === 'weekly') { r.freq = 'weekly'; r.wday = d.repWday; r.day = Math.min(28, parseYmd(next).getDate()); } else { delete r.freq; delete r.wday; r.day = d.repDay; }
    sheet.done = true;
    closeSheet();
    buzz();
    const caught = runRecurring(); // one that's now due is added under the same Undo
    const name = r.note || catOf(r.catId).name;
    commit(snap, `Changed ${name}${caught ? ` · added the one due ${dayLabel(next)}` : ''} · next ${dayLabel(r.next)}`);
  }

  function pressKey(k) {
    const d = sheet.d;
    let s = d.amountStr;
    const term = s.split(/[+-]/).pop();
    if (k === 'del') s = s.slice(0, -1);
    else if (k === 'C') s = '';
    else if (k === '=') { if (isExpr(s)) { const v = amountValue(s); s = v > 0 ? String(v) : ''; } }
    else if (k === '+' || k === '-') {
      if (!s) return;
      if (/[+-.]$/.test(s)) s = s.slice(0, -1);
      if ((s.match(/[+-]/g) || []).length >= 12) return;
      s += k;
    }
    else if (k === '.') { if (!dp() || term.includes('.')) return; s += term === '' ? '0.' : '.'; }
    else {
      if (term.includes('.')) { if (term.split('.')[1].length >= 2) return; }
      else if (term.replace(/^0+/, '').length >= 7) return;
      s = term === '0' ? s.slice(0, -1) + k : s + k;
    }
    d.amountStr = s;
    $('#amt').innerHTML = amountHtml(s);
    $('#next').disabled = !(amountValue(s) > 0);
    if (sheet.type === 'pay') {
      const v = amountValue(s), room = payRoom();
      $('#next').disabled = !(v > 0 && v <= room.max);
      $('#pay-sub').innerHTML = payHint(v, room);
    }
  }

  function goNext() {
    const d = sheet.d;
    if (!(amountValue(d.amountStr) > 0)) return;
    if (amountValue(d.amountStr) >= 1e8) { toast('That amount is too big'); return; }
    if (isExpr(d.amountStr)) d.amountStr = String(amountValue(d.amountStr)); // keep the result, not the sum
    d.step = (d.id || d.recId) && d.catId ? 3 : 2;
    renderSheet();
  }

  function saveDraft() {
    const d = sheet.d;
    const total = amountValue(d.amountStr);
    if (!(total > 0) || !d.catId) return;
    if (d.askSplit) { toast('Pick how many to split between'); return; }
    if (total >= 1e8) { toast('That amount is too big'); return; }
    const share = shareOf(d, total);
    if (!(share > 0) || share > total) { toast(`Your share has to be more than ${money(0)} and at most the full bill`); return; }
    const payer = isShared(d, total, share) ? d.payer : 'each';
    // a new trip name typed but not yet added with its Add button still tags this entry
    const tn = d.newTrip && $('#kh-trip-name') ? $('#kh-trip-name').value.trim().slice(0, 30) : '';
    const snap = JSON.stringify(S); // taken before the trip below, so Undo removes that new trip too
    if (tn) { d.tripId = tripNamed(tn).id; d.newTrip = false; }
    const orig = d.id && S.entries.find((e) => e.id === d.id);
    const origPayer = orig ? (orig.paidAll ? 'me' : orig.iOwe ? 'friend' : 'each') : 'each';
    const entry = {
      id: d.id || uid(), ts: d.id ? (d.ts || 0) : Date.now(), date: d.date, total, split: d.custom ? Math.max(2, d.split) : d.split, share,
      catId: d.catId, mode: d.mode, note: d.note.trim(),
      paidAll: payer === 'me', iOwe: payer === 'friend', owedBy: payer !== 'each' ? d.owedBy.trim() : '',
      owedAmt: payer === 'me' ? r2(total - share) : payer === 'friend' ? share : 0,
      settled: payer !== 'each' && payer === origPayer ? !!d.settled : false,
    };
    if (d.custom) { entry.custom = d.custom; if (d.custom === 'shares') entry.parts = [d.partsMe, d.partsOthers]; }
    if (d.tripId && tripOf(d.tripId)) { entry.tripId = d.tripId; if (!d.id) tripOf(d.tripId).used = Date.now(); }
    if (orig && orig.recurringId) entry.recurringId = orig.recurringId;
    if (d.fav !== undefined) saveFav(entry, d.fav);
    const follow = d.alsoRep && orig && orig.recurringId && recOf(orig.recurringId); // its future ones change too, not ones already added
    if (follow) ruleFrom(follow, entry);
    sheet.done = true;
    if (!d.id && d.repeat) {
      // a weekly one keeps the old 1–28 day it has always stored; it isn't used to pick its dates
      const day = d.repeatFreq === 'weekly' ? Math.min(28, parseYmd(entry.date).getDate()) : parseYmd(entry.date).getDate();
      const rule = {
        id: uid(), catId: entry.catId, total, split: entry.split, share, mode: entry.mode, note: entry.note,
        paidAll: entry.paidAll, iOwe: entry.iOwe, owedBy: entry.owedBy, day,
        next: d.repeatFreq === 'weekly' ? ymd(addDays(parseYmd(entry.date), 7)) : nextMonthly(entry.date, day),
      };
      if (d.repeatFreq === 'weekly') { rule.freq = 'weekly'; rule.wday = parseYmd(entry.date).getDay(); }
      if (entry.custom) rule.custom = entry.custom;
      if (entry.parts) rule.parts = entry.parts.slice();
      entry.recurringId = rule.id;
      S.recurring = S.recurring || [];
      S.recurring.push(rule);
    }
    const i = S.entries.findIndex((e) => e.id === entry.id);
    if (i >= 0) S.entries[i] = entry; else S.entries.push(entry);
    flash(entry.id);
    const cat = S.categories.find((c) => c.id === d.catId);
    if (cat && !d.custom && !entry.tripId) cat.lastSplit = d.split; // a trip's group split isn't how you usually split back home
    if (!d.id) S.settings.lastMode = d.mode; // fixing an old entry is not how you pay now
    closeSheet();
    buzz();
    let msg = i >= 0 ? (follow ? `Saved · future ${follow.note || catOf(follow.catId).name} changed too` : 'Saved') : `Added ${money(share)} · ${catOf(d.catId).name}${entry.date !== ymd(today0()) ? ` · ${dayLabel(entry.date)}` : ''}`;
    if (cat && cat.budget > 0 && entry.date >= ymd(monthStart(today0()))) {
      const spent = monthCatSpend(cat.id), pct = Math.floor((spent / cat.budget) * 100);
      if (pct >= 100) msg = `${cat.name} is over budget: ${money(spent)} of ${money(cat.budget)}`;
      else if (pct >= 80) msg = `Heads up: ${cat.name} is at ${pct}% of its ${money(cat.budget)} budget`;
    }
    if (!d.id && d.repeat) {
      const caught = runRecurring(); // a backdated repeat fills in the months since, under the same Undo
      const unit = d.repeatFreq === 'weekly' ? 'week' : 'month';
      msg += caught ? ` · repeats ${unit}ly (+${caught} past ${unit}${caught > 1 ? 's' : ''})` : ` · repeats ${unit}ly`;
    }
    commit(snap, msg);
  }

  /* ================= milestones worth a celebration ================= */
  function markCel(key) {
    const t = $('#toast'), same = t._undo && t._undoAt === JSON.stringify(S);
    S.settings.cel = (S.settings.cel || []).concat(key).slice(-60);
    save();
    // an Undo still showing keeps this too, so undoing doesn't bring the same celebration back
    if (t._undo) { const u = JSON.parse(t._undo); u.settings.cel = (u.settings.cel || []).concat(key).slice(-60); t._undo = JSON.stringify(u); }
    if (same) t._undoAt = JSON.stringify(S);
  }
  function checkMilestones() {
    if (logBudget(S.settings, ymd(today0()).slice(0, 7))) save();
    if (sheet || $('#party') || ui.tab !== 'home') return;
    const cel = S.settings.cel || [];
    const t = today0(), td = ymd(t);
    // logging streaks: 7, 14, 30 days and so on, once each time you reach one
    const s = logStreak();
    if ([7, 14, 30, 50, 100, 200, 365].includes(s) && S.entries.some((e) => e.date === td && !e.recurringId)) {
      const key = `streak${s}:${td}`;
      if (!cel.includes(key)) {
        markCel(key);
        celebrate('🔥', `${s}-day streak!`, s === 7 ? 'A full week of logging, every single day' : `You've logged your kharcha every day for ${s} days`);
        return;
      }
    }
    // last month came in under the monthly budget that was in place last month (not one set or changed since)
    const pm = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    const B = (S.settings.budgetLog || {})[ymd(pm).slice(0, 7)] || 0;
    if (B > 0) {
      const ms = monthStart(t);
      const key = `budget:${ymd(pm).slice(0, 7)}`;
      const first = S.entries.reduce((m, e) => (e.date < m ? e.date : m), '9999');
      if (!cel.includes(key) && first <= ymd(addDays(pm, 7))) {
        markCel(key);
        const spent = sumRange(ymd(pm), ymd(ms));
        if (spent <= B) celebrate('🏆', `Under budget in ${MONTH[pm.getMonth()]}!`, `Spent ${moneyR(spent)} of ${money(B)} · ${moneyR(B - spent)} left over`);
      }
    }
  }

  /* ================= "make it a repeat?" ================= */
  // the same bill in 3 different months, with no repeat set up for it yet
  function repeatCandidate() {
    const t = today0(), from = ymd(new Date(t.getFullYear(), t.getMonth() - 3, 1));
    const cel = S.settings.cel || [];
    const ruled = new Set((S.recurring || []).map((r) => `${r.catId}|${r.total}`));
    const m = new Map();
    S.entries.forEach((e) => {
      if (e.date < from || e.recurringId) return;
      const k = `${e.catId}|${e.total}`;
      if (ruled.has(k)) return;
      const x = m.get(k) || { months: new Set(), last: e, n: 0 };
      x.months.add(e.date.slice(0, 7)); x.n++;
      if (e.date > x.last.date) x.last = e;
      m.set(k, x);
    });
    for (const x of m.values()) {
      const key = `rp:${x.last.catId}:${Math.round(x.last.total * 100)}`;
      // a monthly bill shows up about once a month, not every other day
      if (x.months.size >= 3 && x.n <= x.months.size + 1 && !cel.includes(key) && !catOf(x.last.catId).archived) return { e: x.last, key, months: x.months.size };
    }
    return null;
  }
  function repeatPromptCard() {
    const c = repeatCandidate();
    if (!c) return '';
    const cat = catOf(c.e.catId), what = c.e.note || cat.name;
    return `<div class="card rep-prompt"><span class="em" style="--c:${catColor(cat)}">🔁</span><span class="grow"><b>${esc(what)} · <span class="num">${money(c.e.total)}</span> every month?</b><span class="sub" style="display:block;margin:0">It's shown up in ${c.months} different months. Make it a monthly repeat so it adds itself.</span>
      <span class="rp-btns"><button class="btn small accent" data-act="rep-yes" data-id="${c.e.id}" data-k="${c.key}">Make it repeat</button><button class="btn small" data-act="rep-no" data-k="${c.key}">No thanks</button></span></span></div>`;
  }

  /* ================= saving goal actions ================= */
  function saveGoal() {
    const g = sheet.g;
    const target = Math.round(Number(g.targetStr) || 0);
    if (!(target > 0) || target >= 1e8) { toast('Type a target amount'); const i = $('[data-gfield="targetStr"]'); if (i) i.focus(); return; }
    const name = (g.name || '').trim().slice(0, 30) || 'My goal';
    const emoji = firstGrapheme((g.emoji || '').trim()) || '🎯';
    const by = /^\d{4}-\d{2}-\d{2}$/.test(g.by || '') ? g.by : '';
    let goal = g.id && S.goals.find((x) => x.id === g.id);
    if (!goal && S.goals.length >= 30) { toast('You can keep up to 30 goals. Remove one first'); return; }
    const snap = JSON.stringify(S);
    if (goal) Object.assign(goal, { name, emoji, target });
    else { goal = { id: uid(), emoji, name, target, ts: Date.now(), log: [] }; S.goals.push(goal); }
    if (by) goal.by = by; else delete goal.by;
    if (goalSaved(goal) >= goal.target) { if (!goal.done) goal.done = Date.now(); } else delete goal.done;
    sheet.g = { id: goal.id, addStr: '' };
    commit(snap, g.id ? 'Goal updated' : `Goal created: ${emoji} ${name}`);
  }
  function goalMove(sign) {
    const g = sheet.g, goal = S.goals.find((x) => x.id === g.id);
    if (!goal) return;
    const amt = rm(Number(g.addStr) || 0), saved = goalSaved(goal);
    if (!(amt > 0) || amt >= 1e8) { toast('Type an amount first'); const i = $('#kh-goal-amt'); if (i) i.focus(); return; }
    if (sign < 0 && amt > saved) { toast(saved > 0 ? `Only ${money(saved)} is in this goal` : 'Nothing to take out yet'); return; }
    const snap = JSON.stringify(S);
    goal.log.push({ ts: Date.now(), date: ymd(today0()), amt: r2(sign * amt) });
    const after = r2(saved + sign * amt);
    const reached = !goal.done && saved < goal.target && after >= goal.target;
    if (reached) goal.done = Date.now();
    if (after < goal.target) delete goal.done;
    g.addStr = '';
    buzz(15);
    commit(snap, sign > 0 ? `Added ${money(amt)} to ${goal.name}` : `Took ${money(amt)} out of ${goal.name}`);
    if (reached) celebrate(goal.emoji, `${goal.name}: goal reached!`, `You saved ${money(goal.target)}. Well done 🙌`);
  }

  /* ================= celebration ================= */
  function celebrate(emoji, title, sub) {
    if ($('#party')) $('#party').remove();
    buzz([20, 60, 30]);
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = ['var(--accent)', '#F2C14E', '#3FA34D', '#3B82F6', '#E0457B', '#8B5CF6'];
    let bits = '';
    if (!still) {
      for (let i = 0; i < 80; i++) {
        const w = 6 + Math.random() * 6;
        bits += `<i style="left:${(Math.random() * 100).toFixed(1)}%;--dx:${Math.round((Math.random() * 2 - 1) * 140)}px;--r:${Math.round(Math.random() * 900 - 450)}deg;width:${w.toFixed(1)}px;height:${(w * 0.45).toFixed(1)}px;background:${colors[i % colors.length]};animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;animation-delay:${(Math.random() * 0.5).toFixed(2)}s"></i>`;
      }
    }
    const el = document.createElement('div');
    el.id = 'party';
    el.setAttribute('role', 'status');
    el.innerHTML = `${bits}<div class="party-card"><div class="party-e">${esc(emoji || '🎉')}</div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}<small>Tap to close</small></div>`;
    document.body.appendChild(el);
    let gone = false;
    const done = () => { if (gone) return; gone = true; el.classList.add('out'); setTimeout(() => el.remove(), 320); };
    el.addEventListener('click', done);
    setTimeout(done, 4200);
  }

  function flash(id) { ui.flashId = id; setTimeout(() => { if (ui.flashId === id) ui.flashId = null; }, 1600); }
  const buzz = (ms = 12) => { try { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no haptics */ } };
  function deleteEntry(id) {
    const e = S.entries.find((x) => x.id === id);
    if (!e) return;
    const snap = JSON.stringify(S);
    S.entries = S.entries.filter((x) => x.id !== id);
    buzz(18);
    commit(snap, `Deleted ${money(e.share)} · ${catOf(e.catId).name}`);
  }
  function duplicateEntry(id) {
    const src = S.entries.find((x) => x.id === id);
    if (!src) return;
    const snap = JSON.stringify(S);
    const copy = { ...src, id: uid(), ts: Date.now(), date: ymd(today0()), settled: false };
    delete copy.recurringId;
    if (copy.tripId && copy.tripId !== activeTripId()) delete copy.tripId;
    S.entries.push(copy);
    flash(copy.id);
    const who = copy.owedBy ? displayName(personKey(copy), copy.owedBy) : 'them';
    commit(snap, `Duplicated ${money(src.share)} · ${catOf(src.catId).name}${copy.paidAll || copy.iOwe ? ` · new balance with ${who}` : ' for today'}`);
  }

  /* ================= monthly recap image ================= */
  async function shareRecap() {
    const p = period('month', ui.statsOffset);
    const entries = inRange(p.from, p.to);
    const total = r2(entries.reduce((a, e) => a + e.share, 0));
    const prev = period('month', ui.statsOffset - 1);
    const prevTo = p.current ? ymd(addDays(prev.start, Math.min(p.elapsed, prev.days))) : prev.to;
    const prevTot = sumRange(prev.from, prevTo);
    let compare = null;
    if (prevTot && total && firstDay() <= prev.from) {
      const pct = Math.round(((total - prevTot) / prevTot) * 100);
      compare = `${pct > 0 ? '↑' : pct < 0 ? '↓' : '='} ${Math.abs(pct)}% vs ${MONTH[prev.start.getMonth()]}${p.current ? ' (same days)' : ''}`;
    }
    const byDay = new Map(), byCat = new Map();
    entries.forEach((e) => {
      byDay.set(e.date, (byDay.get(e.date) || 0) + e.share);
      byCat.set(e.catId, (byCat.get(e.catId) || 0) + e.share);
    });
    const [bigDay, bigAmt] = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    const stats = [
      { label: 'Entries', value: String(entries.length) },
      { label: 'Avg a day', value: moneyR(total / daysLogged(S.entries, p.start, p.elapsed)) },
    ];
    if (bigDay) stats.push({ label: 'Biggest day', value: `${shortDate(parseYmd(bigDay))} · ${moneyR(bigAmt)}` });
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, v]) => {
      const c = catOf(id);
      return { emoji: c.emoji, name: c.name, amount: moneyR(v), pct: total ? Math.round((v / total) * 100) : 0 };
    });
    const dark = document.documentElement.dataset.theme === 'dark'
      || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    toast('Making your recap…');
    try {
      const blob = await window.KharchaRecap.image({ month: p.label, total: moneyR(total), compare, stats, cats, theme: dark ? 'dark' : 'light', accent: ACCENTS[S.settings.accent] || ACCENTS.orange });
      const name = `kharcha-${p.from.slice(0, 7)}.png`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `My ${p.label} kharcha` });
          $('#toast').hidden = true;
        } catch (err) {
          if (err && err.name === 'AbortError') $('#toast').hidden = true; // you closed the share sheet
          else { download(name, blob, 'image/png'); toast('Recap image downloaded'); }
        }
      } else {
        download(name, blob, 'image/png');
        toast('Recap image downloaded');
      }
    } catch (e) { toast('Could not make the recap image'); }
  }

  /* ================= toast + undo ================= */
  let toastTimer = null;
  // the iPhone keyboard covers the bottom of the screen without resizing it: lift messages above it
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const kb = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`);
    vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb);
  }
  function toast(msg, undoSnap, action) {
    const el = $('#toast');
    // a plain message (like 'Type an amount first') keeps an Undo that still applies: nothing has changed since it was offered
    if (!undoSnap && !action && el._undo && !el.hidden && el._undoAt === JSON.stringify(S)) undoSnap = el._undo;
    const btn = undoSnap ? '<button data-act="undo">Undo</button>'
      : action ? `<button data-act="${action.act}">${esc(action.label)}</button>` : '';
    el.innerHTML = `<span>${esc(msg)}</span>${btn}`;
    el._undo = undoSnap || null;
    el._undoAt = undoSnap ? JSON.stringify(S) : null;
    el.hidden = false;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; el._undo = null; reloadIfIdle(); }, undoSnap || action ? 5000 : 2600);
  }
  // a new version took over while something was open: reload into it once nothing is open, being typed in or offering Undo
  let updateReady = false;
  function reloadIfIdle() {
    const a = document.activeElement;
    if (!updateReady || sheet || voiceEl || listening || (a && a.matches && a.matches('input, textarea, select')) || !$('#toast').hidden) return;
    updateReady = false;
    location.reload();
  }
  function commit(snap, msg) {
    // an edit, delete or settle that leaves someone's part payments covering all they owe squares them off
    const paidBy = new Map((S.payments || []).map((p) => [payKey(p), p.who]));
    const even = reconcile(S).filter((k) => !k.startsWith('?')).map((k) => displayName(k, paidBy.get(k) || k));
    if (even.length && msg) msg += ` · even with ${even.join(', ')} now`;
    const ok = save(); render(); renderSheetKeep();
    if (ok || rawAtRisk === null) toast(ok ? msg : 'Could not save — phone storage may be full', snap);
  }
  // a later change (or a new entry being typed) makes the last Undo unsafe, so drop it
  function dropUndo() {
    const el = $('#toast');
    if (el._undo) { el.hidden = true; el._undo = null; }
  }
  function renderSheetKeep() { if (sheet) { sheet.keepScroll = true; renderSheet(); } }
  function undo() {
    const el = $('#toast');
    if (!el._undo) return;
    if (el._undo === eraseKeep) eraseKeep = null;
    const snap = el._undo;
    S = JSON.parse(snap);
    el.hidden = true; el._undo = null; // before saving, so a 'Could not save' message stays on screen
    save(snap); applyTheme(); render(); renderSheetKeep();
    if ($('#party')) $('#party').click(); // the goal you just undid is no longer reached
  }

  /* ================= WhatsApp reminder ================= */
  function remindText(k) {
    const all = sorted(pending().filter((e) => personKey(e) === k)).reverse();
    const items = all.filter((e) => e.paidAll);
    if (!items.length) return null;
    const name = k.startsWith('?') ? '' : displayName(k, items[0].owedBy.trim());
    const owe = r2(all.filter((e) => e.iOwe).reduce((a, e) => a + e.owedAmt, 0));
    const b = balances(S.entries, S.payments).get(k), paid = b ? b.paid : 0; // part payments already made
    const tot = r2(items.reduce((a, e) => a + e.owedAmt, 0) - owe - paid);
    if (tot <= 0) return null;
    const lines = items.map((e) => {
      const what = e.note || catOf(e.catId).name;
      const when = dayLabel(e.date);
      return `• ${what} (${when === 'Today' || when === 'Yesterday' ? when.toLowerCase() : when}): ${money(e.owedAmt)}`;
    });
    const upi = (S.settings.upi || '').trim();
    return [
      `Hey${name ? ' ' + name : ''}! Quick reminder about the money from our split${items.length > 1 ? 's' : ''}:`,
      ...lines,
      owe ? `• Minus what I owe you: −${money(owe)}` : '',
      paid > 0 ? `• Minus what you've already paid: −${money(paid)}` : paid < 0 ? `• Plus what I've already paid you: +${money(-paid)}` : '',
      items.length > 1 || owe || paid ? `${paid > 0 ? 'Left to pay' : 'Total'}: ${money(tot)}` : '',
      upi ? `UPI me at ${upi} whenever you can 🙂` : 'Send it on UPI whenever you can 🙂',
    ].filter(Boolean).join('\n');
  }

  /* ================= daily reminder (calendar alarm, works on every phone) ================= */
  function reminderIcs() {
    const [hh, mm] = (S.settings.remindAt || '22:00').split(':');
    const t = today0();
    const day = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const url = location.origin + location.pathname;
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kharcha//Daily reminder//EN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT', `UID:kharcha-daily-${Date.now()}@kharcha`, `DTSTAMP:${stamp}`,
      `DTSTART:${day}T${hh}${mm}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      "SUMMARY:Log today's kharcha", `DESCRIPTION:Takes 10 seconds: ${url}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', "DESCRIPTION:Log today's kharcha", 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
  }

  /* ================= data ================= */
  // backups go through the share sheet when the phone has one, so they can land in Drive, Files or WhatsApp
  async function backupNow() {
    const name = `kharcha-backup-${ymd(today0())}.json`;
    // the file itself records this backup, so restoring it doesn't ask for a backup of what it just brought back
    const text = JSON.stringify({ ...S, settings: { ...S.settings, lastBackup: Date.now(), lastBackupCount: S.entries.length } }, null, 1);
    const done = (msg) => {
      S.settings.lastBackup = Date.now(); S.settings.lastBackupCount = S.entries.length; save();
      if (ui.tab === 'settings') render();
      toast(msg);
    };
    const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Kharcha backup' }); done('Backup saved'); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    download(name, text, 'application/json');
    done('Backup downloaded');
  }
  // calendar days since the last backup, so last night's backup reads 'yesterday', not 'today'
  const backupDays = () => { const b = new Date(S.settings.lastBackup); return dayDiff(today0(), new Date(b.getFullYear(), b.getMonth(), b.getDate())); };
  // every couple of weeks, if there are new entries, offer a one-tap backup
  let backupNudged = false;
  function maybeBackupNudge() {
    if (backupNudged || sheet || ui.tab !== 'home' || $('#party')) return;
    const st = S.settings, n = S.entries.length, since = n - (st.lastBackupCount || 0);
    if (n < 10 || since <= 0) return;
    if (st.lastBackup && Date.now() - st.lastBackup < 14 * 864e5) return;
    const t = $('#toast');
    if (t && !t.hidden) return;
    backupNudged = true;
    toast(st.lastBackup ? `Last backup ${backupDays()} days ago · ${since} new ${since === 1 ? 'entry' : 'entries'}` : `Your ${n} entries live only on this phone`, null, { label: 'Back up', act: 'backup' });
  }

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  // entries and part payments in the range (all of them with no range) as a CSV file; says what went in
  function exportCsv(range, name) {
    const inside = (d) => !range || (d >= range.from && d < range.to);
    const n = S.entries.filter((e) => inside(e.date)).length, np = (range ? paysIn(range.from, range.to) : paysIn()).length;
    if (!n && !np) { toast('Nothing to export yet'); return; }
    download(name || csvName(ymd(today0())), toCsv(S, range), 'text/csv;charset=utf-8');
    const pays = np === 1 ? '1 payment' : `${np} payments`;
    toast(`Exported ${!n ? pays : `${n === 1 ? '1 entry' : `${n} entries`}${np ? ` and ${pays}` : ''}`} as CSV`);
  }

  /* ================= theme ================= */
  const ACCENTS = { orange: '#E4572E', green: '#1F9D62', blue: '#2F6FED', purple: '#7C4DDB', pink: '#D6407A' };
  function applyTheme() {
    CUR = CURRENCIES[S.settings.currency] || CURRENCIES.INR;
    window.KharchaCur = CUR;
    document.documentElement.style.setProperty('--accent', ACCENTS[S.settings.accent] || ACCENTS.orange);
    const t = S.settings.theme || 'auto';
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    // Auto: the light and dark tags in index.html follow the phone; a picked Light or Dark sets both to that background
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      if (!m.dataset.auto) m.dataset.auto = /dark/.test(m.media) ? '#131311' : '#F6F4EF';
      m.setAttribute('content', t === 'auto' ? m.dataset.auto : bg);
    });
  }

  /* ================= navigation ================= */
  let pendingTab = null;
  function goTab(tab) {
    // leaving Settings by a tab: step back off its history entry first, so no dead Back steps are left behind
    if (ui.tab === 'settings' && history.state && history.state.kh === 'settings') { pendingTab = tab; history.back(); return; }
    // Stats is one step away from Home, so the phone's Back comes home instead of leaving the app
    if (tab === 'stats' && ui.tab !== 'stats' && !(history.state && history.state.kh === 'tab')) history.pushState({ kh: 'tab' }, '');
    if (tab === 'home' && history.state && history.state.kh === 'tab') { ignorePop = true; history.back(); }
    ui.tab = tab; eraseArmed = false; ui.enter = true;
    render(); window.scrollTo(0, 0);
  }
  function openSettings() {
    ui.prevTab = ui.tab; ui.tab = 'settings'; eraseArmed = false; ui.enter = true;
    history.pushState({ kh: 'settings', prev: ui.prevTab }, '');
    render(); window.scrollTo(0, 0);
  }
  // after a reload: the screen each history step stands for (Settings remembers what it was opened from)
  function tabFromHistory() {
    const h = history.state || {};
    if (h.kh === 'tab') ui.tab = 'stats';
    else if (h.kh === 'settings') { ui.prevTab = h.prev === 'stats' ? 'stats' : 'home'; ui.tab = 'settings'; }
  }
  let bootSkip = false;
  window.addEventListener('popstate', () => {
    // reloaded with a sheet or the voice card open: keep stepping back off their now-empty steps
    if (bootSkip) {
      const k = history.state && history.state.kh;
      if (k === 'sheet' || k === 'voice') { history.back(); return; }
      bootSkip = false; ui.tab = 'home'; tabFromHistory(); render(); window.scrollTo(0, 0); return;
    }
    if (ignorePop) { ignorePop = false; return; }
    if (pendingTab) { const t = pendingTab; pendingTab = null; ui.tab = ui.prevTab; goTab(t); return; }
    // the voice card is on top: Back closes just that and keeps the screen under it
    if (voiceEl) { closeVoice(); if (sheet || ui.tab === 'stats') history.pushState({ kh: sheet ? 'sheet' : 'tab' }, ''); return; }
    if (sheet && sheet.backTo) { backToSearch(sheet.backTo); history.pushState({ kh: 'sheet' }, ''); return; }
    if (sheet) { hideSheet(); return; }
    // back off Settings onto whatever its step sits on: Stats has its own step, Home doesn't
    if (ui.tab === 'settings') { ui.tab = history.state && history.state.kh === 'tab' ? 'stats' : 'home'; eraseArmed = false; render(); window.scrollTo(0, 0); return; }
    if (ui.tab === 'stats') { ui.tab = 'home'; ui.enter = true; render(); window.scrollTo(0, 0); }
  });

  /* ================= events ================= */
  // one-tap adds (favourites, Add again) ignore the second tap of a quick double tap on the same chip
  let lastOneTap = 0, lastOneKey = '';
  const tappedTwice = (key) => { const now = Date.now(), twice = key === lastOneKey && now - lastOneTap < 700; if (!twice) { lastOneTap = now; lastOneKey = key; } return twice; };
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    const d = sheet && sheet.d;
    // taps on a sheet that is already closing do nothing
    if (b.closest('#sheet') && !sheet) return;
    if (b.closest('#sheet') && performance.now() - sheetMovedAt < 300) return;
    switch (act) {
      case 'tab': goTab(b.dataset.tab); break;
      case 'add': if (b.id === 'fab' && fabHeld) { fabHeld = false; break; } openAdd(null, b.dataset.date); break;
      case 'pick-date': pickDate(); break;
      case 'voice': startVoice(); break;
      case 'voice-done': {
        const l = listening;
        if (!l) break;
        l.stop(); // hands over what was heard; if nothing was, don't wait on Safari
        setTimeout(() => { if (listening === l) { listening = null; voiceUI('type', "Didn't hear anything"); } }, 1500);
        break;
      }
      case 'voice-type': voiceSkip = true; stopVoice(); voiceUI('type'); break;
      case 'voice-retry': startVoice(); break;
      case 'voice-say': { const i = $('#kh-say'); handleSaid(i ? i.value : ''); break; }
      case 'voice-close': closeVoice(); break;
      case 'cat-open': {
        const p = ui.statsMode === 'trips' ? period('month', 0) : period(ui.statsMode, ui.statsOffset);
        dropUndo(); sheet = { type: 'cat', catId: b.dataset.id, p: { from: p.from, to: p.to, label: p.label } }; showSheet(); break;
      }
      case 'review-open': dropUndo(); sheet = { type: 'review', year: Number(b.dataset.y) || today0().getFullYear() }; showSheet(); break;
      case 'rev-year': sheet.year = Math.min(today0().getFullYear(), sheet.year + Number(b.dataset.d)); renderSheet(); break;
      case 'rev-share': shareReview(); break;
      case 'rev-month': {
        const t = today0();
        // opened from Home: the review's history step becomes the Stats one, so Back still comes Home
        const fromHome = ui.tab !== 'stats' && history.state && history.state.kh === 'sheet';
        ui.tab = 'stats'; ui.statsMode = 'month'; ui.heatYear = false;
        ui.statsOffset = Math.min(0, (Number(b.dataset.y) - t.getFullYear()) * 12 + Number(b.dataset.m) - t.getMonth());
        if (fromHome) { hideSheet(); history.replaceState({ kh: 'tab' }, ''); } else closeSheet();
        ui.enter = true; render(); window.scrollTo(0, 0); break;
      }
      case 'heat-view': ui.heatYear = b.dataset.v === 'y'; render(); break;
      case 'heat-month': {
        const t = today0(), yr = period('month', ui.statsOffset).start.getFullYear();
        ui.statsOffset = Math.min(0, (yr - t.getFullYear()) * 12 + Number(b.dataset.m) - t.getMonth());
        ui.heatYear = false; ui.enter = true; render(); break;
      }
      case 'paste': pasteAmount(); break;
      case 'set-date': d.date = b.dataset.date; sheet.keepScroll = true; renderSheet(); break;
      case 'home-date': { const i = $('#kh-home-date'); try { i.showPicker(); } catch (e) { i.focus(); i.click(); } break; }
      case 'settings': openSettings(); break;
      case 'back': history.state && history.state.kh === 'settings' ? history.back() : goTab(ui.prevTab); break;
      case 'jump-lastweek': ui.statsMode = 'week'; ui.statsOffset = -1; ui.drillFrom = null; goTab('stats'); break;
      case 'jump': ui.statsMode = b.dataset.mode; ui.statsOffset = 0; ui.drillFrom = null; goTab('stats'); break;
      case 'collect': sheet = { type: 'collect' }; showSheet(); break;
      case 'search': { hayCache = null; sheet = { type: 'search', q: '' }; showSheet(); const i = $('#kh-search'); if (i) i.focus(); break; }
      case 'edit': {
        const e = S.entries.find((x) => x.id === b.dataset.id);
        if (!e) break;
        // opened from Search, Balances or a category: closing or Back returns to that list
        const backTo = sheet && ['search', 'collect', 'cat'].includes(sheet.type) ? { ...sheet, scroll: ($('#sheet .sh-body') || {}).scrollTop || 0 } : null;
        openAdd(e);
        if (backTo && sheet) sheet.backTo = backTo;
        break;
      }
      case 'close': closeSheet(); break;
      case 'key': pressKey(b.dataset.k); break;
      case 'next': goNext(); break;
      case 'step': d.step = Number(b.dataset.step); renderSheet(); break;
      case 'pick': {
        const changed = d.catId !== b.dataset.id || d.catGuess; // a guessed category still brings its usual split
        d.catId = b.dataset.id; d.catGuess = false;
        if (!d.id && !d.recId && changed && !d.splitTouched && !d.custom) d.split = usualSplit(d.catId);
        if (changed && !d.recId) catMode(d);
        d.step = 3; renderSheet(); break;
      }
      case 'split': d.custom = null; d.askSplit = false; d.split = Number(b.dataset.n); d.splitTouched = true; sheet.keepScroll = true; renderSheet(); break;
      case 'fav-del': {
        const snap = JSON.stringify(S);
        const f = (S.favs || []).find((x) => x.id === b.dataset.id);
        S.favs = (S.favs || []).filter((x) => x.id !== b.dataset.id);
        commit(snap, `Removed ${f ? f.name : 'favourite'}`); break;
      }
      case 'fav-toggle': d.fav = !(d.fav === undefined ? isFav(d) : d.fav); sheet.keepScroll = true; renderSheet(); break;
      case 'fav-add': if (tappedTwice(`f${favKey((favList().find((x) => x.id === b.dataset.id) || {}).name)}`)) break; addFromFav(b.dataset.id, sheet && sheet.d ? sheet.d.date : null); break;
      case 'cat-switch': d.catId = b.dataset.id; d.catGuess = false; if (!d.id && !d.recId && !d.splitTouched && !d.custom) d.split = usualSplit(d.catId); if (!d.recId) catMode(d); sheet.keepScroll = true; renderSheet(); toast(`Switched to ${catOf(d.catId).name}`); break;
      case 'use-note': {
        d.note = b.dataset.note;
        const i = $('[data-field="note"]');
        if (i) i.value = d.note;
        sheet.keepScroll = true; renderSheet(); break;
      }
      case 'mode': d.mode = b.dataset.mode; d.modeTouched = true; sheet.keepScroll = true; renderSheet(); break;
      case 'trip-pick': d.tripId = d.tripId === b.dataset.id ? null : b.dataset.id; sheet.keepScroll = true; renderSheet(); break;
      case 'trip-new': d.newTrip = true; sheet.keepScroll = true; renderSheet(); { const i = $('#kh-trip-name'); if (i) i.focus(); } break;
      case 'trip-create': {
        const i = $('#kh-trip-name');
        const name = i ? i.value.trim().slice(0, 30) : '';
        if (name) { d.tripId = tripNamed(name).id; save(); render(); } // the Trips list behind shows it at once
        d.newTrip = false; sheet.keepScroll = true; renderSheet(); break;
      }
      case 'trip-open': ui.tripId = b.dataset.id; render(); window.scrollTo(0, 0); break;
      case 'trip-back': ui.tripId = null; render(); window.scrollTo(0, 0); break;
      case 'trip-close': { const t = tripOf(b.dataset.id); if (t) { const snap = JSON.stringify(S); if (t.closed) delete t.closed; else t.closed = true; commit(snap, t.closed ? `Closed ${t.name}` : `Reopened ${t.name}`); } break; }
      case 'trip-del': {
        const t = tripOf(b.dataset.id); if (!t) break;
        const snap = JSON.stringify(S);
        S.trips = S.trips.filter((x) => x.id !== t.id);
        S.entries.forEach((e) => { if (e.tripId === t.id) delete e.tripId; });
        (S.payments || []).forEach((p) => { if (p.trip === t.id) delete p.trip; }); // part payments toward it stay with the person
        commit(snap, `Deleted trip ${t.name} · its entries stay`); break; // keep ui.tripId so Undo lands back on the trip page
      }
      case 'repeat-toggle': d.repeat = !d.repeat; sheet.keepScroll = true; renderSheet(); break;
      case 'rep-yes': {
        const e = S.entries.find((x) => x.id === b.dataset.id);
        if (!e) break;
        const snap = JSON.stringify(S);
        const day = parseYmd(e.date).getDate();
        const rule = { id: uid(), catId: e.catId, total: e.total, split: e.split, share: e.share, mode: e.mode, note: e.note, paidAll: e.paidAll, iOwe: e.iOwe, owedBy: e.owedBy, day, next: nextMonthly(e.date, day) };
        if (e.custom) rule.custom = e.custom;
        if (e.parts) rule.parts = e.parts.slice();
        e.recurringId = rule.id;
        S.recurring = (S.recurring || []).concat(rule);
        S.settings.cel = (S.settings.cel || []).concat(b.dataset.k).slice(-60);
        const caught = runRecurring(); // fill in any months already missed, under the same Undo
        commit(snap, `${e.note || catOf(e.catId).name} now repeats on the ${monthDay(day)} of every month${caught ? ` (+${caught} missed month${caught > 1 ? 's' : ''})` : ''}`); break;
      }
      case 'rep-no': {
        const snap = JSON.stringify(S);
        S.settings.cel = (S.settings.cel || []).concat(b.dataset.k).slice(-60);
        commit(snap, "Okay, won't ask about that one again"); break;
      }
      case 'repeat-freq': d.repeatFreq = b.dataset.f; sheet.keepScroll = true; renderSheet(); break;
      case 'rec-edit': { const r = recOf(b.dataset.id); if (r) openRepeat(r); break; }
      case 'rec-freq': d.repFreq = b.dataset.f; sheet.keepScroll = true; renderSheet(); break;
      case 'rec-wday': d.repWday = Number(b.dataset.w); sheet.keepScroll = true; renderSheet(); break;
      case 'rec-day': d.repDay = Math.min(31, Math.max(1, d.repDay + Number(b.dataset.n))); sheet.keepScroll = true; renderSheet(); break;
      case 'rec-follow': d.alsoRep = !d.alsoRep; sheet.keepScroll = true; renderSheet(); break;
      case 'payer': d.payer = b.dataset.p; sheet.keepScroll = true; renderSheet(); if (d.payer !== 'each') { const i = $('[data-field="owedBy"]'); if (i && !d.owedBy) i.focus(); } break;
      case 'custom': d.askSplit = false; if (!d.custom) { d.custom = 'exact'; d.split = Math.max(2, d.split); } sheet.keepScroll = true; renderSheet(); if (d.custom === 'exact' && !d.exactStr) { const i = $('[data-field="exactStr"]'); if (i) i.focus(); } break;
      case 'cmode': d.custom = b.dataset.mode;
        // ÷5 becomes 1 : 4
        if (d.custom === 'shares' && d.partsMe === 1 && d.partsOthers === 1 && d.split > 2) d.partsOthers = d.split - 1;
        sheet.keepScroll = true;
        renderSheet();
        break;
      case 'parts': {
        const k = b.dataset.who === 'me' ? 'partsMe' : 'partsOthers';
        d[k] = Math.min(k === 'partsMe' ? 20 : 50, Math.max(1, (Number(d[k]) || 1) + (Number(b.dataset.n) || 0)));
        sheet.keepScroll = true; renderSheet(); break;
      }
      case 'save': if (d.recId) saveRepeat(); else saveDraft(); break;
      case 'delete': {
        const snap = JSON.stringify(S);
        S.entries = S.entries.filter((e) => e.id !== d.id);
        closeSheet(); commit(snap, 'Entry deleted'); break;
      }
      case 'settle': {
        // that entry only: the other open ones stay, and part payments only it could have been for are used up by it
        const snap = JSON.stringify(S);
        const e = S.entries.find((x) => x.id === b.dataset.id);
        const r = e && settleEntry(S, e.id);
        if (!r || !r.ok) break;
        reconcile(S); // what he paid now covering the rest exactly evens them out
        const x = balances(S.entries, S.payments).get(r.k), left = x ? x.net : 0;
        const name = r.k.startsWith('?') ? '' : displayName(r.k, '');
        const what = e.note || catOf(e.catId).name;
        const used = r.absorbed ? ` (${money(Math.abs(r.absorbed))} of it ${r.absorbed > 0 ? 'already paid back' : 'already paid'})` : '';
        const rest = left > 0 ? `${name || 'They'} still owe${name ? 's' : ''} you ${money(left)}` : left < 0 ? `you owe ${name || 'them'} ${money(-left)}` : `all square${name ? ` with ${name}` : ''}`;
        commit(snap, `${what} settled${used} · ${rest}`); break;
      }
      case 'settle-all': {
        const k = b.dataset.k;
        if (!k) break;
        const snap = JSON.stringify(S);
        const amt = settleUp(S, k); // the remainder, after any part payments
        commit(snap, amt ? `Settled ${money(Math.abs(amt))}` : 'Settled up · it evened out'); break;
      }
      case 'pay': {
        const trip = b.dataset.trip || null;
        if (trip ? !tripRoom(S, trip, b.dataset.k).max : !(balances(S.entries, S.payments).get(b.dataset.k) || {}).net) break;
        const backTo = sheet && sheet.type === 'collect' ? { ...sheet, scroll: ($('#sheet .sh-body') || {}).scrollTop || 0 } : null;
        sheet = { type: 'pay', k: b.dataset.k, trip, d: { amountStr: '', step: 1 }, backTo };
        showSheet();
        sheetMovedAt = performance.now();
        break;
      }
      case 'pay-save': savePay(); break;
      case 'rename': {
        const k = b.dataset.k;
        if (!k || !balances(S.entries, S.payments).has(k)) break;
        const backTo = sheet && sheet.type === 'collect' ? { ...sheet, scroll: ($('#sheet .sh-body') || {}).scrollTop || 0 } : null;
        sheet = { type: 'rename', k, name: k.startsWith('?') ? '' : displayName(k, ''), backTo };
        showSheet();
        sheetMovedAt = performance.now();
        const i = $('#kh-rename');
        if (i) { i.focus(); i.select(); }
        break;
      }
      case 'rename-save': saveRename(); break;
      case 'pay-del': {
        const x = (S.payments || []).find((p) => p.id === b.dataset.id);
        if (!x) break;
        const snap = JSON.stringify(S);
        S.payments = S.payments.filter((p) => p !== x);
        const who = x.who ? displayName(payKey(x), x.who) : '';
        commit(snap, x.amt > 0 ? `Removed ${who ? `${who}'s` : 'a'} part payment of ${money(x.amt)}` : `Removed your part payment of ${money(-x.amt)}${who ? ` to ${who}` : ''}`); break;
      }
      case 'repeat': {
        const src = S.entries.find((x) => x.id === b.dataset.id);
        if (!src || tappedTwice(`r${src.catId}|${src.total}|${src.share}`)) break; // the chip points at the newest copy once re-rendered, so key on what it adds
        const snap = JSON.stringify(S);
        const copy = { ...src, id: uid(), ts: Date.now(), date: ymd(today0()), note: '', settled: false };
        delete copy.recurringId;
        if (copy.tripId && copy.tripId !== activeTripId()) delete copy.tripId;
        S.entries.push(copy);
        flash(copy.id);
        const who = copy.owedBy ? displayName(personKey(copy), copy.owedBy) : 'them';
        commit(snap, `Added ${money(src.share)} · ${catOf(src.catId).name}${copy.paidAll || copy.iOwe ? ` · new balance with ${who}` : ''}${tripNote(copy)}`); break;
      }
      case 'remind': {
        const text = remindText(b.dataset.k);
        if (text) window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
        break;
      }
      case 'recap': shareRecap(); break;
      case 'range-quick': ui.range = rangeQuick(b.dataset.k); render(); break;
      case 'range-csv': {
        const p = period('range', 0);
        exportCsv({ from: p.from, to: p.to }, csvName(p.from, ymd(addDays(p.end, -1))));
        break;
      }
      case 'goal-new':
        dropUndo();
        sheet = { type: 'goal', g: { edit: true, emoji: '🎯', name: '', targetStr: '', by: '' } };
        showSheet(); { const i = $('#kh-goal-name'); if (i) i.focus(); }
        break;
      case 'goal-open': dropUndo(); sheet = { type: 'goal', g: { id: b.dataset.id, addStr: '' } }; showSheet(); break;
      case 'goal-idea': sheet.g.emoji = b.dataset.e; sheet.g.name = b.dataset.n; sheet.keepScroll = true; renderSheet(); break;
      case 'goal-edit': {
        const goal = S.goals.find((x) => x.id === sheet.g.id);
        if (goal) { sheet.g = { id: goal.id, edit: true, emoji: goal.emoji, name: goal.name, targetStr: String(goal.target), by: goal.by || '' }; renderSheet(); }
        break;
      }
      case 'goal-save': saveGoal(); break;
      case 'goal-chip': sheet.g.addStr = String(rm((Number(sheet.g.addStr) || 0) + Number(b.dataset.n))); sheet.keepScroll = true; renderSheet(); break;
      case 'goal-add': goalMove(1); break;
      case 'goal-take': goalMove(-1); break;
      case 'goal-del': {
        const g = sheet.g;
        if (!g.armed) {
          g.armed = true; sheet.keepScroll = true; renderSheet();
          setTimeout(() => { if (sheet && sheet.g === g && g.armed) { g.armed = false; sheet.keepScroll = true; renderSheet(); } }, 4000);
          break;
        }
        const snap = JSON.stringify(S);
        const goal = S.goals.find((x) => x.id === g.id);
        S.goals = S.goals.filter((x) => x.id !== g.id);
        closeSheet(); commit(snap, `Deleted goal ${goal ? goal.name : ''}`); break;
      }
      case 'reminder':
        download('kharcha-daily-reminder.ics', reminderIcs(), 'text/calendar;charset=utf-8');
        toast('Open the file and tap Add to put it in your calendar');
        break;
      case 'undo': undo(); break;
      case 'restore-draft':
        $('#toast').hidden = true;
        if (lastDraft && !sheet) { sheet = { type: 'add', d: lastDraft }; lastDraft = null; showSheet(); }
        // tapped after already opening a new, still empty entry: bring the draft back into it
        else if (lastDraft && sheet && sheet.type === 'add' && !sheet.d.id && !sheet.d.recId && !sheet.d.amountStr) { sheet.d = lastDraft; lastDraft = null; renderSheet(); }
        break;
      case 'goto-month': ui.statsOffset = Number(b.dataset.o); ui.enter = true; render(); window.scrollTo(0, 0); break;
      case 'smode': ui.enter = true; ui.statsMode = b.dataset.mode; ui.statsOffset = 0; ui.drillFrom = null; ui.tripId = null; render(); break;
      case 'undrill': if (ui.drillFrom) { ui.statsMode = ui.drillFrom.mode; ui.statsOffset = ui.drillFrom.offset; ui.drillFrom = null; render(); } break;
      case 'sprev': ui.statsOffset--; render(); break;
      case 'snext': if (ui.statsOffset < 0) { ui.statsOffset++; render(); } break;
      case 'drill': ui.drillFrom = { mode: ui.statsMode, offset: ui.statsOffset }; ui.statsMode = 'day'; ui.statsOffset = dayDiff(parseYmd(b.dataset.date), today0()); render(); window.scrollTo(0, 0); break;
      case 'accent': dropUndo(); S.settings.accent = b.dataset.accent; save(); applyTheme(); render(); break;
      case 'theme': dropUndo(); S.settings.theme = b.dataset.theme; save(); applyTheme(); render(); break;
      case 'cat-add': {
        dropUndo();
        const c = { id: uid(), emoji: '🏷️', name: 'New category', lastSplit: 1 };
        S.categories.push(c); save(); render();
        const i = $(`[data-cat-name="${c.id}"]`); if (i) { i.focus(); i.select(); }
        break;
      }
      case 'rec-del': {
        const snap = JSON.stringify(S);
        const r = (S.recurring || []).find((x) => x.id === b.dataset.id);
        S.recurring = (S.recurring || []).filter((x) => x.id !== b.dataset.id);
        if (sheet && sheet.d && sheet.d.recId === b.dataset.id) { sheet.done = true; closeSheet(); } // stopped from its own edit sheet
        commit(snap, `Stopped repeating ${r ? r.note || catOf(r.catId).name : 'it'}`); break;
      }
      case 'cat-del': {
        const snap = JSON.stringify(S);
        const id = b.dataset.id;
        if (S.categories.filter((c) => !c.archived).length <= 1) { toast('Keep at least one category'); break; }
        const name = catOf(id).name;
        const used = S.entries.some((e) => e.catId === id) || (S.recurring || []).some((r) => r.catId === id);
        if (used) S.categories.find((c) => c.id === id).archived = true;
        else S.categories = S.categories.filter((c) => c.id !== id);
        S.favs = (S.favs || []).filter((f) => f.catId !== id); // its favourites can't be tapped any more, so they go too (Undo brings them back)
        commit(snap, `Removed ${name}`); break;
      }
      case 'cat-restore': {
        const snap = JSON.stringify(S);
        const c = S.categories.find((x) => x.id === b.dataset.id);
        if (!c) break;
        // a live category with the same name (say Food was removed, then made again) takes its entries in, rather than two Foods
        const same = S.categories.find((x) => x !== c && !x.archived && x.name.toLowerCase() === c.name.toLowerCase());
        if (same) {
          S.entries.forEach((e) => { if (e.catId === c.id) e.catId = same.id; });
          (S.recurring || []).forEach((r) => { if (r.catId === c.id) r.catId = same.id; });
          (S.favs || []).forEach((f) => { if (f.catId === c.id) f.catId = same.id; });
          S.categories = S.categories.filter((x) => x !== c);
          commit(snap, `${c.name} entries are back, in ${same.emoji} ${same.name}`); break;
        }
        delete c.archived;
        commit(snap, `${c.name} is back`); break;
      }
      case 'csv': exportCsv(); break;
      case 'backup': $('#toast').hidden = true; backupNow(); break;
      case 'rescue-old': { let raw = null; try { raw = localStorage.getItem(b.dataset.k); } catch (e) { /* storage blocked */ }
        if (raw) { download(`kharcha-older-data-${ymd(new Date(Number(b.dataset.k.slice(KEY.length + 12)) || Date.now()))}.json`, raw, 'application/json'); toast('Older data downloaded as a file'); }
        break; }
      case 'rescue-raw': if (rawAtRisk !== null) download(`kharcha-unreadable-${ymd(today0())}.json`, rawAtRisk, 'application/json'); break;
      case 'erase':
        if (!eraseArmed) { eraseArmed = true; render(); setTimeout(() => { if (eraseArmed) { eraseArmed = false; if (ui.tab === 'settings') render(); } }, 4000); break; }
        { const snap = JSON.stringify(S); const { theme, accent, currency } = S.settings; S = fresh(); Object.assign(S.settings, { theme, accent, currency }); eraseArmed = false; applyTheme(); commit(snap, 'Everything erased');
          // old data set aside because it couldn't be read goes too, so nothing is left behind on the phone,
          // but only once Undo is gone: undoing the erase must bring back everything, these copies included
          eraseKeep = snap;
          setTimeout(() => {
            if (eraseKeep !== snap) return;
            eraseKeep = null;
            try { Object.keys(localStorage).filter((k) => k.startsWith(`${KEY}.unreadable-`)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage blocked */ }
            if (ui.tab === 'settings' && !sheet) render();
          }, 5500); }
        break;
    }
  });

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'kh-search' && sheet && sheet.type === 'search') {
      sheet.q = t.value;
      $('#sr-results').innerHTML = searchResults(sheet.q) + '<div style="height:20px"></div>';
      return;
    }
    if (sheet && sheet.g && t.dataset.gfield) { sheet.g[t.dataset.gfield] = t.value; return; }
    if (t.id === 'kh-rename' && sheet && sheet.type === 'rename') { sheet.name = t.value; updateRename(); return; }
    if (sheet && sheet.d && t.dataset.field && t.dataset.field !== 'date') {
      sheet.d[t.dataset.field] = t.value;
      if (t.dataset.field === 'exactStr' || t.dataset.field === 'owedBy') updateShareUI();
      if (t.dataset.field === 'note') { const h = $('#cat-hint'); if (h) h.innerHTML = catHintHtml(sheet.d); }
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (sheet && sheet.d && t.dataset.field === 'date') {
      const v = t.value && t.value <= ymd(today0()) ? t.value : ymd(today0());
      sheet.d.date = v; sheet.keepScroll = true; renderSheet(); return;
    }
    if (t.dataset.range && ui.range) {
      const td = ymd(today0());
      let v = t.value;
      if (!v) { render(); return; }
      if (v > td) v = td;
      ui.range[t.dataset.range] = v;
      if (ui.range.from > ui.range.to) { if (t.dataset.range === 'from') ui.range.to = v; else ui.range.from = v; }
      render(); return;
    }
    if (t.id === 'kh-home-date' && t.value) { const v = t.value; t.value = ''; openAdd(null, v); return; }
    if (t.dataset.set === 'remindAt') {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t.value)) { S.settings.remindAt = t.value; if (save()) { const [h, m] = t.value.split(':').map(Number); toast(`Reminder time set to ${new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`); } }
      else t.value = S.settings.remindAt || '22:00'; // cleared with the picker's Reset: show the time still in use
      return;
    }
    if (t.dataset.set === 'currency') {
      if (CURRENCIES[t.value]) { S.settings.currency = t.value; const ok = save(); applyTheme(); render(); if (ok) toast(`Showing amounts in ${CURRENCIES[t.value].name}${/(yen|taka|won)$/.test(CURRENCIES[t.value].name) ? '' : 's'}`); }
      return;
    }
    if (t.dataset.set === 'upi') {
      const v = t.value.replace(/\s+/g, '').slice(0, 60);
      // a typo like "name.okaxis" or "name@" would go out in every reminder: keep the last good one
      if (v && !/^[\w.-]{2,}@[a-z][a-z0-9.-]+$/i.test(v)) { t.value = S.settings.upi || ''; toast(`That doesn't look like a UPI ID. It's like yourname@okaxis`); return; }
      S.settings.upi = v; t.value = v;
      if (save()) toast(S.settings.upi ? 'UPI ID saved for reminders' : 'UPI ID removed');
      return;
    }
    if (t.dataset.set === 'budget') {
      const v = Math.max(0, Math.round(Number(t.value) || 0));
      if (v >= 1e8) { t.value = S.settings.budget || ''; toast('That budget is too big'); return; }
      S.settings.budget = v;
      logBudget(S.settings, ymd(today0()).slice(0, 7));
      t.value = S.settings.budget || ''; // show what was saved, not "-500" or "4500.7"
      if (save()) toast(S.settings.budget ? `Budget set to ${money(S.settings.budget)} a month` : 'Budget removed');
      return;
    }
    if (t.dataset.catBudget) {
      const c = S.categories.find((x) => x.id === t.dataset.catBudget);
      if (c) {
        dropUndo();
        const v = Math.max(0, Math.round(Number(t.value) || 0));
        if (v >= 1e8) { t.value = c.budget || ''; toast('That budget is too big'); return; }
        t.value = v || '';
        if (v) c.budget = v; else delete c.budget;
        if (save()) toast(v ? `${c.name} budget: ${money(v)} a month` : `${c.name} budget removed`);
      }
      return;
    }
    if (t.dataset.catName) {
      const c = S.categories.find((x) => x.id === t.dataset.catName);
      const v = t.value.trim();
      if (c) {
        dropUndo();
        const dup = v && S.categories.find((x) => x !== c && !x.archived && x.name.toLowerCase() === v.toLowerCase());
        if (dup) toast(`You already have ${dup.emoji} ${dup.name}`);
        else if (v) c.name = v;
        t.value = c.name; save(); catLabels(c);
      }
      return;
    }
    if (t.dataset.catEmoji) {
      const c = S.categories.find((x) => x.id === t.dataset.catEmoji);
      const v = firstGrapheme(t.value);
      if (c) { dropUndo(); if (v) c.emoji = v; t.value = c.emoji; save(); catLabels(c); }
      return;
    }
    if (t.dataset.actFile === 'restore' && t.files[0]) {
      // a video or photo picked by mistake isn't read into memory: a real backup is a few MB at most
      if (t.files[0].size > 30e6) { toast('That file is too big to be a Kharcha backup'); t.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => {
        let j = null;
        try { j = JSON.parse(reader.result); } catch (e) { /* not JSON */ }
        const d = clean(j);
        t.value = '';
        if (!d) { toast(j && typeof j.v === 'number' && j.v > 1 ? 'This backup is from a newer Kharcha. Close and reopen the app to update it, then restore again' : 'That file is not a Kharcha backup'); return; }
        const snap = JSON.stringify(S), had = S.entries.length;
        S = d; applyTheme(); const caught = runRecurring();
        // a backup too big for the space left is not half-applied: what was on the phone stays
        if (!save()) { S = JSON.parse(snap); applyTheme(); render(); toast('Not restored: there isn\'t room on this phone for that backup. Nothing was changed'); return; }
        // restoring replaces everything, so say what it replaced while Undo is still on screen
        commit(snap, `Restored ${d.entries.length} ${d.entries.length === 1 ? 'entry' : 'entries'}${had ? `, replacing the ${had} that ${had === 1 ? 'was' : 'were'} here` : ''}${caught ? ` · added ${caught} repeat${caught > 1 ? 's' : ''} that came due` : ''}`);
      };
      reader.onerror = () => { toast('Could not read that file'); t.value = ''; };
      reader.readAsText(t.files[0]);
    }
  });

  // a renamed category shows its new name and emoji in the budgets list above right away, without redrawing Settings mid-typing
  function catLabels(c) {
    const l = $(`[data-cat-label="${c.id}"]`), e = $(`[data-cat-em="${c.id}"]`), i = $(`[data-cat-budget="${c.id}"]`);
    if (l) l.textContent = c.name;
    if (e) e.textContent = c.emoji;
    if (i) i.setAttribute('aria-label', `Monthly budget for ${c.name}`);
  }

  // select emoji text on focus so typing a new one replaces it
  document.addEventListener('focusin', (ev) => { if (ev.target.dataset && ev.target.dataset.catEmoji) ev.target.select(); });

  // physical keyboard on the amount step (handy on desktop, harmless on phones)
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'kh-trip-name') { ev.preventDefault(); const b = $('[data-act="trip-create"]'); if (b) b.click(); return; }
    if (ev.key === 'Enter' && ev.target.dataset && (ev.target.dataset.set || ev.target.dataset.catBudget || ev.target.dataset.catName || ev.target.dataset.catEmoji)) { ev.target.blur(); return; }
    if (ev.key === 'Enter' && ev.target.id === 'kh-say') { ev.preventDefault(); handleSaid(ev.target.value); return; }
    // the keyboard's done / search key puts the keyboard away, so the Save button and results come back into view
    if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('input[enterkeyhint="done"], input[enterkeyhint="search"]')) { ev.preventDefault(); ev.target.blur(); return; }
    if (ev.key === 'Escape' && voiceEl) { closeVoice(); return; }
    if (!sheet) return;
    if (ev.key === 'Escape') { closeSheet(); return; }
    if (sheet.type === 'rename' && ev.key === 'Enter' && ev.target.id === 'kh-rename') { ev.preventDefault(); saveRename(); return; }
    // a keypad key keeps focus after a click: typing (and Enter) still goes to the amount, not that key
    if ((sheet.type !== 'add' && sheet.type !== 'pay') || (ev.target.closest('input, button, label') && !ev.target.closest('[data-act="key"]'))) return;
    const d = sheet.d;
    if (d.step === 1) {
      if (/^[0-9.+-]$/.test(ev.key)) { pressKey(ev.key); ev.preventDefault(); }
      else if (ev.key === '=') { pressKey('='); ev.preventDefault(); }
      else if (ev.key === 'Backspace') { pressKey('del'); ev.preventDefault(); }
      else if (ev.key === 'Enter') { if (sheet.type === 'pay') savePay(); else goNext(); ev.preventDefault(); }
    } else if (d.step === 3 && ev.key === 'Enter') { if (d.recId) saveRepeat(); else saveDraft(); ev.preventDefault(); }
  });

  // re-render when the day changes: coming back to the app after midnight, or with it left open on screen
  let lastDay = ymd(today0());
  const dayCheck = () => {
    if (document.visibilityState === 'visible' && ymd(today0()) !== lastDay) {
      // an earlier day, week or month open in Stats stays on that same one (the current one moves on to the new day)
      const was = parseYmd(lastDay), now = today0();
      const keep = (mode, off) => !off ? off : Math.min(0, off - (mode === 'day' ? dayDiff(now, was)
        : mode === 'week' ? dayDiff(weekStart(now), weekStart(was)) / 7
          : mode === 'month' ? (now.getFullYear() - was.getFullYear()) * 12 + now.getMonth() - was.getMonth() : 0));
      ui.statsOffset = keep(ui.statsMode, ui.statsOffset);
      if (ui.drillFrom) ui.drillFrom.offset = keep(ui.drillFrom.mode, ui.drillFrom.offset);
      lastDay = ymd(now);
      const n = runRecurring();
      render();
      // say what was added; this replaces any Undo still showing, so it can't take the new repeats back out
      if (n) toast(`Added ${n} repeating ${n > 1 ? 'entries' : 'entry'}`);
    }
  };
  document.addEventListener('visibilitychange', dayCheck);
  setInterval(dayCheck, 30000);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  // pinch the heatmap: in for the year, out for the month
  let pinch = null;
  const touchDist = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  document.addEventListener('touchstart', (e) => {
    const z = e.target.closest && e.target.closest('.heat-zoom');
    pinch = z && e.touches.length === 2 ? { d: touchDist(e.touches) || 1, done: false } : null;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!pinch || pinch.done || e.touches.length !== 2) return;
    const r = touchDist(e.touches) / pinch.d;
    if (r < 0.8 && !ui.heatYear) { ui.heatYear = true; pinch.done = true; buzz(10); render(); }
    else if (r > 1.25 && ui.heatYear) { ui.heatYear = false; pinch.done = true; buzz(10); render(); }
  }, { passive: true });
  document.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; }, { passive: true });

  // hold the + button to add by voice
  let fabHeld = false, fabTimer = null;
  (() => {
    const fab = $('#fab');
    if (!fab) return;
    // iPhone only lets the mic start from a touch, not a timer: holding shows the mic, letting go starts it
    let armed = false;
    const cancel = () => clearTimeout(fabTimer);
    fab.addEventListener('pointerdown', (e) => {
      // keep the let-go on the + even though the mic card now covers it (a mouse has no implicit capture)
      try { fab.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
      fabHeld = false; armed = false; cancel(); fabTimer = setTimeout(() => { fabHeld = true; armed = true; buzz(15); voiceUI('ready'); }, 450);
    });
    // let go well off the + (it stays the target while held): like any button, that cancels, so no mic and no keypad
    const far = (e) => {
      const p = e.changedTouches ? e.changedTouches[0] : e, r = fab.getBoundingClientRect();
      return !!p && typeof p.clientX === 'number' && (p.clientX < r.left - 32 || p.clientX > r.right + 32 || p.clientY < r.top - 32 || p.clientY > r.bottom + 32);
    };
    const release = (e) => {
      cancel();
      if (far(e)) { fabHeld = true; if (armed) { armed = false; closeVoice(); } return; }
      if (armed) { armed = false; startVoice(); }
    };
    fab.addEventListener('touchend', release);
    fab.addEventListener('pointerup', release);
    ['pointerleave', 'pointercancel'].forEach((t) => fab.addEventListener(t, cancel));
    fab.addEventListener('contextmenu', (e) => e.preventDefault());
  })();

  /* ================= boot ================= */
  // reloaded (a new version taking over does that): stay on Stats or Settings, so every Back step still does something
  if (history.state && (history.state.kh === 'sheet' || history.state.kh === 'voice')) { bootSkip = true; history.back(); }
  else tabFromHistory();
  // app icon shortcuts: ?add=1 opens the keypad, ?tab=stats opens Stats
  const launch = new URLSearchParams(location.search);
  const sharedText = ['title', 'text', 'url'].map((k) => launch.get(k) || '').filter(Boolean).join(' ').slice(0, 2000);
  if (launch.has('add') || launch.has('tab') || sharedText) history.replaceState(null, '', location.pathname);
  // opened straight on Stats: Back comes Home, the same as tapping Stats would
  if (launch.get('tab') === 'stats') { ui.tab = 'stats'; history.pushState({ kh: 'tab' }, ''); }
  applyTheme();
  const repeatsAdded = runRecurring();
  render();
  if (launch.has('add')) openAdd();
  else if (sharedText) {
    // something was shared into Kharcha: an SMS or notification text becomes a pre-filled entry
    openAdd();
    const r = parseSms(sharedText);
    if (r && r.credit) toast(`That message is ${money(r.amount)} coming in, not a spend`);
    else if (r && sheet && sheet.d) {
      sheet.d.amountStr = String(rm(r.amount));
      if (r.note) sheet.d.note = r.note;
      const g = guessCat(sheet.d.note);
      if (g) { sheet.d.catId = g; sheet.d.catGuess = true; catMode(sheet.d); }
      renderSheet();
      toast(`Got ${money(r.amount)}${r.note ? ` · ${r.note}` : ''} from what you shared`);
    } else toast('No amount found in what you shared');
  }
  if (repeatsAdded) toast(`Added ${repeatsAdded} repeating ${repeatsAdded > 1 ? 'entries' : 'entry'}`);
  if (window.KharchaGestures) {
    window.KharchaGestures.attach($('#view'), {
      onSwipeDelete: (el) => deleteEntry(el.dataset.id),
      onLongPress: (el) => duplicateEntry(el.dataset.id),
    });
    window.KharchaGestures.attach($('#sheet'), {
      onSwipeDelete: (el) => deleteEntry(el.dataset.id),
      onLongPress: (el) => duplicateEntry(el.dataset.id),
    });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    // a new deploy took over: reload once into it, but never while a sheet is open (it waits for the next quiet moment)
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true; updateReady = true;
      reloadIfIdle();
    });
    document.addEventListener('visibilitychange', reloadIfIdle);
  }
})();
