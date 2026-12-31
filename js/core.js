/* Kharcha pure logic: no DOM, no app state. window.KharchaCore in the browser, module.exports in Node (tests). */
(() => {
  'use strict';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const r2 = (n) => Math.round(n * 100) / 100;

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const weekStart = (d) => addDays(d, -((d.getDay() + 6) % 7)); // Monday
  const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const dayDiff = (a, b) => Math.round((a - b) / 864e5);
  const firstGrapheme = (s) => {
    s = (s || '').trim();
    if (!s) return '';
    if (typeof Intl !== 'undefined' && Intl.Segmenter) return new Intl.Segmenter().segment(s)[Symbol.iterator]().next().value.segment;
    return Array.from(s)[0];
  };
  const MODES = { upi: 'UPI', cash: 'Cash', card: 'Card' };
  // symbol and number format for each currency Kharcha can show; scale is roughly what ₹1 of everyday spending
  // is in that currency, so amount thresholds (a ₹200 move, a ₹1,000 month) mean about the same everywhere;
  // dp: 0 is a currency with no paise or cents (¥1,234, never ¥1,234.50), every other one has 2
  const CURRENCIES = {
    INR: { sym: '₹', loc: 'en-IN', name: 'Indian rupee', scale: 1 }, USD: { sym: '$', loc: 'en-US', name: 'US dollar', scale: 0.05 },
    EUR: { sym: '€', loc: 'en-IE', name: 'Euro', scale: 0.05 }, GBP: { sym: '£', loc: 'en-GB', name: 'British pound', scale: 0.04 },
    AED: { sym: 'AED ', loc: 'en-AE', name: 'UAE dirham', scale: 0.2 }, SGD: { sym: 'S$', loc: 'en-SG', name: 'Singapore dollar', scale: 0.07 },
    CAD: { sym: 'C$', loc: 'en-CA', name: 'Canadian dollar', scale: 0.07 }, AUD: { sym: 'A$', loc: 'en-AU', name: 'Australian dollar', scale: 0.08 },
    NPR: { sym: 'Rs ', loc: 'en-IN', name: 'Nepalese rupee', scale: 1.6 }, LKR: { sym: 'Rs ', loc: 'en-LK', name: 'Sri Lankan rupee', scale: 3.5 },
    BDT: { sym: '৳', loc: 'en-IN', name: 'Bangladeshi taka', scale: 1.4 }, JPY: { sym: '¥', loc: 'ja-JP', name: 'Japanese yen', scale: 2, dp: 0 },
    KRW: { sym: '₩', loc: 'ko-KR', name: 'South Korean won', scale: 16, dp: 0 },
  };
  // how many decimals a currency (its code or its CURRENCIES row) has, and an amount rounded to them
  const decimals = (c) => (((typeof c === 'string' ? CURRENCIES[c] : c) || {}).dp === 0 ? 0 : 2);
  const roundTo = (n, dp) => (dp === 0 ? Math.round(n) + 0 : r2(n)); // + 0 so −0.4 is 0, not −0

  const DEFAULT_CATS = [
    ['🛺', 'Auto'], ['🚕', 'Cab'], ['🚇', 'Metro'], ['🍔', 'Food'], ['☕', 'Chai'], ['🛒', 'Groceries'],
    ['🛍️', 'Shopping'], ['🎬', 'Fun'], ['💡', 'Bills'], ['💊', 'Health'], ['📦', 'Other'],
  ];
  const fresh = () => ({
    v: 1,
    entries: [],
    categories: DEFAULT_CATS.map(([emoji, name]) => ({ id: uid(), emoji, name, lastSplit: 1 })),
    recurring: [],
    trips: [],
    goals: [],
    favs: [],
    payments: [],
    settledPayments: [],
    settings: { budget: 0, theme: 'auto', lastMode: 'upi' },
  });
  // Rebuild saved or restored data field by field, so a damaged or hand-edited file can't break the app.
  function clean(d) {
    if (!d || d.v !== 1 || !Array.isArray(d.entries) || !Array.isArray(d.categories) || !d.settings || typeof d.settings !== 'object') return null;
    const idOk = (x) => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);
    const num = (x) => typeof x === 'number' && Number.isFinite(x);
    const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
    const splitOk = (x) => Number.isInteger(x) && x >= 1 && x <= 50;
    // your share the way an entry keeps it, so an entry added from a repeat or favourite doesn't change amount on the next load:
    // an even split is always total ÷ split, a custom one keeps its own share
    // an even split saved in whole yen or won keeps its whole share; anything else is total ÷ split to the paisa (switching currency never rewrites amounts)
    const even = (total, split, saved) => (saved === roundTo(total / split, 0) ? saved : r2(total / split));
    const shareFor = (x, total) => (x.custom === 'exact' || x.custom === 'shares' ? Math.min(r2(x.share), total) : even(total, x.split, x.share));
    // the same id twice (a hand-merged file): an exact copy goes, a different item keeps its data under a new id,
    // except categories and trips, which other items point at by id, so the first one wins
    const uniq = (list, renew) => {
      const seen = new Map();
      return list.filter((x) => {
        const k = JSON.stringify(x), was = seen.get(x.id);
        if (!was) { seen.set(x.id, new Set([k])); return true; }
        if (!renew || was.has(k)) return false;
        was.add(k);
        let id; do id = uid(); while (seen.has(id));
        x.id = id; seen.set(id, new Set([k]));
        return true;
      });
    };
    // older or hand-edited files: "120" for 120, a number for an id, 1/12/2026 or a full timestamp for a date
    // a real calendar day: 2027-02-30, 2027-13-01 or 0000-00-00 is not one
    const dateOk = (x) => {
      if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
      const [y, mo, dd] = x.split('-').map(Number), t = new Date(y, mo - 1, dd);
      return y >= 1970 && t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === dd;
    };
    const toDay = (x) => {
      if (typeof x !== 'string' || dateOk(x)) return x;
      let m = x.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/), y, mo, dd;
      if (m) [, y, mo, dd] = m.map(Number);
      else if ((m = x.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [, dd, mo, y] = m.map(Number); // day first, as written in India
      else if (/^\d{4}-\d{2}-\d{2}T/.test(x) && !isNaN(new Date(x))) return ymd(new Date(x));
      else return x;
      const t = new Date(y, mo - 1, dd);
      return y >= 1970 && t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === dd ? ymd(t) : x;
    };
    // a payment or money put aside with no usable date but a timestamp takes that day, like an entry does
    const dayFromTs = (o) => { if (o && typeof o === 'object' && !dateOk(o.date) && num(o.ts) && o.ts > 0) o.date = ymd(new Date(o.ts)); return o; };
    const fix = (o, nums, dates = []) => {
      if (!o || typeof o !== 'object') return o;
      o = { ...o };
      // "1,200", "1,00,000" or "1,000,000" as written with thousands grouped, too
      const grouped = /^-?\d{1,3}(?:(?:,\d{2})*|(?:,\d{3})*),\d{3}(\.\d+)?$/;
      nums.forEach((k) => {
        if (typeof o[k] !== 'string') return;
        const t = o[k].trim();
        if (/^-?\d+(\.\d+)?$/.test(t)) o[k] = Number(t); else if (grouped.test(t)) o[k] = Number(t.replace(/,/g, ''));
      });
      ['id', 'catId', 'tripId', 'recurringId'].forEach((k) => { if (Number.isInteger(o[k]) && o[k] >= 0) o[k] = String(o[k]); });
      dates.forEach((k) => { o[k] = toDay(o[k]); });
      return o;
    };
    const categories = uniq(d.categories.map((c) => fix(c, ['lastSplit', 'budget'])).filter((c) => c && idOk(c.id)).map((c) => {
      const out = { id: c.id, emoji: firstGrapheme(str(c.emoji, 16)) || '📦', name: str(c.name, 24).trim() || 'Category', lastSplit: splitOk(c.lastSplit) ? c.lastSplit : 1 };
      if (num(c.budget) && Math.round(c.budget) > 0 && Math.round(c.budget) < 1e8) out.budget = Math.round(c.budget);
      if (c.archived) out.archived = true;
      return out;
    }), false);
    // an entry is never dropped for a missing id, split or a date that only its timestamp has
    const entries = uniq(d.entries
      .map((e) => {
        e = fix(e, ['ts', 'total', 'split', 'share'], ['date']);
        if (!e || typeof e !== 'object') return e;
        if (!idOk(e.id)) e.id = uid();
        if (!dateOk(e.date) && num(e.ts) && e.ts > 0) e.date = ymd(new Date(e.ts));
        if (!splitOk(e.split)) e.split = num(e.share) && e.share > 0 && num(e.total) ? Math.min(50, Math.max(1, Math.round(e.total / e.share))) : 1;
        return e;
      })
      .filter((e) => e && idOk(e.id) && dateOk(e.date) && num(e.total) && r2(e.total) > 0 && r2(e.total) < 1e8 && splitOk(e.split))
      .map((e) => {
        const total = r2(e.total);
        const custom = e.custom === 'exact' || e.custom === 'shares' ? e.custom : null;
        const share = custom && num(e.share) && e.share > 0 && e.share <= total ? r2(e.share) : even(total, e.split, e.share);
        const shared = custom ? share < total : e.split > 1;
        const paidAll = !!e.paidAll && shared, iOwe = !paidAll && !!e.iOwe && shared;
        const out = {
          id: e.id, ts: num(e.ts) ? e.ts : 0, date: e.date, total, split: e.split, share, catId: idOk(e.catId) ? e.catId : '',
          mode: MODES[e.mode] ? e.mode : 'upi', note: str(e.note, 140),
          paidAll, iOwe, owedBy: paidAll || iOwe ? str(e.owedBy, 40) : '',
          owedAmt: paidAll ? r2(total - share) : iOwe ? share : 0, settled: (paidAll || iOwe) && !!e.settled,
        };
        if (idOk(e.recurringId)) out.recurringId = e.recurringId;
        if (idOk(e.tripId)) out.tripId = e.tripId;
        if (custom) {
          out.custom = custom;
          if (custom === 'shares' && Array.isArray(e.parts) && splitOk(e.parts[0]) && splitOk(e.parts[1])) out.parts = [e.parts[0], e.parts[1]];
        }
        return out;
      }), true);
    const recurring = uniq((Array.isArray(d.recurring) ? d.recurring : []).map((r) => fix(r, ['total', 'split', 'share', 'day', 'wday'], ['next']))
      // a weekly repeat doesn't go by its day of the month, so one without a usable one isn't lost: it takes its next date's
      .map((r) => { if (r && r.freq === 'weekly' && !(Number.isInteger(r.day) && r.day >= 1 && r.day <= 28) && dateOk(r.next)) r.day = Math.min(28, parseYmd(r.next).getDate()); return r; })
      .filter((r) => r && idOk(r.id) && num(r.total) && r2(r.total) > 0 && r2(r.total) < 1e8 && splitOk(r.split)
        && num(r.share) && r2(r.share) > 0 && r.share <= r.total && Number.isInteger(r.day) && r.day >= 1 && r.day <= 31
        && dateOk(r.next))
      .map((r) => {
        const out = {
          id: r.id, catId: idOk(r.catId) ? r.catId : '', total: r2(r.total), split: r.split, share: shareFor(r, r2(r.total)), mode: MODES[r.mode] ? r.mode : 'upi',
          note: str(r.note, 140), paidAll: !!r.paidAll, iOwe: !r.paidAll && !!r.iOwe, owedBy: str(r.owedBy, 40), day: r.day, next: r.next,
        };
        // a weekly repeat keeps its weekday; one saved before it had one takes the weekday of its next date, so it still fires then
        if (r.freq === 'weekly') { out.freq = 'weekly'; out.wday = wdayOk(r.wday) ? r.wday : parseYmd(r.next).getDay(); }
        if (r.custom === 'exact' || r.custom === 'shares') out.custom = r.custom;
        if (out.custom === 'shares' && Array.isArray(r.parts) && splitOk(r.parts[0]) && splitOk(r.parts[1])) out.parts = [r.parts[0], r.parts[1]];
        return out;
      }), true);
    const trips = uniq((Array.isArray(d.trips) ? d.trips : []).map((t) => fix(t, ['ts', 'used'])).filter((t) => t && idOk(t.id))
      .map((t) => { const out = { id: t.id, name: str(t.name, 30).trim() || 'Trip', ts: num(t.ts) ? t.ts : 0 }; if (t.closed) out.closed = true; if (num(t.used) && t.used > 0) out.used = t.used; return out; }), false);
    const goals = uniq((Array.isArray(d.goals) ? d.goals : []).map((g) => fix(g, ['target', 'ts', 'done'], ['by']))
      .filter((g) => g && idOk(g.id) && num(g.target) && Math.round(g.target) > 0 && Math.round(g.target) < 1e8)
      .map((g) => {
        const out = {
          id: g.id, emoji: firstGrapheme(str(g.emoji, 16)) || '🎯', name: str(g.name, 30).trim() || 'My goal',
          target: Math.round(g.target), ts: num(g.ts) ? g.ts : 0,
          log: (Array.isArray(g.log) ? g.log : []).map((l) => dayFromTs(fix(l, ['ts', 'amt'], ['date']))).filter((l) => l && num(l.amt) && r2(l.amt) !== 0 && Math.abs(r2(l.amt)) < 1e8 && dateOk(l.date))
            .map((l) => ({ ts: num(l.ts) ? l.ts : 0, date: l.date, amt: r2(l.amt) })),
        };
        if (dateOk(g.by)) out.by = g.by;
        if (num(g.done) && g.done > 0 && g.done <= 8.64e15) out.done = g.done; // when it was reached: a time a Date can hold
        return out;
      }), true).slice(0, 30);
    const favs = uniq((Array.isArray(d.favs) ? d.favs : []).map((f) => fix(f, ['total', 'split', 'share']))
      .filter((f) => f && idOk(f.id) && idOk(f.catId) && num(f.total) && r2(f.total) > 0 && r2(f.total) < 1e8 && splitOk(f.split) && num(f.share) && r2(f.share) > 0 && f.share <= f.total)
      .map((f) => {
        const out = { id: f.id, name: str(f.name, 140).trim() || 'Favourite', catId: f.catId, total: r2(f.total), split: f.split, share: shareFor(f, r2(f.total)), mode: MODES[f.mode] ? f.mode : 'upi' };
        if (f.custom === 'exact' || f.custom === 'shares') out.custom = f.custom;
        if (out.custom === 'shares' && Array.isArray(f.parts) && splitOk(f.parts[0]) && splitOk(f.parts[1])) out.parts = [f.parts[0], f.parts[1]];
        return out;
      }), true).slice(0, 20);
    // part payments from or to a friend: they point at a person by name, or at one unnamed friend's entry, and maybe a trip
    const pays = (list) => uniq((Array.isArray(list) ? list : []).map((p) => dayFromTs(fix(p, ['amt', 'ts'], ['date'])))
      .filter((p) => p && idOk(p.id) && num(p.amt) && r2(p.amt) !== 0 && Math.abs(r2(p.amt)) < 1e8 && dateOk(p.date) && (str(p.who, 40).trim() || idOk(p.eid)))
      .map((p) => {
        const out = { id: p.id, who: str(p.who, 40).trim(), amt: r2(p.amt), date: p.date, ts: num(p.ts) ? p.ts : 0 };
        if (!out.who) out.eid = p.eid;
        if (idOk(p.trip) && trips.some((t) => t.id === p.trip)) out.trip = p.trip; // a trip that's gone leaves a plain payment
        return out;
      }), true);
    const payments = pays(d.payments);
    // part payments a settle-up has already squared off: they no longer count toward any balance, only the CSV keeps them
    const settledPayments = pays(d.settledPayments).filter((p) => !payments.some((x) => x.id === p.id));
    // entries and repeats whose category is gone (or a file with none left) go to your real Other, not a made-up one
    const has = (id) => categories.some((c) => c.id === id);
    const lost = entries.some((e) => !has(e.catId)) || recurring.some((r) => !has(r.catId));
    if (!categories.some((c) => !c.archived)) { if (!lost && !entries.length) return null; }
    if (lost || !categories.some((c) => !c.archived)) {
      const isOther = (c) => c.name.toLowerCase() === 'other';
      let other = categories.find((c) => !c.archived && isOther(c)) || categories.find(isOther);
      if (other) delete other.archived;
      else { other = { id: has('other') ? uid() : 'other', emoji: '📦', name: 'Other', lastSplit: 1 }; categories.push(other); }
      entries.forEach((e) => { if (!has(e.catId)) e.catId = other.id; });
      recurring.forEach((r) => { if (!has(r.catId)) r.catId = other.id; });
    }
    const st = fix(d.settings, ['budget', 'lastBackup', 'lastBackupCount']);
    return {
      v: 1, entries, categories, recurring, trips, goals, favs: favs.filter((f) => has(f.catId)), payments, settledPayments,
      settings: {
        budget: num(st.budget) && st.budget > 0 && Math.round(st.budget) < 1e8 ? Math.round(st.budget) : 0,
        theme: ['auto', 'light', 'dark'].includes(st.theme) ? st.theme : 'auto',
        lastMode: MODES[st.lastMode] ? st.lastMode : 'upi',
        currency: CURRENCIES[st.currency] ? st.currency : 'INR',
        upi: str(st.upi, 60).trim(),
        accent: ['orange', 'green', 'blue', 'purple', 'pink'].includes(st.accent) ? st.accent : 'orange',
        swipeHinted: !!st.swipeHinted,
        lastBackup: num(st.lastBackup) && st.lastBackup > 0 && st.lastBackup <= 8.64e15 ? st.lastBackup : 0, // a time a Date can hold
        lastBackupCount: Number.isInteger(st.lastBackupCount) && st.lastBackupCount >= 0 ? st.lastBackupCount : 0,
        cel: Array.isArray(st.cel) ? st.cel.filter((x) => typeof x === 'string' && /^[\w:-]{1,40}$/.test(x)).slice(-60) : [],
        remindAt: typeof st.remindAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(st.remindAt) ? st.remindAt : '22:00',
        budgetLog: budgetLogOf(st.budgetLog),
      },
    };
  }

  // true when clean() couldn't keep everything in raw (a list item, or money put aside for a goal), so a copy of it should be set aside
  function droppedSome(raw, d) {
    const lists = ['entries', 'categories', 'recurring', 'trips', 'goals', 'favs', 'payments', 'settledPayments'];
    if (lists.some((k) => Array.isArray(raw[k]) && raw[k].length > d[k].length)) return true;
    const logs = (gs) => gs.reduce((n, g) => n + (g && typeof g === 'object' && Array.isArray(g.log) ? g.log.length : 0), 0);
    return Array.isArray(raw.goals) && logs(raw.goals) > logs(d.goals);
  }

  // the monthly budget that was in place in each month ('2026-11': 15000), last 24 months; 0 = none
  function budgetLogOf(b) {
    const out = {};
    if (!b || typeof b !== 'object' || Array.isArray(b)) return out;
    Object.keys(b).filter((k) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k) && Number.isInteger(b[k]) && b[k] >= 0 && b[k] < 1e8)
      .sort().slice(-24).forEach((k) => { out[k] = b[k]; });
    return out;
  }
  // remember today's budget as this month's; true when that changed something
  function logBudget(st, month) {
    const v = Math.round(Number(st.budget) || 0);
    const log = st.budgetLog && typeof st.budgetLog === 'object' ? st.budgetLog : {};
    if (log[month] === v) return false;
    log[month] = v;
    st.budgetLog = budgetLogOf(log);
    return true;
  }

  // the given day of month m (0-based, may run past 11), or that month's last day when it's shorter: 31 is always the last day
  const onMonthDay = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
  // the next month's date for a monthly repeat on day; each month goes back to day, so 31 Jan → 28 Feb → 31 Mar
  const nextMonthly = (s, day) => { const d = parseYmd(s); return ymd(onMonthDay(d.getFullYear(), d.getMonth() + 1, day)); };
  // weekdays are stored as Date#getDay() gives them: 0 Sunday … 6 Saturday
  const wdayOk = (w) => Number.isInteger(w) && w >= 0 && w <= 6;
  // the first date on or after s that falls on wday
  const onWeekday = (s, wday) => { const d = parseYmd(s); return ymd(addDays(d, (wday - d.getDay() + 7) % 7)); };
  // the next date after s that falls on wday, a week later when s is on it already
  const nextWeekly = (s, wday) => onWeekday(ymd(addDays(parseYmd(s), 1)), wday);
  // the date a repeat adds after the one on s
  const repeatAfter = (r, s) => (r.freq === 'weekly' ? nextWeekly(s, wdayOk(r.wday) ? r.wday : parseYmd(s).getDay()) : nextMonthly(s, r.day));
  // every date a repeat still has to add up to and including td, oldest first (catching up after the app wasn't opened);
  // max caps it, about two years of weeks or months
  function repeatsDueBy(r, td, max) {
    const out = [];
    if (!max) max = r.freq === 'weekly' ? 110 : 24;
    for (let x = r.next; x <= td && out.length < max; x = repeatAfter(r, x)) out.push(x);
    return out;
  }
  // where an edited repeat adds itself next. r is the repeat before the edit, last the latest date it already added ('' if none), td today.
  // Same frequency: stays in the period it was going to add next (a month's rent already added isn't added again, one not yet added isn't skipped).
  // A new frequency starts from today. A weekly one moved onto today's weekday is added today, unless it already added one today
  // (one left on its day isn't, so an entry you deleted today doesn't come back).
  // Never on or before a date it already added.
  function repeatNext(r, freq, day, wday, last, td) {
    const weekly = freq === 'weekly', same = (r.freq === 'weekly') === weekly;
    const step = (x) => (weekly ? nextWeekly(x, wday) : nextMonthly(x, day));
    const from = parseYmd(same ? r.next : td);
    let x;
    if (weekly) { x = onWeekday(ymd(from), wday); if (x > td && wday === parseYmd(td).getDay() && !(same && r.wday === wday)) x = td; }
    else { x = ymd(onMonthDay(from.getFullYear(), from.getMonth(), day)); if (!same && x < td) x = step(x); }
    for (let i = 0; i < 60 && last && x <= last; i++) x = step(x);
    return x;
  }

  // the keypad string may be a sum like "120+77-10"; dp 0 rounds it to whole yen or won
  const amountValue = (s, dp) => {
    let tot = 0, sign = 1;
    for (const tok of String(s || '').split(/([+-])/)) {
      if (tok === '+') sign = 1; else if (tok === '-') sign = -1; else if (tok) tot += sign * (parseFloat(tok) || 0);
    }
    return roundTo(tot, dp);
  };
  const isExpr = (s) => /[+-]/.test(String(s || ''));

  // pull the amount (and shop name) out of a copied bank / UPI SMS
  function parseSms(t) {
    if (!t) return null;
    // skip the balance or card limit the bank adds ("Avl Bal Rs 12,000"): that is not what you spent
    const notBal = (x) => !/(?:bal|balance|lmt|limit)\W*(?:is\W*)?(?:rs\.?|inr|₹)?\W*$/i.test(t.slice(Math.max(0, x.index - 20), x.index));
    const m = [...t.matchAll(/(?:rs[.:]?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi)].find(notBal) || t.match(/\b(?:debited|spent|paid|sent|debit)\s+(?:by|with|for|of)\s+([\d,]*\d(?:\.\d{1,2})?)\b/i)
      || [...t.matchAll(/\b(\d[\d,]*\.\d{2})\b/g)].find(notBal);
    if (!m) return null;
    const amount = r2(parseFloat(m[1].replace(/,/g, '')));
    if (!(amount > 0) || amount >= 1e8) return null;
    const mm = t.match(/\b(?:paid to|sent to|to|at|towards)\s+([A-Za-z][A-Za-z0-9&.' -]{1,28}?)(?=\s+(?:on|via|ref|refno|upi|using|from|for|a\/c)\b|[.,]|$)/i);
    let note = mm ? mm[1].trim().replace(/\s+/g, ' ') : '';
    // ICICI names the shop as "; DOMINOS credited", and UPI SMS often only give its UPI ID, like swiggy@icici
    const ic = !note && t.match(/;\s*([A-Za-z][A-Za-z0-9&.' -]{1,28}?)\s+credited\b/i);
    const vpa = !note && !ic && t.match(/\b(?:to|vpa)\s+(?:vpa\s+)?([a-z][a-z0-9._-]{1,30})@[a-z]{2,}\b/i); // paid to it, not your own ID
    if (ic) note = ic[1].trim().replace(/\s+/g, ' ');
    else if (vpa && !/\d{4}/.test(vpa[1])) note = vpa[1].replace(/[._-]+/g, ' ').trim(); // not a QR code or phone-number ID
    const out = { amount, note };
    // a spend that also mentions its cashback ("Cashback of Rs 45 credited") is still a spend
    const noCb = t.replace(/\bcash ?back\b[^\n]*?\b(?:credited|received)\b|\b(?:credited|received)\b[^.\n]{0,20}?\bcash ?back\b/gi, ' ');
    const c = /(?:rs[.:]?|inr|₹)\s*\d|\b\d[\d,]*\.\d{2}\b/i.test(noCb) ? noCb : t;
    // money coming in (salary, a friend paying you back, a refund) is not a spend
    if (/\b(?:credited|received|deposited|refund(?:ed)?)\b/i.test(c) && !/\b(?:debited|debit|spent|paid|sent|withdrawn|purchase)\b/i.test(c)) out.credit = true;
    // a refund names the purchase or payment it reverses, but it is still money coming back
    if (/\brefund(?:ed)?\b/i.test(c) && !/\b(?:debited|spent|withdrawn)\b/i.test(c)) out.credit = true;
    return out;
  }

  // ----- split maths shared by the sheet and saving; dp 0 rounds your share to whole yen or won, so with a whole total
  // your share and what the others owe (total − share) still add up to the bill exactly (¥1,000 ÷ 3 is ¥333 and ¥667)
  function shareOf(d, total, dp) {
    if (d.custom === 'exact') {
      // "12,50" from a comma-decimal keypad is 12.50; "1,500" or "1,00,000" are thousands
      let s = String(d.exactStr || '').trim();
      s = /^\d*,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
      return roundTo(Math.max(0, parseFloat(s) || 0), dp);
    }
    if (d.custom === 'shares') return roundTo((total * d.partsMe) / (d.partsMe + d.partsOthers), dp);
    return roundTo(total / d.split, dp);
  }

  // the way you usually pay for a category: the most common in your last 5 entries in it you made yourself
  // (a repeat's entries don't count), a tie going to the newest; the fallback when the category has none
  // the days of a period (start..start+elapsed) you've been logging for: in the period you started, the days
  // before your first entry don't count, so a first week begun on the 20th isn't averaged over the whole month
  function daysLogged(entries, start, elapsed) {
    const first = (entries || []).reduce((m, e) => (e && typeof e.date === 'string' && e.date < m ? e.date : m), '9999');
    const skip = first > ymd(start) && first !== '9999' ? dayDiff(parseYmd(first), start) : 0;
    return Math.max(1, elapsed - skip);
  }
  function usualMode(entries, catId, fallback) {
    const recent = (entries || []).filter((e) => e && e.catId === catId && !e.recurringId && MODES[e.mode])
      .sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1)).slice(0, 5);
    if (!recent.length) return MODES[fallback] ? fallback : 'upi';
    const n = new Map();
    recent.forEach((e) => n.set(e.mode, (n.get(e.mode) || 0) + 1));
    return recent.reduce((best, e) => (n.get(e.mode) > n.get(best) ? e.mode : best), recent[0].mode);
  }

  // ----- balances with friends: shared entries not yet settled, less part payments already made
  // a person is their name, any case, trimmed; an unnamed friend is only the one entry (a payment points at it by eid)
  const personKey = (e) => (e.owedBy || '').trim().toLowerCase() || `?${e.id}`;
  const payKey = (p) => (p.who || '').trim().toLowerCase() || `?${p.eid}`;
  const isOpen = (e) => (e.paidAll || e.iOwe) && !e.settled && e.owedAmt > 0;
  // per person: items (open entries), pays, owed (+ they owe you, − you owe them, from entries), paid (+ they paid you,
  // − you paid them) and net = owed − paid, what is still left. a named friend with payments but nothing open (their
  // entries were renamed or deleted) is still here, with what they paid as the balance; an unnamed one needs their entry
  function balances(entries, payments) {
    const m = new Map();
    const at = (k) => { if (!m.has(k)) m.set(k, { k, items: [], pays: [], owed: 0, paid: 0, net: 0 }); return m.get(k); };
    entries.forEach((e) => { if (isOpen(e)) { const b = at(personKey(e)); b.items.push(e); b.owed += e.paidAll ? e.owedAmt : -e.owedAmt; } });
    (payments || []).forEach((p) => { const k = payKey(p), b = m.get(k) || (k.startsWith('?') ? null : at(k)); if (b) { b.pays.push(p); b.paid += p.amt; } });
    m.forEach((b) => { b.owed = r2(b.owed); b.paid = r2(b.paid); b.net = r2(b.owed - b.paid); });
    return m;
  }
  // part payments that leave S.payments once squared off are kept in S.settledPayments, which balances never read, so the
  // CSV is still a full record of money that changed hands. keep says which stay; the rest move there
  function retire(S, keep) {
    if (!S.payments) return;
    const gone = S.payments.filter((p) => !keep(p));
    if (!gone.length) return;
    S.payments = S.payments.filter(keep);
    S.settledPayments = (S.settledPayments || []).concat(gone);
  }
  // everything with a person is square: their entries settled, their part payments absorbed; returns what was left
  function settleUp(S, k) {
    const b = balances(S.entries, S.payments).get(k);
    S.entries.forEach((e) => { if (isOpen(e) && personKey(e) === k) e.settled = true; });
    retire(S, (p) => payKey(p) !== k);
    return b ? b.net : 0;
  }
  // one entry marked paid, and only that one: the rest of it was paid just now, so what's left with the person drops by
  // what was still owed on it. part payments stay as they are while the other open entries the same way can take them;
  // the part they can't (it could only have been toward this entry) counts as paid toward this entry and is used up,
  // so no money appears or disappears. returns the person's key, the entry's signed amount (+ they owed you, − you owed
  // them), absorbed (the part payments used up, same sign), amt = owed − absorbed (what was settled just now), and
  // before/net (what was left with them before and after)
  function settleEntry(S, id) {
    const e = S.entries.find((x) => x.id === id);
    if (!e || !isOpen(e)) return { error: 'none' };
    const k = personKey(e), s = e.paidAll ? e.owedAmt : -e.owedAmt;
    const before = balances(S.entries, S.payments).get(k).net;
    e.settled = true;
    const b = balances(S.entries, S.payments).get(k);
    let absorbed = 0;
    if (b && Math.sign(b.paid) === Math.sign(s)) {
      const same = r2(b.items.reduce((t, x) => t + ((x.paidAll ? 1 : -1) === Math.sign(s) ? x.owedAmt : 0), 0));
      absorbed = Math.min(Math.max(0, r2(Math.abs(b.paid) - same)), Math.abs(s));
      // used up from payments that way: this entry's trip first, then untagged ones, then others; oldest first
      const rank = (p) => (e.tripId && p.trip === e.tripId ? 0 : !p.trip ? 1 : 2);
      const ps = b.pays.filter((p) => Math.sign(p.amt) === Math.sign(s)).sort((x, y) => rank(x) - rank(y) || (x.ts || 0) - (y.ts || 0));
      let need = absorbed;
      const gone = new Set(), used = [];
      ps.forEach((p) => {
        if (!(need > 0)) return;
        const take = Math.min(need, Math.abs(p.amt));
        need = r2(need - take);
        if (take === Math.abs(p.amt)) gone.add(p);
        else { used.push({ ...p, id: uid(), amt: r2(Math.sign(s) * take) }); p.amt = r2(p.amt - Math.sign(s) * take); }
      });
      if (gone.size) retire(S, (p) => !gone.has(p));
      if (used.length) S.settledPayments = (S.settledPayments || []).concat(used);
      absorbed = r2(Math.sign(s) * absorbed);
    }
    const after = balances(S.entries, S.payments).get(k);
    return { ok: true, k, owed: s, absorbed, amt: r2(s - absorbed), before, net: after ? after.net : 0 };
  }
  // a part payment of amt (typed as a positive amount) in whichever direction the balance runs, at most what is left
  function recordPayment(S, k, amt, date, ts) {
    const b = balances(S.entries, S.payments).get(k);
    amt = r2(Number(amt) || 0);
    if (!b || !b.net) return { error: 'none' };
    if (!(amt > 0)) return { error: 'zero' };
    if (amt > Math.abs(b.net)) return { error: 'over', max: Math.abs(b.net) };
    const signed = b.net > 0 ? amt : -amt;
    const e = b.items[0], named = e ? (e.owedBy || '').trim() : b.pays[0].who;
    const p = { id: uid(), who: named, amt: signed, date, ts: ts || Date.now() };
    if (!named) p.eid = e.id;
    // the payment that clears it all is kept as squared off with the rest
    if (signed === b.net) { settleUp(S, k); S.settledPayments = (S.settledPayments || []).concat(p); return { ok: true, amt: signed, left: 0, settled: true }; }
    S.payments = (S.payments || []).concat(p);
    return { ok: true, amt: signed, left: r2(b.net - signed), settled: false, id: p.id };
  }
  // ----- part payments tagged to a trip: what a trip owes with each person is its open entries less the payments tagged to it
  function tripBalances(entries, payments, trip) {
    return balances(entries.filter((e) => e.tripId === trip), (payments || []).filter((p) => p.trip === trip));
  }
  // how much can be paid toward a trip with a person: what's left on the trip, but never past what's left with them
  // overall where both run the same way (that would pay their whole balance past zero); net is the trip's signed balance
  function tripRoom(S, trip, k) {
    const t = tripBalances(S.entries, S.payments, trip).get(k), b = balances(S.entries, S.payments).get(k);
    if (!t || !t.net || !b || !b.net) return { net: 0, max: 0 };
    const left = Math.abs(t.net);
    return { net: t.net, max: Math.sign(b.net) === Math.sign(t.net) ? Math.min(left, Math.abs(b.net)) : left };
  }
  // that trip's entries with a person settled and its payments with them absorbed; returns what was left on the trip
  function settleTrip(S, trip, k) {
    const t = tripBalances(S.entries, S.payments, trip).get(k);
    S.entries.forEach((e) => { if (e.tripId === trip && isOpen(e) && personKey(e) === k) e.settled = true; });
    retire(S, (p) => !(p.trip === trip && payKey(p) === k));
    return t ? t.net : 0;
  }
  // a part payment toward one trip, like recordPayment: paying all that's left with the person settles everything with
  // them, paying all that's left on the trip settles that trip's part
  function recordTripPayment(S, trip, k, amt, date, ts) {
    const room = tripRoom(S, trip, k);
    amt = r2(Number(amt) || 0);
    if (!room.max) return { error: 'none' };
    if (!(amt > 0)) return { error: 'zero' };
    if (amt > room.max) return { error: 'over', max: room.max };
    const signed = room.net > 0 ? amt : -amt;
    const e = tripBalances(S.entries, S.payments, trip).get(k).items[0], named = (e.owedBy || '').trim();
    const p = { id: uid(), who: named, amt: signed, date, ts: ts || Date.now() };
    if (!named) p.eid = e.id;
    p.trip = trip;
    const keep = () => { S.settledPayments = (S.settledPayments || []).concat(p); };
    if (signed === balances(S.entries, S.payments).get(k).net) { settleUp(S, k); keep(); return { ok: true, amt: signed, left: 0, settled: true, all: true }; }
    if (signed === room.net) { settleTrip(S, trip, k); keep(); return { ok: true, amt: signed, left: 0, settled: true }; }
    S.payments = (S.payments || []).concat(p);
    return { ok: true, amt: signed, left: r2(room.net - signed), settled: false, id: p.id };
  }

  // after entries change (edited, deleted, settled one by one), part payments must never pay past zero: a person whose
  // payments now cover all that's left (or more) is settled up. an entry settled on its own uses up its part payments
  // itself (settleEntry), so what's still there after it is real money.
  // a named friend left with payments and nothing open because their entries were renamed, deleted or settled keeps them
  // while they don't even out: that money did change hands, and Balances shows it (rename them back, or merge, to net it off).
  // returns the keys that were squared off this way
  function reconcile(S) {
    if (!S.payments || !S.payments.length) return [];
    // an unnamed friend's entry that has since been given a name takes its part payments along
    S.payments.forEach((p) => {
      if ((p.who || '').trim()) return;
      const e = S.entries.find((x) => x.id === p.eid), n = e && (e.owedBy || '').trim();
      if (n) { p.who = n; delete p.eid; }
    });
    // a trip's payments stay within that trip: a trip that's gone, or whose part with the person is now covered (an entry
    // edited, deleted, settled or taken off the trip), lets them go as plain payments to that person, or settles that
    // trip's part when they cover it exactly, so no money is lost or paid twice
    if (Array.isArray(S.trips)) S.payments.forEach((p) => { if (p.trip && !S.trips.some((t) => t.id === p.trip)) delete p.trip; });
    const pairs = new Map();
    S.payments.forEach((p) => { if (p.trip) pairs.set(`${p.trip}\n${payKey(p)}`, [p.trip, payKey(p)]); });
    pairs.forEach(([trip, k]) => {
      const t = tripBalances(S.entries, S.payments, trip).get(k);
      if (t && t.owed && (t.owed > 0 ? t.paid < t.owed && t.paid >= 0 : t.paid > t.owed && t.paid <= 0)) return;
      if (t && t.owed && t.paid === t.owed) { settleTrip(S, trip, k); return; }
      S.payments.forEach((p) => { if (p.trip === trip && payKey(p) === k) delete p.trip; });
    });
    if (!S.payments.length) return [];
    const bs = balances(S.entries, S.payments), out = [];
    new Set(S.payments.map(payKey)).forEach((k) => {
      const b = bs.get(k);
      if (b && !b.items.length) {
        if (!b.net) retire(S, (p) => payKey(p) !== k); // even anyway: nothing left to show
        return;
      }
      // an entry running the other way (they paid you part, then a dinner they paid for) is a real new debt, not an overpayment
      const against = b && b.items.some((e) => (e.paidAll ? 1 : -1) * Math.sign(b.paid) < 0);
      if (!b || !b.items.length || !b.net || (!against && (b.owed > 0 ? b.paid >= b.owed : b.paid <= b.owed))) { settleUp(S, k); out.push(k); }
    });
    return out;
  }

  // anyone known by key k: a named friend on an entry (settled ones too), a part payment or a repeat
  function hasPerson(S, k) {
    const named = (x) => (x.owedBy || '').trim() && personKey(x) === k;
    return S.entries.some(named) || (S.payments || []).some((p) => payKey(p) === k) || (S.recurring || []).some(named);
  }
  // a friend renamed everywhere at once: their entries (settled ones too), part payments and repeats, so nothing is left
  // under the old name (favourites never name anyone). a name that's already another friend's, in any case or spacing,
  // merges the two. returns { ok, key, merged } or { error: 'empty' | 'none' | 'same' }
  function renamePerson(S, k, name) {
    const n = String(name == null ? '' : name).trim().slice(0, 40).trim();
    if (!n) return { error: 'empty' };
    const nk = n.toLowerCase();
    const es = S.entries.filter((e) => personKey(e) === k);
    const ps = (S.payments || []).filter((p) => payKey(p) === k);
    const rs = (S.recurring || []).filter((r) => (r.owedBy || '').trim() && personKey(r) === k);
    if (!es.length && !ps.length && !rs.length) return { error: 'none' };
    if (es.concat(rs).every((x) => x.owedBy === n) && ps.every((p) => p.who === n)) return { error: 'same' };
    const merged = nk !== k && hasPerson(S, nk);
    es.concat(rs).forEach((x) => { x.owedBy = n; });
    ps.forEach((p) => { p.who = n; delete p.eid; });
    (S.settledPayments || []).forEach((p) => { if (payKey(p) === k) { p.who = n; delete p.eid; } }); // so the CSV has one name for them
    return { ok: true, key: nk, merged };
  }

  // ----- CSV export: entries and part payments (squared off ones too), oldest first, ready for Excel or Sheets
  // the first 13 columns are the ones older exports had, so old spreadsheets still line up; new ones go at the end
  const CSV_HEAD = ['Date', 'Category', 'Description', 'Full bill', 'Split', 'Your share', 'Paid with', 'Who paid', 'Person',
    'Owed to you', 'You owe', 'Settled', 'Trip', 'Type', 'Paid to you', 'You paid'];
  // numbers stay plain numbers (whole ones for yen or won, dp 0); text is quoted when it must be, and text a
  // spreadsheet would run as a formula gets an apostrophe
  function csvCell(v, dp) {
    if (typeof v === 'number') return Number.isFinite(v) ? String(roundTo(v, dp)) : '';
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  // from and to (YYYY-MM-DD, to not included) limit it to a range; leave them out for everything
  function toCsv(S, range) {
    const from = (range && range.from) || '', to = (range && range.to) || '';
    const inside = (d) => (!from || d >= from) && (!to || d < to);
    const cats = S.categories || [], trips = S.trips || [], dp = decimals(S.settings && S.settings.currency);
    const catName = (id) => (cats.find((c) => c.id === id) || { name: 'Other' }).name;
    const dateOf = (x) => x.date || (x.ts ? ymd(new Date(x.ts)) : '');
    const rows = [];
    (S.entries || []).forEach((e) => {
      if (!inside(dateOf(e))) return;
      const trip = e.tripId && trips.find((t) => t.id === e.tripId);
      rows.push({ date: dateOf(e), ts: e.ts || 0, cells: [
        dateOf(e), catName(e.catId), e.note || '', e.total, e.custom ? 'custom' : e.split, e.share, MODES[e.mode] || '',
        e.paidAll ? 'Me' : e.iOwe ? 'Friend' : (e.custom || e.split > 1 ? 'Each their own' : 'Me'),
        e.owedBy || '', e.paidAll ? e.owedAmt : '', e.iOwe ? e.owedAmt : '', e.paidAll || e.iOwe ? (e.settled ? 'Yes' : 'No') : '',
        trip ? trip.name : '', 'Expense', '', '',
      ] });
    });
    (S.payments || []).concat(S.settledPayments || []).forEach((p) => {
      if (!inside(dateOf(p)) || !p.amt) return;
      const who = (p.who || '').trim();
      const toMe = p.amt > 0, amt = Math.abs(p.amt);
      const trip = p.trip && trips.find((t) => t.id === p.trip);
      rows.push({ date: dateOf(p), ts: p.ts || 0, cells: [
        dateOf(p), '', toMe ? `${who || 'A friend'} paid you` : `You paid ${who || 'a friend'}`, '', '', '', '', toMe ? 'Friend' : 'Me',
        who, '', '', '', trip ? trip.name : '', 'Payment', toMe ? amt : '', toMe ? '' : amt,
      ] });
    });
    rows.sort((a, b) => (a.date === b.date ? a.ts - b.ts : a.date < b.date ? -1 : 1));
    return '\ufeff' + [CSV_HEAD, ...rows.map((r) => r.cells)].map((r) => r.map((v) => csvCell(v, dp)).join(',')).join('\r\n') + '\r\n';
  }
  // kharcha-2026-12-31.csv for one day, kharcha-2026-12-26-to-2026-12-30.csv for a range (both days included)
  const csvName = (from, last) => `kharcha-${from}${last && last !== from ? `-to-${last}` : ''}.csv`;

  const api = {
    toCsv, csvCell, csvName, CSV_HEAD,
    personKey, payKey, balances, settleUp, settleEntry, recordPayment, reconcile, hasPerson, renamePerson, tripBalances, tripRoom, settleTrip, recordTripPayment,
    r2, uid, CURRENCIES, decimals, roundTo, pad, ymd, parseYmd, addDays, today0, weekStart, monthStart, dayDiff, firstGrapheme,
    MODES, DEFAULT_CATS, fresh, clean, droppedSome, logBudget, nextMonthly, nextWeekly, onWeekday, repeatAfter, repeatsDueBy, amountValue, isExpr, parseSms, shareOf, usualMode, repeatNext, daysLogged,
  };
  if (typeof window !== 'undefined') window.KharchaCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
