'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../js/voice.js');

const NAMES = [['🛺', 'Auto'], ['🚕', 'Cab'], ['🚇', 'Metro'], ['🍔', 'Food'], ['☕', 'Chai'], ['🛒', 'Groceries'],
  ['🛍️', 'Shopping'], ['🎬', 'Fun'], ['💡', 'Bills'], ['💊', 'Health'], ['📦', 'Other']];
const CATS = NAMES.map(([emoji, name]) => ({ id: name.toLowerCase(), emoji, name }));
const p = (text, extra) => V.parse(text, Object.assign({ categories: CATS }, extra));

function is(text, want, extra) {
  test(JSON.stringify(text), () => {
    const got = p(text, extra);
    assert.ok(got, 'expected a parse');
    for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], `${k} of ${JSON.stringify(text)}`);
  });
}

// the headline examples
is('auto 197 split 2', { amount: 197, split: 2, catId: 'auto', note: '' });
is('one ninety seven auto divided by two', { amount: 197, split: 2, catId: 'auto', note: '' });
is('uber 340', { amount: 340, split: 1, catId: 'cab', note: 'Uber' });
is('chai 20', { amount: 20, split: 1, catId: 'chai', note: '' });
is('lunch with rahul 600 between 3', { amount: 600, split: 3, catId: 'food', note: 'Lunch with rahul' });
is('do sau auto', { amount: 200, split: 1, catId: 'auto' });
is('groceries 1,240.50', { amount: 1240.5, split: 1, catId: 'groceries', note: '' });
is('120 plus 77 food', { amount: 197, catId: 'food', note: '' });
is('half of 300 cab', { amount: 300, split: 2, catId: 'cab', note: '' });
is('biryani at paradise 450 split 3', { amount: 450, split: 3, catId: 'food', note: 'Biryani at paradise' });

// amounts
is('rs 197 auto', { amount: 197 });
is('₹197 metro', { amount: 197, catId: 'metro' });
is('Rs.250 chai', { amount: 250 });
is('197 rupees cab', { amount: 197, note: '' });
is('98.5 for chai', { amount: 98.5, split: 1 });
is('two hundred for medicines', { amount: 200, catId: 'health' });
is('fifteen hundred shopping', { amount: 1500, catId: 'shopping' });
is('two thousand five hundred rent', { amount: 2500, catId: 'bills', note: 'Rent' });
is('two hundred and fifty pizza', { amount: 250, catId: 'food' });
is('fifty chai', { amount: 50, catId: 'chai' });
is('pachas chai', { amount: 50, catId: 'chai' });
is('sau rupaye auto', { amount: 100 });
is('dedh sau ka chai', { amount: 150, catId: 'chai' });
is('2k flipkart', { amount: 2000, catId: 'shopping', note: 'Flipkart' });
is('1,00,000 rent', { amount: 100000 });
is('2 samosa 40', { amount: 40, note: '2 samosa' });
is('120 + 77', { amount: 197 });
is('twenty five auto', { amount: 25 });
is('two fifty cab', { amount: 250 });

// splits
is('dinner 900 split by 3', { amount: 900, split: 3 });
is('cab 400 for 2 people', { amount: 400, split: 2, note: '' });
is('dinner for two 1200', { amount: 1200, split: 2, note: 'Dinner' });
is('chai for 20', { amount: 20, split: 1 });
is('movie 600 ÷2', { amount: 600, split: 2, catId: 'fun', note: 'Movie' });
is('movie 600 /3', { amount: 600, split: 3 });
is('aadha 300 auto', { amount: 300, split: 2 });
is('pizza 800 split 4 ways', { amount: 800, split: 4, note: 'Pizza' });
is('cab 200 split 99', { split: 50 });
is('auto 80', { split: 1 });
is('food 500 split', { amount: 500, split: 2 });
is('taxi 450 between three people', { amount: 450, split: 3, catId: 'cab', note: 'Taxi' });

// categories
is('autos 60', { catId: 'auto', note: '' });
is('🛺 90', { catId: 'auto' });
is('coffee at blue tokai 320', { catId: 'chai', note: 'Coffee at blue tokai' });
is('jio recharge 299', { catId: 'bills' });
is('something weird 100', { catId: null, note: 'Something weird' });
is('paradise 450', { catId: 'food-guess' }, { guess: (t) => (/paradise/i.test(t) ? 'food-guess' : null) });
test('synonym wins over guess', () => {
  assert.equal(p('uber 340', { guess: () => 'mine' }).catId, 'cab');
});
test('category missing from the list -> catId null', () => {
  const noCab = CATS.filter((c) => c.name !== 'Cab');
  const r = V.parse('uber 340', { categories: noCab });
  assert.equal(r.amount, 340);
  assert.equal(r.catId, null);
  assert.equal(r.note, 'Uber');
});
test('custom category names match', () => {
  const cats = [{ id: 'x1', emoji: '🐶', name: 'Dog food' }, { id: 'x2', emoji: '🍔', name: 'Food' }];
  assert.equal(V.parse('dog food 700', { categories: cats }).catId, 'x1');
});

test('a letter used as a category icon does not catch every phrase with that letter', () => {
  const cats = [{ id: 'm', emoji: 'M', name: 'Maid' }, ...CATS];
  assert.equal(V.parse('Metro 40', { categories: cats }).catId, 'metro');
  assert.equal(V.parse('maid 2000', { categories: cats }).catId, 'm');
});

// no amount
test('"nothing here" -> null', () => assert.equal(p('nothing here'), null));
test('empty -> null', () => { assert.equal(p(''), null); assert.equal(p(null), null); });
test('just a split -> null', () => assert.equal(p('auto split'), null));
test('note capped at 60 chars', () => {
  const r = p('auto 50 ' + 'very long words here '.repeat(10));
  assert.ok(r.note.length <= 60);
});

// speech wrapper
test('supported() false without SpeechRecognition', () => assert.equal(V.supported(), false));
test('listen() without support reports unsupported then ends', async () => {
  const seen = [];
  const h = V.listen({ onError: (c) => seen.push(c), onEnd: () => seen.push('end') });
  assert.equal(typeof h.stop, 'function');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(seen, ['unsupported', 'end']);
});

function fakeRecognition() {
  const made = [];
  class R { constructor() { made.push(this); } start() { this.started = true; } stop() { this.stopped = true; this.onend && this.onend(); } }
  return { R, made };
}
test('listen() picks the first alternative with an amount', () => {
  const { R, made } = fakeRecognition();
  globalThis.webkitSpeechRecognition = R;
  try {
    assert.equal(V.supported(), true);
    const out = [];
    V.listen({ onResult: (t) => out.push(t), onError: (c) => out.push('err:' + c), onEnd: () => out.push('end') });
    const rec = made[0];
    assert.equal(rec.lang, 'en-IN');
    assert.equal(rec.interimResults, true);
    assert.equal(rec.maxAlternatives, 3);
    rec.onresult({ resultIndex: 0, results: [[{ transcript: 'order key' }, { transcript: 'auto 197' }, { transcript: 'auto 190' }]] });
    rec.onend();
    assert.deepEqual(out, ['auto 197', 'end']);
  } finally { delete globalThis.webkitSpeechRecognition; }
});
test('listen() maps errors', () => {
  const { R, made } = fakeRecognition();
  globalThis.SpeechRecognition = R;
  try {
    const codes = [];
    for (const e of ['not-allowed', 'service-not-allowed', 'no-speech', 'network', 'language-not-supported', 'bad-grammar']) {
      V.listen({ onError: (c) => codes.push(c) });
      made[made.length - 1].onerror({ error: e });
    }
    assert.deepEqual(codes, ['denied', 'dictation', 'nothing', 'network', 'unsupported', 'other']);
  } finally { delete globalThis.SpeechRecognition; }
});
test('listen() with no result reports nothing; own stop() swallows aborted', () => {
  const { R, made } = fakeRecognition();
  globalThis.SpeechRecognition = R;
  try {
    const out = [];
    const h = V.listen({ onError: (c) => out.push(c), onEnd: () => out.push('end') });
    h.stop();
    assert.deepEqual(out, ['nothing', 'end']);
    const out2 = [];
    const h2 = V.listen({ onError: (c) => out2.push(c), onEnd: () => out2.push('end') });
    made[1].stop = function () { this.onerror({ error: 'aborted' }); this.onend(); };
    h2.stop();
    assert.deepEqual(out2, ['nothing', 'end']);
  } finally { delete globalThis.SpeechRecognition; }
});

test('listen() uses interim words when iPhone never marks a result final', () => {
  const { R, made } = fakeRecognition();
  globalThis.webkitSpeechRecognition = R;
  try {
    const out = [];
    V.listen({ onResult: (t) => out.push(t), onError: (c) => out.push('err:' + c), onEnd: () => out.push('end') });
    const rec = made[0];
    rec.onresult({ resultIndex: 0, results: [[{ transcript: 'auto' }]] });
    rec.onresult({ resultIndex: 0, results: [[{ transcript: 'auto 197 split 2' }]] });
    rec.onend();
    assert.deepEqual(out, ['auto 197 split 2', 'end']);
  } finally { delete globalThis.webkitSpeechRecognition; }
});
test('listen() delivers at once on a final result and stops listening', () => {
  const { R, made } = fakeRecognition();
  globalThis.webkitSpeechRecognition = R;
  try {
    const out = [];
    V.listen({ onResult: (t) => out.push(t), onEnd: () => out.push('end') });
    const res = [{ transcript: 'chai 20' }]; res.isFinal = true;
    made[0].onresult({ resultIndex: 0, results: [res] });
    assert.equal(made[0].stopped, true);
    assert.deepEqual(out, ['chai 20', 'end']);
  } finally { delete globalThis.webkitSpeechRecognition; }
});
test('listen() delivers after a pause even if the browser never ends', async () => {
  const { R, made } = fakeRecognition();
  globalThis.webkitSpeechRecognition = R;
  try {
    const out = [];
    V.listen({ pauseMs: 20, onResult: (t) => out.push(t), onEnd: () => out.push('end') });
    made[0].stop = function () { this.stopped = true; }; // a browser that never fires onend
    made[0].onresult({ resultIndex: 0, results: [[{ transcript: 'uber 340' }]] });
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(out, ['uber 340']);
    assert.equal(made[0].stopped, true);
  } finally { delete globalThis.webkitSpeechRecognition; }
});
test('listen() joins results split into pieces', () => {
  const { R, made } = fakeRecognition();
  globalThis.webkitSpeechRecognition = R;
  try {
    const out = [];
    V.listen({ onResult: (t) => out.push(t) });
    made[0].onresult({ resultIndex: 1, results: [[{ transcript: 'lunch with rahul' }], [{ transcript: '600 between 3' }]] });
    made[0].onend();
    assert.deepEqual(out, ['lunch with rahul 600 between 3']);
  } finally { delete globalThis.webkitSpeechRecognition; }
});


// "for N" is the price, not a split, when N is bigger than the other number
is('got 2 samosas for 40', { amount: 40, split: 1 });
is('bought 3 tickets for 900', { amount: 900, split: 1 });
is('dinner for two 900', { amount: 900, split: 2, catId: 'food' });
// a count that runs into hundred/thousand is part of the amount
is('dinner for two hundred', { amount: 200, split: 1, catId: 'food' });
is('split six hundred dinner', { amount: 600, split: 2, catId: 'food' });
is('split 3 1200 dinner', { amount: 1200, split: 3 });

// "split <amount> by <count>": the amount comes first
is('split 900 by 3', { amount: 900, split: 3 });
is('split 600 between 3 people dinner', { amount: 600, split: 3, catId: 'food', note: 'Dinner' });
is('split two hundred into 4', { amount: 200, split: 4 });
is('pizza 900 split it 3 ways', { amount: 900, split: 3, catId: 'food', note: 'Pizza' });
is('cab 300 split it between 3', { amount: 300, split: 3, note: '' });
is('pizza 900 split it', { amount: 900, split: 2, note: 'Pizza' });

// "<count> log/people" without "for"/"between"
is('auto ke 150 do log', { amount: 150, split: 2, catId: 'auto', note: '' });
is('dinner 600 teen log', { amount: 600, split: 3, catId: 'food', note: 'Dinner' });
is('900 3 people', { amount: 900, split: 3 });
is('300 people', { amount: 300, split: 1 });
is('dinner with 4 friends 2000', { amount: 2000, split: 1 });

// "for <count> <unit>" is how much you bought, not a split
is('hotel 6000 for 2 nights', { amount: 6000, split: 1, note: 'Hotel 2 nights' });
is('parking 50 for 3 hours', { amount: 50, split: 1 });
is('movie 600 for 2 tickets', { amount: 600, split: 1 });

// a lone number before log/people is still the price
is('chai 20 log', { amount: 20, split: 1, note: '' });
is('auto 30 people', { amount: 30, split: 1 });

// "for three of us" is the split, and "of us" stays out of the note
is('lunch 450 for three of us', { amount: 450, split: 3, catId: 'food', note: 'Lunch' });

// ---------- Hindi / Hinglish numbers ----------
// 1 to 50, with the spellings people and iPhone dictation produce
is('auto ke pachees', { amount: 25, split: 1, catId: 'auto', note: '' });
is('auto pachchis', { amount: 25, catId: 'auto' });
is('auto pachis', { amount: 25 });
is('chai ikkis', { amount: 21, catId: 'chai' });
is('chai ikkees', { amount: 21 });
is('baais metro', { amount: 22, catId: 'metro' });
is('teis', { amount: 23 });
is('chaubees auto', { amount: 24 });
is('chhabbis', { amount: 26 });
is('sattais chai', { amount: 27 });
is('atthais', { amount: 28 });
is('untees', { amount: 29 });
is('tees auto', { amount: 30 });
is('battees', { amount: 32 });
is('paintees cab', { amount: 35, catId: 'cab' });
is('chhattis', { amount: 36 });
is('untalis', { amount: 39 });
is('chaalis auto', { amount: 40 });
is('bayalis', { amount: 42 });
is('paintalis chai', { amount: 45, catId: 'chai' });
is('unchaas', { amount: 49 });
is('pachaas metro', { amount: 50, catId: 'metro' });
is('unnees chai', { amount: 19 });
is('unees chai', { amount: 19 });
is('pandra auto', { amount: 15 });
is('gyarah chai', { amount: 11 });
is('dus chai', { amount: 10 });
test('every Hindi number from 21 to 50 reads as itself', () => {
  const said = ['ikkis', 'baais', 'teis', 'chaubis', 'pachchis', 'chhabbis', 'sattais', 'atthais', 'untees', 'tees',
    'iktees', 'battees', 'taintees', 'chauntees', 'paintees', 'chhattees', 'saintees', 'adtees', 'untalis', 'chalis',
    'iktalis', 'bayalis', 'taintalis', 'chavalis', 'paintalis', 'chhiyalis', 'saintalis', 'adtalis', 'unchas', 'pachas'];
  said.forEach((w, k) => assert.equal(p('auto ' + w).amount, 21 + k, w));
});
// Hindi words don't add up like English ones: "pachees paanch log" is 25 for five people
is('dinner pachaas paanch log', { amount: 50, split: 5 });
is('pachees paanch', { amount: 25 });

// 51 to 99
is('chai pachpan', { amount: 55, catId: 'chai' });
is('metro sattar', { amount: 70, catId: 'metro' });
is('metro sattr', { amount: 70 });
is('auto pachhattar', { amount: 75 });
is('assi rupaye chai', { amount: 80, catId: 'chai' });
is('nabbe auto', { amount: 90 });
is('ninyanve', { amount: 99 });
is('ninyaanve chai', { amount: 99 });
is('chhappan bhog', { amount: 56, note: 'Bhog' });
test('every Hindi number from 51 to 99 reads as itself', () => {
  const said = ['ikyavan', 'bavan', 'tirpan', 'chauvan', 'pachpan', 'chhappan', 'sattavan', 'atthavan', 'unsath', null,
    'iksath', 'basath', 'tirsath', 'chausath', 'painsath', 'chhiyasath', 'sadsath', 'adsath', 'unhattar', 'sattar',
    'ikhattar', 'bahattar', 'tihattar', 'chauhattar', 'pachhattar', 'chhihattar', 'sathattar', 'athattar', 'unaasi', 'assi',
    'ikyasi', 'bayasi', 'tirasi', 'chaurasi', 'pachasi', 'chhiyasi', 'sattasi', 'athasi', 'navasi', 'nabbe',
    'ikyanve', 'banve', 'tiranve', 'chauranve', 'pachanve', 'chhiyanve', 'sattanve', 'atthanve', 'ninyanve'];
  said.forEach((w, k) => { if (w) assert.equal(p('auto ' + w).amount, 51 + k, w); });
});

// sau, hazaar, lakh and how they join up
is('do sau pachaas auto', { amount: 250, catId: 'auto' });
is('teen sau pachees dinner', { amount: 325, catId: 'food' });
is('ek sau assi chai', { amount: 180 });
is('ek hazaar do sau shopping', { amount: 1200, catId: 'shopping' });
is('das hazaar rent', { amount: 10000, catId: 'bills' });
is('paanch hajaar groceries', { amount: 5000 });
is('do hazaar paanch sau', { amount: 2500 });
is('pachees hazaar', { amount: 25000 });
is('ek lakh', { amount: 100000 });
is('do lakh pachaas hazaar', { amount: 250000 });
is('dedh laakh', { amount: 150000 });
is('nau sau', { amount: 900 });
is('saat sau', { amount: 700 });
is('saath sau', { amount: 700 }); // "saat sau" heard with an h; nobody says sixty hundred
is('saath hazaar', { amount: 60000 });
is('sau rupay', { amount: 100 });

// dedh, dhai, saade, sava, paune
is('dinner dedh sau', { amount: 150, catId: 'food' });
is('dhai sau auto', { amount: 250, catId: 'auto' });
is('saade teen sau dinner', { amount: 350, catId: 'food' });
is('sadhe teen sau', { amount: 350 });
is('saade paanch hazaar rent', { amount: 5500 });
is('saade das hazaar', { amount: 10500 });
is('sava sau chai', { amount: 125, catId: 'chai' });
is('sava do sau', { amount: 225 });
is('sawa teen hazaar', { amount: 3250 });
is('paune do sau', { amount: 175 });
is('paune sau auto', { amount: 75 });
is('paune teen hazaar', { amount: 2750 });
is('dedh hazaar shopping', { amount: 1500, catId: 'shopping' });
is('dhai hazaar', { amount: 2500 });
is('dedh lakh', { amount: 150000 });
is('do hazaar dhai sau', { amount: 2250 });
is('ek hazaar saade teen sau', { amount: 1350 });
// a fraction word with no hundred or thousand after it is not a number
is('saade teen 400', { amount: 400 });
is('sava 300', { amount: 300 });

// Devanagari digits, from iPhone dictation with a Hindi keyboard
is('auto १९७', { amount: 197, catId: 'auto' });
is('चाय २०', { amount: 20 });
is('₹१,२४०.५० groceries', { amount: 1240.5, catId: 'groceries' });
is('dinner ९०० split ३', { amount: 900, split: 3, catId: 'food' });
is('cab ४५०।', { amount: 450, catId: 'cab', note: '' });

// Devanagari number words
is('auto पच्चीस', { amount: 25, catId: 'auto' });
is('chai बीस', { amount: 20, catId: 'chai' });
is('ऑटो सत्तर', { amount: 70 });
is('निन्यानवे', { amount: 99 });
is('दो सौ पचास auto', { amount: 250, catId: 'auto' });
is('डेढ़ सौ chai', { amount: 150, catId: 'chai' }); // ढ़ with its dot
is('ढाई सौ', { amount: 250 });
is('साढ़े तीन सौ', { amount: 350 });
is('सवा सौ', { amount: 125 });
is('पौने दो सौ', { amount: 175 });
is('दस हज़ार rent', { amount: 10000, catId: 'bills' });
is('दस हजार', { amount: 10000 });
is('पाँच हज़ार', { amount: 5000 }); // ँ and ं both
is('एक लाख', { amount: 100000 });
is('सौ', { amount: 100 });
is('अड़तीस', { amount: 38 });
test('every Devanagari number from 1 to 99 reads as itself', () => {
  const said = ['एक', null, 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह',
    'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस',
    'उनतीस', 'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस', 'चालीस',
    'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास', 'पचास',
    'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ', 'साठ', 'इकसठ', 'बासठ', 'तिरसठ',
    'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर', 'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर',
    'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी', 'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी',
    'सत्तासी', 'अट्ठासी', 'नवासी', 'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे',
    'अट्ठानवे', 'निन्यानवे'];
  assert.equal(said.length, 99);
  said.forEach((w, k) => { if (w) assert.equal(p('auto ' + w).amount, 1 + k, w); });
});
// दो is also "give": a number only before सौ/हज़ार, or as a count of people
test('"चाय दो" (give tea) has no amount', () => assert.equal(p('चाय दो'), null));

// Hinglish glue words
is('chai bees rupay', { amount: 20, catId: 'chai', note: '' });
is('chai bees rupye', { amount: 20, note: '' });
is('auto 60 rupiye', { amount: 60, note: '' });
is('auto ka pachees hua', { amount: 25, catId: 'auto', note: '' });
is('chai pachees ka', { amount: 25, note: '' });
is('hotel teen hazaar do raat ke liye', { amount: 3000, split: 1, note: 'Hotel do raat' });
is('rahul ke saath lunch 400', { amount: 400, split: 1, note: 'Rahul ke saath lunch' });
is('do sau rupay ka petrol', { amount: 200, note: 'Petrol' });
// splits said in Hinglish
is('dinner dedh sau split do', { amount: 150, split: 2, catId: 'food', note: 'Dinner' });
is('dinner dedh sau split kar do', { amount: 150, split: 2, note: 'Dinner' });
is('dinner 600 split karo', { amount: 600, split: 2, note: 'Dinner' });
is('dinner 600 split karo teen log mein', { amount: 600, split: 3, note: 'Dinner' });
is('dinner 600 split kar do teen log', { amount: 600, split: 3, note: 'Dinner' });
is('split karo dinner 600 teen log', { amount: 600, split: 3, note: 'Dinner' });
is('dinner 600 teen logon mein split karo', { amount: 600, split: 3, note: 'Dinner' });
is('dinner 900 teen logon mein baant do', { amount: 900, split: 3, note: 'Dinner' });
is('auto ke 150 do logon mein', { amount: 150, split: 2, catId: 'auto', note: '' });
is('do log ka dinner paanch sau', { amount: 500, split: 2, catId: 'food', note: 'Dinner' });
is('split kar do log mein 400', { amount: 400, split: 2 });
is('pizza 800 aadha aadha', { amount: 800, split: 2, note: 'Pizza' });
is('aadha dhai sau auto', { amount: 250, split: 2, catId: 'auto' });
is('chai split karo for 20', { amount: 20, split: 2 });
// English "do" is still a word, not 2
is('do it 500', { amount: 500, split: 1, note: 'Do it' });
is('and do 500 cab', { amount: 500, split: 1 });
test('"what do i owe" has no amount', () => assert.equal(p('what do i owe'), null));

// Hindi glue and spends written in Devanagari
is('ऑटो के पच्चीस रुपये', { amount: 25, split: 1, catId: 'auto', note: '' });
is('चाय बीस रुपए', { amount: 20, catId: 'chai', note: '' });
is('डिनर डेढ़ सौ स्प्लिट कर दो', { amount: 150, split: 2, catId: 'food', note: 'डिनर' });
is('खाना ६०० तीन लोगों में बांट दो', { amount: 600, split: 3, catId: 'food', note: 'खाना' });
is('दो लोग का डिनर पांच सौ', { amount: 500, split: 2, catId: 'food' });
is('आधा तीन सौ ऑटो', { amount: 300, split: 2, catId: 'auto' });
is('दवाई २५० के लिए', { amount: 250, catId: 'health', note: 'दवाई' });
is('रु. 300 सब्ज़ी', { amount: 300, catId: 'groceries' });
is('मेट्रो चालीस', { amount: 40, catId: 'metro', note: '' });
is('बिजली का बिल दो हज़ार', { amount: 2000, catId: 'bills' });

// words that are also ordinary words, when they can only be the price
is('do rupay ki toffee', { amount: 2, note: 'Toffee' });
is('auto saath rupay', { amount: 60, catId: 'auto', note: '' });
is('chai nau rupaye', { amount: 9, catId: 'chai' });
is('auto saath', { amount: 60, catId: 'auto', note: '' });
is('metro nau', { amount: 9, catId: 'metro' });
is('rahul ke saath lunch 400', { amount: 400, note: 'Rahul ke saath lunch' });
test('"lunch rahul ke saath" with no price has no amount', () => assert.equal(p('lunch rahul ke saath'), null));
test('"chai do" (give tea) has no amount', () => assert.equal(p('chai do'), null));
test('"chhai" is chai misheard, not six', () => assert.equal(p('chhai'), null));

// crore is a scale like lakh, not a note: "1 crore" was logged as ₹1
is('flat 1.5 crore', { amount: 15000000, note: 'Flat' });
is('2 crore 50 lakh flat', { amount: 25000000 });

// rupees and paise said together are one amount: "100 rupees 50 paise" was ₹100 with "50 paise" as the note
is('100 rupees 50 paise food', { amount: 100.5, catId: 'food', note: '' });
is('auto 45 rupaye pachaas paise split 2', { amount: 45.5, split: 2, catId: 'auto' });

// "split" with no count: flagged so the app asks how many, instead of guessing
is('dinner 900 split', { amount: 900, askSplit: true, catId: 'food', note: 'Dinner' });
is('split 900', { amount: 900, askSplit: true });
is('dinner split 900', { amount: 900, askSplit: true, catId: 'food', note: 'Dinner' });
is('900 baant do', { amount: 900, askSplit: true, note: '' });
is('खाना ६०० बांट दो', { amount: 600, askSplit: true, catId: 'food' });
is('auto 300 split kar do', { amount: 300, askSplit: true, catId: 'auto', note: '' });
is('dinner 600 split karo', { amount: 600, askSplit: true, note: 'Dinner' });
is('pizza 900 split it', { amount: 900, askSplit: true, note: 'Pizza' });
is('divide 900', { amount: 900, askSplit: true, note: '' });
is('dinner 900 divide', { amount: 900, askSplit: true, note: 'Dinner' });
is('split 30 chai', { amount: 30, askSplit: true, catId: 'chai' });
test('"split 2" alone is still no amount', () => assert.equal(p('split 2'), null));
test('"split kar do" alone is still no amount', () => assert.equal(p('split kar do'), null));
// with a count, nothing changes and nothing is asked
is('auto 197 split 2', { amount: 197, split: 2, askSplit: false });
is('dinner 900 split 2', { amount: 900, split: 2, askSplit: false, note: 'Dinner' });
is('teen log 900', { amount: 900, split: 3, askSplit: false });
is('900 do logon mein', { amount: 900, split: 2, askSplit: false });
is('dinner for 2 900', { amount: 900, split: 2, askSplit: false, note: 'Dinner' });
is('900 baant do log', { amount: 900, split: 2, askSplit: false });
is('dinner 900 baant do teen log', { amount: 900, split: 3, askSplit: false, note: 'Dinner' });
is('dinner dedh sau split do', { amount: 150, split: 2, askSplit: false });
is('split 900 by 3', { amount: 900, split: 3, askSplit: false });
is('divide 900 by 3', { amount: 900, split: 3, askSplit: false });
is('one ninety seven auto divided by two', { amount: 197, split: 2, askSplit: false, catId: 'auto' });
is('900 aadha', { amount: 900, split: 2, askSplit: false });
is('hotel 6000 for 2 nights', { amount: 6000, split: 1, askSplit: false });
is('chai 20', { amount: 20, split: 1, askSplit: false });
// every way of saying rupees takes its paise along, Hindi spellings and Devanagari too
is('chai 100 rupye 50 paise', { amount: 100.5, catId: 'chai', note: '' });
is('auto 40 rupaiya 50 paisa', { amount: 40.5, catId: 'auto', note: '' });
is('पांच सौ रुपये पचास पैसे', { amount: 500.5, note: '' });
