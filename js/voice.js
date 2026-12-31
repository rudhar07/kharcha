/* Kharcha voice add: speech -> text in the browser (no server), then text -> entry fields.
   KharchaVoice.supported() -> boolean
   KharchaVoice.listen({ lang, onResult(text), onError(code), onEnd() }) -> { stop() }
     error codes: 'denied' | 'nothing' | 'network' | 'unsupported' | 'other'
   KharchaVoice.parse(text, { categories: [{ id, name, emoji }], guess(text) -> catId|null })
     -> { amount, split, askSplit, catId, note } or null when no amount is heard.
   Pure parsing, no dependencies. */
(function (root) {
  'use strict';

  // ---------- number words ----------
  var SMALL = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  };
  // Hindi numbers as people say them and phones spell them, value -> spellings.
  // Each is one word: they don't join up like "twenty five" ("pachees paanch" is not 30).
  var HINDI_LIST = [
    [1, 'ek'], [2, 'do'], [3, 'teen'], [4, 'char chaar'], [5, 'paanch panch paach'],
    [6, 'chhe chhah chha che chah'], [7, 'saat'], [8, 'aath aat'], [9, 'nau nao'],
    [10, 'das dus'], [11, 'gyarah gyaarah gyara gyaara igyarah'], [12, 'barah baarah baara'],
    [13, 'terah'], [14, 'chaudah chauda chodah'], [15, 'pandrah pandra pandhra pundrah'],
    [16, 'solah sola solaa'], [17, 'satrah satra sattrah'], [18, 'atharah athara attharah atthara athaarah'],
    [19, 'unnis unis unnees unees'], [20, 'bees'],
    [21, 'ikkis ikkees ikis ekkis ikkis'], [22, 'baais bais baees baaees baayis'],
    [23, 'teis teyis teish taeis teees'], [24, 'chaubis chaubees chobis chaubish'],
    [25, 'pachchis pachees pachis pachchees pacchis pachhis pachiss'],
    [26, 'chhabbis chhabbees chabbis chhabis chabis'], [27, 'sattais sattaees sataees sataais sattaes'],
    [28, 'atthais athais atthaees athaees athaes'], [29, 'untees unatees untis unattis'],
    [30, 'tees'], [31, 'iktees iktis ikattis ekattis ikattees'], [32, 'battees battis batees batis'],
    [33, 'taintees taintis tentis tetis taitees'], [34, 'chauntees chauntis chontis chautis chautees'],
    [35, 'paintees paintis pentis paitis paitees'], [36, 'chhattees chhattis chattis chhatis chatis'],
    [37, 'saintees saintis sentis saitis saitees'], [38, 'adtees adtis artees athtees athtis'],
    [39, 'untalis untaalis untaalees untalees'], [40, 'chalis chaalis chalees chaalees'],
    [41, 'iktalis iktaalis iktalees iktaalees ikatalis'], [42, 'bayalis bayaalis bayalees beyalis byalis'],
    [43, 'taintalis taintaalis tentalis taitalis tetalis tetaalis'],
    [44, 'chavalis chauvalis chavaalis chawalis chauwalis chaualis'],
    [45, 'paintalis paintaalis pentalis paitalis pantalis'],
    [46, 'chhiyalis chhiyaalis chiyalis chhiyalees chhayalis'],
    [47, 'saintalis saintaalis sentalis saitalis'], [48, 'adtalis adtaalis artalis artaalis athtalis'],
    [49, 'unchas unchaas unanchas'], [50, 'pachas pachaas pachass'],
    [51, 'ikyavan ikyaavan ikyawan ikyaawan ekyavan'], [52, 'bavan baavan bawan baawan'],
    [53, 'tirpan tirepan tirpann trepan'], [54, 'chauvan chauwan chovan chowan'], [55, 'pachpan pachpann'],
    [56, 'chhappan chappan chhapan'], [57, 'sattavan sattaavan sattawan sattaawan'],
    [58, 'atthavan atthaavan athavan athawan atthawan'], [59, 'unsath unsaath unasath'],
    [60, 'saath'], [61, 'iksath iksaath ekasath ikasath'], [62, 'basath baasath baasaath'],
    [63, 'tirsath tirsaath tresath'], [64, 'chausath chausaath chonsath chaunsath'],
    [65, 'painsath painsaath pensath'], [66, 'chhiyasath chhiyaasath chiyasath chhiyasaath'],
    [67, 'sadsath sadsaath sarsath'], [68, 'adsath adsaath arsath athsath'],
    [69, 'unhattar unattar'], [70, 'sattar sattr sattur'], [71, 'ikhattar ikattar ekhattar'],
    [72, 'bahattar bahatar'], [73, 'tihattar tehattar tihatar'], [74, 'chauhattar chohattar chauhatar'],
    [75, 'pachhattar pachattar pachhatar pachahattar'], [76, 'chhihattar chihattar chhiyattar'],
    [77, 'sathattar satattar satahattar sathhattar'], [78, 'athattar athhattar athahattar'],
    [79, 'unaasi unasi unnasi unyasi'], [80, 'assi assee'], [81, 'ikyasi ikyaasi ikkyasi'],
    [82, 'bayasi bayaasi biyasi'], [83, 'tirasi tiraasi tiryasi'], [84, 'chaurasi chauraasi chorasi'],
    [85, 'pachasi pachaasi pachyasi'], [86, 'chhiyasi chhiyaasi chiyasi'], [87, 'sattasi sattaasi'],
    [88, 'athasi athaasi atthasi atthaasi'], [89, 'navasi navaasi nawasi'],
    [90, 'nabbe nabbey nabbay nabe'], [91, 'ikyanve ikyaanve ikyanbe ikkyanve'],
    [92, 'banve baanve baanbe banbe'], [93, 'tiranve tiraanve tiranbe'],
    [94, 'chauranve chauraanve chouranve'], [95, 'pachanve pachaanve pachanbe pachaanbe'],
    [96, 'chhiyanve chhiyaanve chiyanve'], [97, 'sattanve sattaanve sattanbe'],
    [98, 'atthanve atthaanve athanve athaanve'], [99, 'ninyanve ninyaanve ninyanbe ninnyanve neenyanve'],
    [1.5, 'dedh dedhh dhedh dedth'], [2.5, 'dhai dhaai dhaayi'],
  ];
  // The same in Devanagari, for iPhone dictation with a Hindi keyboard (written without nukta, ँ as ं: see devaFold)
  var DEVA_LIST = [
    [1, 'एक'], [2, 'दो'], [3, 'तीन'], [4, 'चार'], [5, 'पांच पाच'], [6, 'छह छः छे छै'], [7, 'सात'], [8, 'आठ'],
    [9, 'नौ'], [10, 'दस'], [11, 'ग्यारह ग्यारा'], [12, 'बारह बारा'], [13, 'तेरह'], [14, 'चौदह'],
    [15, 'पंद्रह पन्द्रह पंदरह'], [16, 'सोलह'], [17, 'सत्रह'], [18, 'अठारह'], [19, 'उन्नीस उनीस'], [20, 'बीस'],
    [21, 'इक्कीस'], [22, 'बाईस बाइस'], [23, 'तेईस तेइस'], [24, 'चौबीस'], [25, 'पच्चीस पचीस'],
    [26, 'छब्बीस'], [27, 'सत्ताईस सत्ताइस'], [28, 'अट्ठाईस अठाईस अट्ठाइस'], [29, 'उनतीस उन्तीस'],
    [30, 'तीस'], [31, 'इकतीस इकत्तीस'], [32, 'बत्तीस'], [33, 'तैंतीस तेंतीस'], [34, 'चौंतीस चौतीस'],
    [35, 'पैंतीस पेंतीस'], [36, 'छत्तीस'], [37, 'सैंतीस सेंतीस'], [38, 'अडतीस'], [39, 'उनतालीस उन्तालीस'],
    [40, 'चालीस'], [41, 'इकतालीस'], [42, 'बयालीस ब्यालीस'], [43, 'तैंतालीस तेंतालीस'],
    [44, 'चवालीस चौवालीस चौआलीस'], [45, 'पैंतालीस पेंतालीस'], [46, 'छियालीस छयालीस'],
    [47, 'सैंतालीस सेंतालीस'], [48, 'अडतालीस'], [49, 'उनचास उन्चास'], [50, 'पचास'],
    [51, 'इक्यावन इकयावन'], [52, 'बावन'], [53, 'तिरेपन तिरपन'], [54, 'चौवन चव्वन'], [55, 'पचपन'],
    [56, 'छप्पन'], [57, 'सत्तावन'], [58, 'अट्ठावन अठावन'], [59, 'उनसठ'], [60, 'साठ'],
    [61, 'इकसठ'], [62, 'बासठ'], [63, 'तिरसठ तिरेसठ'], [64, 'चौंसठ चौसठ'], [65, 'पैंसठ पेंसठ'],
    [66, 'छियासठ'], [67, 'सडसठ सरसठ'], [68, 'अडसठ'], [69, 'उनहत्तर उनत्तर'], [70, 'सत्तर'],
    [71, 'इकहत्तर'], [72, 'बहत्तर'], [73, 'तिहत्तर'], [74, 'चौहत्तर'], [75, 'पचहत्तर पचत्तर'],
    [76, 'छिहत्तर छियत्तर'], [77, 'सतहत्तर सतत्तर'], [78, 'अठहत्तर अठत्तर'], [79, 'उन्यासी उनासी उनयासी'],
    [80, 'अस्सी'], [81, 'इक्यासी'], [82, 'बयासी'], [83, 'तिरासी'], [84, 'चौरासी'], [85, 'पचासी'],
    [86, 'छियासी'], [87, 'सत्तासी'], [88, 'अट्ठासी अठासी'], [89, 'नवासी'], [90, 'नब्बे'],
    [91, 'इक्यानवे इक्यानबे'], [92, 'बानवे बानबे'], [93, 'तिरानवे तिरानबे'], [94, 'चौरानवे चौरानबे'],
    [95, 'पचानवे पचानबे'], [96, 'छियानवे छियानबे'], [97, 'सत्तानवे सत्तानबे'],
    [98, 'अट्ठानवे अट्ठानबे अठानवे'], [99, 'निन्यानवे निन्यानबे निनानवे'],
    [1.5, 'डेढ'], [2.5, 'ढाई'],
  ];
  // क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़ -> without the dot (phones write both), ँ -> ं
  function devaFold(s) {
    return s
      .replace(/[\u0958-\u095f]/g, function (c) { return 'कखगजडढफय'.charAt(c.charCodeAt(0) - 0x0958); })
      .replace(/\u093c/g, '')
      .replace(/\u0901/g, '\u0902');
  }
  var HINDI = {};
  HINDI_LIST.concat(DEVA_LIST).forEach(function (row) {
    row[1].split(' ').forEach(function (w) { HINDI[devaFold(w)] = row[0]; });
  });
  // Words that are also ordinary words ("do", "saath" = with): numbers only before sau/hundred/thousand.
  var AMBIGUOUS = { do: 1, saath: 1, nau: 1, nao: 1, che: 1, chah: 1, dedh: 1, dedhh: 1, dhedh: 1, dedth: 1, dhai: 1, dhaai: 1, dhaayi: 1, a: 1,
    'दो': 1, 'डेढ': 1, 'ढाई': 1 };
  // "saade teen sau" = 350, "sava do sau" = 225, "paune do sau" = 175: a quarter or half on the number after,
  // only when a sau/hazaar/lakh follows. Alone before one, "sava sau" = 125 and "paune sau" = 75.
  var FRACTION = { saade: 0.5, sade: 0.5, saadhe: 0.5, sadhe: 0.5, saadey: 0.5, saare: 0.5,
    sava: 0.25, savaa: 0.25, sawa: 0.25, swa: 0.25, paune: -0.25, pone: -0.25, paone: -0.25, poune: -0.25,
    'साढे': 0.5, 'सवा': 0.25, 'पौने': -0.25 };
  var FRACTION_ALONE = { sava: 1.25, savaa: 1.25, sawa: 1.25, swa: 1.25, paune: 0.75, pone: 0.75, paone: 0.75, poune: 0.75,
    'सवा': 1.25, 'पौने': 0.75 };
  var SCALE = { hundred: 100, sau: 100, thousand: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, hazzar: 1000, k: 1000,
    lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000, laakh: 100000,
    crore: 10000000, crores: 10000000, karod: 10000000, karor: 10000000,
    'सौ': 100, 'हजार': 1000, 'लाख': 100000, 'करोड': 10000000 };
  function kindOf(v) {
    if (v < 10) return 'ones';
    if (v < 20) return 'teen';
    if (v < 100 && v % 10 === 0) return 'tens';
    if (v < 100) return 'compound';
    return 'big';
  }

  // "saath" (with) and "nau" alone are numbers only when nothing else in what was said is: "auto saath" = 60,
  // but not after ke/ki/ka ("rahul ke saath")
  var LOOSE = { saath: 1, nau: 1, nao: 1 };
  var POSTPOSITION = { ke: 1, ki: 1, ka: 1 };

  function wordAt(toks, i, blocked, loose) {
    var t = toks[i];
    var m = /^(\d+(?:\.\d+)?)(k)?$/.exec(t);
    if (m) {
      var v = parseFloat(m[1]) * (m[2] ? 1000 : 1);
      return { v: v, kind: kindOf(v), digit: true };
    }
    var nextScale = toks[i + 1] != null && SCALE[toks[i + 1]] != null;
    if (t === 'a' && nextScale) return { v: 1, kind: 'ones' };
    if (FRACTION[t] != null) {
      var nx = toks[i + 1] != null && !(blocked && blocked[i + 1]) && SCALE[toks[i + 1]] == null ? wordAt(toks, i + 1, blocked) : null;
      if (nx && !nx.span && Number.isInteger(nx.v) && nx.v > 0 && SCALE[toks[i + 2]] != null && !(blocked && blocked[i + 2])) {
        return { v: nx.v + FRACTION[t], kind: 'ones', hi: true, span: 2 };
      }
      if (FRACTION_ALONE[t] != null && nextScale) return { v: FRACTION_ALONE[t], kind: 'ones', hi: true };
      return null;
    }
    var n = numWord(t);
    if (n) {
      // before rupees it's a price: "do rupay", "saath rupaye"
      if (AMBIGUOUS[t] && !nextScale && !RUPEES[toks[i + 1]] && toks[i + 1] !== 'rs' &&
          !(loose && LOOSE[t] && !POSTPOSITION[toks[i - 1]])) return null;
      // nobody says "sixty hundred": "saath sau" is "saat sau" (700) heard with an h
      if (t === 'saath' && SCALE[toks[i + 1]] === 100) return { v: 7, kind: 'ones', hi: true };
      return { v: n.v, kind: kindOf(n.v), hi: n.hi };
    }
    return null;
  }

  function numWord(t) {
    if (Object.prototype.hasOwnProperty.call(SMALL, t)) return { v: SMALL[t], hi: false };
    if (Object.prototype.hasOwnProperty.call(HINDI, t)) return { v: HINDI[t], hi: true };
    return null;
  }

  // Longest number phrase starting at i, not crossing blocked tokens. -> { value, end } | null
  function readNumber(toks, i, blocked, loose) {
    var total = 0, cur = 0, last = null, lastDigit = false, lastHi = false, lastScale = Infinity, colloq = false, j = i;
    while (j < toks.length && !blocked[j]) {
      var t = toks[j];
      if (t === 'and' && last === 'scale' && j + 1 < toks.length && !blocked[j + 1] && wordAt(toks, j + 1, blocked)) { j++; continue; }
      var w = wordAt(toks, j, blocked, loose);
      var sc = SCALE[t];
      if (w) {
        if (last === null || last === 'scale') {
          if (last === 'scale' && w.v >= lastScale) break;
          cur += w.v;
          last = w.kind;
        } else if (lastDigit || w.digit || lastHi || w.hi) {
          break;
        } else if (last === 'tens' && w.kind === 'ones') {
          cur += w.v;
          last = 'compound';
        } else if (!colloq && cur < 100 && (last === 'ones' || last === 'teen' || last === 'compound') &&
                   (w.kind === 'tens' || w.kind === 'teen' || w.kind === 'compound')) {
          // "one ninety seven" = 197, "two fifty" = 250, "fifteen fifty" = 1550
          cur = cur * 100 + w.v;
          last = w.kind === 'tens' ? 'tens' : 'compound';
          colloq = true;
        } else {
          break;
        }
        lastDigit = !!w.digit;
        lastHi = !!w.hi;
        if (w.span) j += w.span - 1;
      } else if (sc != null && (t !== 'k' || last !== null)) {
        if (sc === 100) {
          if (last === 'scale' && lastScale <= 100) break;
          cur = (cur || 1) * 100;
        } else {
          if (last === 'scale' && lastScale <= sc) break;
          total += (cur || 1) * sc;
          cur = 0;
        }
        last = 'scale';
        lastScale = sc;
        lastDigit = false;
        lastHi = false;
      } else {
        break;
      }
      j++;
    }
    if (j === i || last === null) return null;
    // don't swallow a trailing "and"
    return { value: total + cur, end: j };
  }

  // A single-token count, for splits ("2", "two", "teen").
  function countAt(toks, i, blocked) {
    if (i >= toks.length || blocked[i]) return null;
    var t = toks[i];
    if (toks[i + 1] != null && SCALE[toks[i + 1]] != null) return null; // "two hundred" is an amount, not two people
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    var w = numWord(t);
    if (w && !AMBIGUOUS[t] && Number.isInteger(w.v) && w.v > 0) return w.v;
    if (t === 'do' || t === 'दो') return 2; // "split do" — fine here, a split count is never a verb
    return null;
  }

  // ---------- categories ----------
  var SYNONYMS = {
    auto: ['rickshaw', 'rikshaw', 'riksha', 'rick', 'auto', 'tuktuk'],
    cab: ['uber', 'ola', 'rapido', 'taxi', 'cab'],
    metro: ['metro', 'train', 'local'],
    food: ['food', 'lunch', 'dinner', 'breakfast', 'brunch', 'snack', 'snacks', 'biryani', 'pizza', 'burger', 'swiggy', 'zomato', 'khana', 'thali', 'dosa', 'samosa', 'momos'],
    chai: ['chai', 'tea', 'coffee', 'cutting'],
    groceries: ['grocery', 'groceries', 'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'vegetables', 'veggies', 'sabzi', 'sabji', 'milk', 'doodh', 'kirana'],
    shopping: ['shopping', 'amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'clothes'],
    fun: ['movie', 'movies', 'netflix', 'pvr', 'inox', 'fun', 'party', 'bookmyshow', 'spotify'],
    bills: ['bill', 'bills', 'electricity', 'bijli', 'recharge', 'wifi', 'broadband', 'jio', 'airtel', 'rent', 'gas'],
    health: ['medicine', 'medicines', 'pharmacy', 'chemist', 'doctor', 'apollo', 'hospital', 'dawai', 'gym'],
  };
  // the same spends written in Devanagari
  var SYNONYMS_DEVA = {
    auto: ['ऑटो', 'आटो', 'रिक्शा'], cab: ['कैब', 'टैक्सी', 'उबर', 'ओला'], metro: ['मेट्रो', 'ट्रेन'],
    food: ['खाना', 'लंच', 'डिनर', 'नाश्ता', 'बिरयानी', 'पिज़्ज़ा', 'समोसा', 'थाली'], chai: ['चाय', 'कॉफी', 'कॉफ़ी'],
    groceries: ['सब्ज़ी', 'सब्जी', 'दूध', 'राशन', 'किराना'], shopping: ['शॉपिंग', 'कपड़े'], fun: ['मूवी', 'फिल्म', 'पिक्चर'],
    bills: ['बिजली', 'बिल', 'रिचार्ज', 'किराया'], health: ['दवाई', 'दवा', 'डॉक्टर'],
  };
  // these just spell the category's own name, so like "auto" they stay out of the note
  var NAME_DEVA = { 'ऑटो': 1, 'आटो': 1, 'कैब': 1, 'मेट्रो': 1, 'चाय': 1, 'शॉपिंग': 1 };
  Object.keys(SYNONYMS_DEVA).forEach(function (cat) {
    SYNONYMS[cat] = SYNONYMS[cat].concat(SYNONYMS_DEVA[cat].map(devaFold));
  });
  var SYN_INDEX = {};
  Object.keys(SYNONYMS).forEach(function (cat) {
    SYNONYMS[cat].forEach(function (w) { SYN_INDEX[w] = cat; });
  });

  function singular(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function words(s) {
    return String(s).toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter(Boolean);
  }

  // ---------- parse ----------
  // rupees as people say it and phones spell it
  var RUPEES = { rupees: 1, rupee: 1, rupaye: 1, rupay: 1, rupye: 1, rupaya: 1, rupaiya: 1, rupaiye: 1, rupiye: 1, rupiya: 1, rupya: 1, rupe: 1,
    'रुपये': 1, 'रुपए': 1, 'रुपया': 1, 'रुपय': 1, 'रुपैया': 1, 'रु': 1 };
  var FILLER = { split: 1, by: 1, between: 1, for: 1, people: 1, rs: 1, inr: 1, and: 1, the: 1, a: 1, plus: 1, bucks: 1,
    karo: 1, kar: 1, kardo: 1, karna: 1, karde: 1, karke: 1, kariye: 1, karenge: 1, baant: 1, baanto: 1, bant: 1, banto: 1, baantna: 1, baantenge: 1,
    'करो': 1, 'कर': 1, 'करदो': 1, 'करना': 1, 'बांट': 1, 'बांटो': 1, 'बांटना': 1, 'स्प्लिट': 1 };
  Object.keys(RUPEES).forEach(function (w) { FILLER[w] = 1; });
  // Hinglish glue: dropped from either end of the note ("auto ke", "dinner ke liye"), kept in the middle ("Rahul ke saath")
  var EDGE = { at: 1, with: 1, to: 1, on: 1, in: 1, of: 1, us: 1, from: 1, ke: 1, ka: 1, ki: 1, se: 1, me: 1, mein: 1, mai: 1, mei: 1,
    liye: 1, liya: 1, hai: 1, tha: 1, hua: 1, hue: 1, wala: 1, wale: 1, waala: 1, waale: 1,
    'के': 1, 'का': 1, 'की': 1, 'से': 1, 'में': 1, 'मे': 1, 'लिए': 1, 'लिये': 1, 'है': 1, 'था': 1, 'हुआ': 1, 'हुए': 1, 'वाला': 1, 'वाले': 1 };
  var PEOPLE = { people: 1, persons: 1, person: 1, log: 1, logo: 1, logon: 1, friends: 1, ways: 1, way: 1, 'लोग': 1, 'लोगों': 1, 'लोगो': 1 };

  function normalize(text) {
    return String(text)
      .toLowerCase()
      // iPhone dictation in Hindi writes १२० for 120, and ends a sentence with ।
      .replace(/[\u0966-\u096f]/g, function (d) { return String(d.charCodeAt(0) - 0x0966); })
      .replace(/[\u0964\u0965\u0970]/g, ' ')
      .replace(/[\u0900-\u097f]+/g, devaFold)
      .replace(/(\d),(?=\d)/g, '$1')
      .replace(/₹/g, ' rs ')
      .replace(/\b(rs|inr)\.?(?=\d)/g, ' rs ')
      .replace(/÷\s*/g, ' split ')
      .replace(/\s*\/\s*(?=\d)/g, ' split ')
      .replace(/\+/g, ' plus ')
      .replace(/(\d)-(?=[a-z])/g, '$1 ');
  }

  function tokenize(text) {
    return normalize(text)
      .split(/[^a-z0-9.\u0900-\u097f]+/)
      .map(function (t) { return t.replace(/^\.+|\.+$/g, ''); })
      .filter(Boolean);
  }

  var UNITS = { hour: 1, hours: 1, hr: 1, hrs: 1, min: 1, mins: 1, minute: 1, minutes: 1, day: 1, days: 1, night: 1, nights: 1, week: 1, weeks: 1, month: 1, months: 1, year: 1, years: 1, kg: 1, kgs: 1, kilo: 1, kilos: 1, litre: 1, litres: 1, liter: 1, liters: 1, tickets: 1, ticket: 1, plates: 1, plate: 1, pieces: 1, piece: 1, items: 1, dozen: 1, ghante: 1, ghanta: 1, din: 1, raat: 1, mahine: 1, mahina: 1 };
  var SPLIT_JOIN = { by: 1, between: 1, in: 1, into: 1, among: 1 };
  var SPLIT_WORD = { split: 1, splitting: 1, splits: 1, divide: 1, divided: 1, baant: 1, baanto: 1, bant: 1, banto: 1, baantna: 1, baantenge: 1,
    'स्प्लिट': 1, 'बांट': 1, 'बांटो': 1, 'बांटना': 1 };
  // what comes between "split" and the count: "split it 3 ways", "split karo teen log", "split kar do"
  var SPLIT_GLUE = { it: 1, karo: 1, kar: 1, kardo: 1, karna: 1, karde: 1, karke: 1, kariye: 1, karenge: 1, 'करो': 1, 'कर': 1, 'करदो': 1 };
  var HALF = { half: 1, aadha: 1, adha: 1, aadhe: 1, adhe: 1, aadhaa: 1, aadhi: 1, adhi: 1, 'आधा': 1, 'आधे': 1, 'आधी': 1 };
  function isKarDo(toks, i) { return (toks[i] === 'do' || toks[i] === 'दो') && (toks[i - 1] === 'kar' || toks[i - 1] === 'कर'); }
  // "baant do" is "divide it", not "divide in two" ("baant do log" still is two)
  var BAANT = { baant: 1, bant: 1, 'बांट': 1 };
  function isBaantDo(toks, i) { return (toks[i] === 'do' || toks[i] === 'दो') && BAANT[toks[i - 1]] && !PEOPLE[toks[i + 1]]; }

  // Finds the split phrase. Marks its tokens in `blocked`. -> { split, tokens: [idx], tentative }
  function findSplit(toks, blocked) {
    var pending = null; // "split karo" with no count: two ways, unless "teen log" comes later
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], n = null, used = null, tentative = false, soft = false, guess = false, counted = null;
      if (SPLIT_WORD[t]) {
        var k = i + 1;
        // "split it 3 ways", "split karo", "split kar do" ("do" is the count only in "kar do log")
        while (SPLIT_GLUE[toks[k]] || (isKarDo(toks, k) || isBaantDo(toks, k)) && !PEOPLE[toks[k + 1]]) k++;
        // "split 900 by 3": the first number is the amount, the one after "by" the count
        var first = readNumber(toks, k, blocked);
        if (first && SPLIT_JOIN[toks[first.end]] && countAt(toks, first.end + 1, blocked) != null) {
          n = countAt(toks, first.end + 1, blocked);
          used = [i, first.end, first.end + 1];
          for (var g = i + 1; g < k; g++) used.push(g);
          if (PEOPLE[toks[first.end + 2]]) used.push(first.end + 2);
          used.forEach(function (x) { blocked[x] = true; });
          return { split: Math.max(1, Math.min(50, n)), n: n, tokens: used, tentative: false };
        }
        if (toks[k] === 'by' || toks[k] === 'between' || toks[k] === 'in' || toks[k] === 'into' || toks[k] === 'among') k++;
        n = countAt(toks, k, blocked);
        if (n != null) {
          used = [i, k];
          for (var u = i + 1; u < k; u++) used.push(u);
          if (PEOPLE[toks[k + 1]]) used.push(k + 1);
          else if (n > 10) counted = k; // "split 900" with no other number: that is the bill, not 900 people
        } else {
          n = 2; // "split it" with no number: two ways, but the app asks how many
          used = [];
          for (var q = i; q < k; q++) used.push(q);
          guess = true;
        }
      } else if (t === 'between' || t === 'among' || t === 'amongst') {
        n = countAt(toks, i + 1, blocked);
        if (n != null) {
          used = [i, i + 1];
          if (PEOPLE[toks[i + 2]]) used.push(i + 2);
        }
      } else if (t === 'for') {
        n = countAt(toks, i + 1, blocked);
        if (n != null && UNITS[toks[i + 2]]) n = null; // "hotel 6000 for 2 nights" is not a split
        if (n != null) {
          used = [i, i + 1];
          if (PEOPLE[toks[i + 2]]) used.push(i + 2);
          else tentative = true; // "chai for 20" is an amount, "dinner for two 900" a split
        }
      } else if (HALF[t]) {
        n = 2;
        used = [i];
        if (toks[i + 1] === 'of' || HALF[toks[i + 1]]) used.push(i + 1); // "half of", "aadha aadha"
      } else if (PEOPLE[t] && t !== 'friends' && i > 0) {
        // "3 ways", "do log", "teen people": a small count right before ("with 4 friends" is 5 people, so not that)
        n = countAt(toks, i - 1, blocked);
        if (n != null && n <= 50) { used = [i - 1, i]; soft = true; }
      }
      if (used && guess) {
        if (!pending) pending = { split: 2, n: 2, tokens: used, tentative: false, soft: false, ask: true };
        used.forEach(function (x) { blocked[x] = true; });
        continue;
      }
      if (used && pending && tentative) continue; // keep "split" over a maybe-count like "for 20"
      if (used) {
        used.forEach(function (x) { blocked[x] = true; });
        return { split: Math.max(1, Math.min(50, n)), n: n, tokens: used, tentative: tentative, soft: soft, count: counted };
      }
    }
    return pending;
  }

  var PAISE = { paise: 1, paisa: 1, 'पैसे': 1, 'पैसा': 1 };
  var CURRENCY_BEFORE = { rs: 1, inr: 1, rupees: 1, rupee: 1 };
  var CURRENCY_AFTER = { rs: 1, bucks: 1, inr: 1, only: 1 };
  Object.keys(RUPEES).forEach(function (w) { CURRENCY_AFTER[w] = 1; });

  function findAmount(toks, blocked, loose) {
    var best = null;
    for (var i = 0; i < toks.length; i++) {
      if (blocked[i]) continue;
      var r = readNumber(toks, i, blocked, loose);
      if (!r) continue;
      var value = r.value, end = r.end;
      while (toks[end] === 'plus' && !blocked[end]) {
        var r2 = readNumber(toks, end + 1, blocked, loose);
        if (!r2) break;
        value += r2.value;
        end = r2.end;
      }
      var currency = !!(CURRENCY_BEFORE[toks[i - 1]] || CURRENCY_AFTER[toks[end]]);
      // "100 rupees 50 paise": the paise are part of the amount, not a note
      if ((toks[end] === 'rs' || RUPEES[toks[end]]) && !blocked[end]) {
        var ps = readNumber(toks, end + 1, blocked);
        if (ps && ps.value < 100 && PAISE[toks[ps.end]] && !blocked[ps.end]) {
          value += ps.value / 100;
          end = ps.end + 1;
        }
      }
      var cand = { value: value, start: i, end: end, currency: currency };
      if (value > 0 && (!best || (cand.currency && !best.currency) ||
          (cand.currency === best.currency && cand.value > best.value))) best = cand;
      i = end - 1;
    }
    return best;
  }

  function findCategory(raw, toks, blocked, cats) {
    if (!cats.length) return null;
    var byName = {};
    var named = cats.map(function (c) {
      var ws = words(c.name).map(singular);
      if (ws.length) byName[ws.join(' ')] = c;
      return { cat: c, ws: ws };
    });
    for (var e = 0; e < cats.length; e++) {
      // a letter or digit used as a category's icon ("M" for Maid) is not an emoji to look for in what was said
      if (cats[e].emoji && /[^\x00-\x7f]/.test(cats[e].emoji) && String(raw).indexOf(cats[e].emoji) !== -1) return { cat: cats[e], tokens: [] };
    }
    for (var i = 0; i < toks.length; i++) {
      if (blocked[i]) continue;
      for (var c = 0; c < named.length; c++) {
        var ws = named[c].ws, ok = ws.length > 0;
        for (var k = 0; ok && k < ws.length; k++) {
          if (i + k >= toks.length || blocked[i + k] || singular(toks[i + k]) !== ws[k]) ok = false;
        }
        if (ok) {
          var idx = [];
          for (var q = 0; q < ws.length; q++) idx.push(i + q);
          return { cat: named[c].cat, tokens: idx };
        }
      }
      var syn = SYN_INDEX[toks[i]] || SYN_INDEX[singular(toks[i])];
      if (syn && byName[singular(syn)]) return { cat: byName[singular(syn)], tokens: NAME_DEVA[toks[i]] ? [i] : [] }; // keep "Uber", "Biryani" in the note
    }
    return null;
  }

  function parse(text, opts) {
    if (typeof text !== 'string' || !text.trim()) return null;
    opts = opts || {};
    var cats = Array.isArray(opts.categories) ? opts.categories.filter(function (c) { return c && c.id != null; }) : [];
    var toks = tokenize(text);
    var blocked = {};

    var sp = findSplit(toks, blocked);
    var amt = findAmount(toks, blocked);
    // "2 samosas for 40": the number after "for" is the price when it is bigger than the rest
    // "chai 20 log" with no other number: the 20 is the price, not 20 people
    if (sp && (sp.tentative && (!amt || sp.n > 50 || amt.value <= sp.n) || sp.soft && !amt)) {
      (sp.soft ? sp.tokens.slice(0, 1) : sp.tokens).forEach(function (x) { delete blocked[x]; }); // "log"/"people" stays out of the note
      sp = null;
      amt = findAmount(toks, blocked);
    }
    if (!amt) amt = findAmount(toks, blocked, true);
    // "split 900", "dinner split 900": the only number is the bill, and how many is still to ask
    if (!amt && sp && sp.count != null) {
      delete blocked[sp.count];
      sp = { split: 2, ask: true };
      amt = findAmount(toks, blocked) || findAmount(toks, blocked, true);
    }
    if (!amt) return null;
    for (var a = amt.start; a < amt.end; a++) blocked[a] = true;

    var found = findCategory(text, toks, blocked, cats);
    var catId = null;
    if (found) {
      catId = found.cat.id;
      found.tokens.forEach(function (x) { blocked[x] = true; });
    } else if (typeof opts.guess === 'function') {
      try {
        var g = opts.guess(text);
        catId = g == null || g === '' ? null : g;
      } catch (err) { catId = null; }
    }

    var rest = [];
    for (var i = 0; i < toks.length; i++) {
      if (blocked[i] || FILLER[toks[i]] || toks[i] === 'only' || toks[i] === 'of' && toks[i - 1] === 'half') continue;
      if (isKarDo(toks, i) || (toks[i] === 'do' || toks[i] === 'दो') && SPLIT_WORD[toks[i - 1]]) continue; // "split kar do", "baant do"
      rest.push(toks[i]);
    }
    while (rest.length && EDGE[rest[0]]) rest.shift();
    while (rest.length && EDGE[rest[rest.length - 1]]) rest.pop();
    var note = rest.join(' ');
    if (note) note = note.charAt(0).toUpperCase() + note.slice(1);
    if (note.length > 60) note = note.slice(0, 60).replace(/\s+\S*$/, '') || note.slice(0, 60);

    return {
      amount: Math.round(amt.value * 100) / 100,
      split: sp ? sp.split : 1,
      askSplit: !!(sp && sp.ask), // split with no count ("dinner 900 split", "baant do"): let the person pick how many
      catId: catId,
      note: note,
    };
  }

  // ---------- speech ----------
  function Recognition() {
    var w = typeof window !== 'undefined' ? window : root;
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  }

  function supported() { return !!Recognition(); }

  var ERRORS = {
    'not-allowed': 'denied', 'service-not-allowed': 'dictation',
    'no-speech': 'nothing', 'network': 'network',
    'language-not-supported': 'unsupported', 'audio-capture': 'other',
  };

  // iPhone Safari quirks this works around:
  // - it often never marks a result final when interimResults is off, so the words were lost:
  //   we ask for interim results, keep the latest words and use them when you pause or it ends
  // - it can keep listening forever: a short pause, or 10 seconds in all, stops it
  function listen(o) {
    o = o || {};
    var onResult = typeof o.onResult === 'function' ? o.onResult : function () {};
    var onError = typeof o.onError === 'function' ? o.onError : function () {};
    var onEnd = typeof o.onEnd === 'function' ? o.onEnd : function () {};
    var onHear = typeof o.onHear === 'function' ? o.onHear : function () {};
    var pauseMs = o.pauseMs || 1400, maxMs = o.maxMs || 10000;
    var R = Recognition();
    if (!R) {
      setTimeout(function () { onError('unsupported'); onEnd(); }, 0);
      return { stop: function () {} };
    }
    var rec, stopped = false, got = false, failed = false, ended = false;
    var latest = '', alts = [], pauseT = null, capT = null;
    try {
      rec = new R();
      rec.lang = o.lang || 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 3;
    } catch (err) {
      setTimeout(function () { onError('unsupported'); onEnd(); }, 0);
      return { stop: function () {} };
    }
    function clearTimers() { clearTimeout(pauseT); clearTimeout(capT); }
    function halt() { try { rec.stop(); } catch (err) { /* already stopped */ } }
    function deliver() {
      if (got || !latest) return;
      got = true;
      clearTimers();
      var pick = latest;
      for (var i = 0; i < alts.length; i++) { if (alts[i] && parse(alts[i], {})) { pick = alts[i]; break; } }
      if (!parse(pick, {}) && parse(latest, {})) pick = latest;
      onResult(pick);
      halt();
    }
    rec.onresult = function (ev) {
      if (got || !ev || !ev.results) return;
      var text = '', final = false, last = null;
      for (var i = 0; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (!r || !r.length) continue;
        text += (text ? ' ' : '') + String((r[0] && r[0].transcript) || '').trim();
        if (r.isFinal) final = true;
        last = r;
      }
      text = text.replace(/\s+/g, ' ').trim();
      if (!text) return;
      latest = text;
      alts = [];
      if (last && last.length > 1 && ev.results.length === 1) {
        for (var j = 0; j < last.length; j++) { var t = last[j] && last[j].transcript ? String(last[j].transcript).trim() : ''; if (t) alts.push(t); }
      }
      onHear(latest);
      if (final) { deliver(); return; }
      clearTimeout(pauseT);
      pauseT = setTimeout(deliver, pauseMs);
    };
    rec.onerror = function (ev) {
      var code = ev && ev.error;
      if (code === 'aborted' && (stopped || got)) return;
      if (code === 'no-speech' && latest) return; // words came in anyway; onend uses them
      if (got) return;
      failed = true;
      clearTimers();
      onError(ERRORS[code] || 'other');
    };
    rec.onend = function () {
      if (ended) return;
      ended = true;
      clearTimers();
      if (!got && !failed && latest) deliver();
      if (!got && !failed) onError('nothing');
      onEnd();
    };
    try {
      rec.start();
      capT = setTimeout(function () { if (latest) deliver(); else halt(); }, maxMs);
    } catch (err) {
      failed = true;
      setTimeout(function () { onError('other'); if (!ended) { ended = true; onEnd(); } }, 0);
    }
    return {
      // stopping keeps what was heard so far, without waiting for the browser to finish
      stop: function () {
        if (stopped) return;
        stopped = true;
        if (latest && !got) deliver(); else halt();
      },
    };
  }

  var api = { supported: supported, listen: listen, parse: parse };
  root.KharchaVoice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
