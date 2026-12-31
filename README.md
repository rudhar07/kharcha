# Kharcha

**Log a bill in three taps, split it with friends, and see where your money goes.**

A phone-first expense tracker that runs as an installable web app (PWA). No account, no server: everything stays on your phone and works offline.

**Live:** https://kharcha-hua.vercel.app

## What it does

**Adding**
- Type the full bill → pick a category → pick ÷1 to ÷5 (or more). Your share is saved.
- Keypad sums: `120+77` gives ₹197.
- 📋 Paste a bank or UPI SMS and the amount and shop fill themselves in, or share the SMS straight to Kharcha (Android).
- 🎤 Hold the + button (or tap Say it) and say "auto 197 split 2", or in Hinglish "auto ke pachees", "dinner dedh sau split kar do", even in Devanagari.
- Smart category: "Swiggy" picks Food, learned from your own past entries.
- ⭐ Favourites: a place with its usual amount and split, added in one tap.
- Add for today, yesterday or any past date.
- Optional one-line description, with your recent ones as one-tap chips.
- "Add again" buttons for things you log often; long-press a row to duplicate it.
- Paid with starts on the way you usually pay for that category.
- An ✕ on every step, so leaving an entry takes one tap.

**Splitting**
- Who paid: each their own, I paid all, or a friend paid.
- Custom splits: your exact share, or by shares (2 : 1 : 1).
- Balances nets everything per person ("Rahul owes you ₹50").
- Record part payments ("Rahul paid ₹500 of ₹1,300"); paying the rest settles it.
- Rename a friend everywhere at once from Balances, or merge two spellings of the same friend into one.
- One-tap WhatsApp reminder with what they owe and your UPI ID.
- Trips and events ("Goa trip") with their own totals and balances, and part payments made toward a trip ("₹400 paid · ₹600 left").

**Seeing**
- Home: today, this week, this month, a 7-day sparkline and your logging streak.
- Stats by day, week and month, with a calendar heatmap, a 12-month trend and insights.
- Year in review: total, month by month, top categories, longest streak, top split buddy, shareable as an image.
- Pinch the month heatmap for the whole year; tap a category for its 6-month trend; a donut shows the split.
- "On pace for ₹X" projection for the month.
- Custom range: pick any From and To dates (say 26 to 30 Dec) for the total, average a day, categories and every entry, with CSV export.
- Saving goals with progress rings, the weekly pace to hit a date, and a history of what you put aside.
- Monthly budget and per-category budgets with warnings at 80%.
- Shareable monthly recap image.
- Search by description, category, name, amount or trip.

**Everyday**
- Repeats every month (any day, including the last day of the month) or on a chosen weekday, and a nudge to turn a bill you pay every month into a repeat. Tap one in Settings to change its amount or day.
- 13 currencies, with yen and won kept to whole units.
- Daily reminder added to your calendar, plus an evening nudge.
- Swipe left to delete, with Undo everywhere; a one-time hint shows how.
- Confetti when you reach a goal, hit a 7, 30 or 100-day streak, or end a month under budget.
- Light, dark and five accent colours.
- CSV export that opens cleanly in Excel or Sheets (₹ and Hindi intact, plain-number amounts, YYYY-MM-DD dates): every entry plus part payments as their own rows, marked Expense or Payment in a Type column after the original columns. Backup and restore; backups go through the share sheet to Drive or Files, with a reminder every two weeks.

## Install on your phone

- **iPhone (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** ⋮ → Install app.

Installing also protects your data: iPhone Safari can clear data for sites you haven't opened in 7 days, but not for installed apps. Use Settings → Backup file now and then.

## Run locally

Plain HTML, CSS and JavaScript, no build step.

```sh
python3 -m http.server 5173
```

Open http://localhost:5173. To try it on your phone, use your computer's local IP on the same Wi-Fi.

## Tests

```
npm test
```

Uses Node's built-in test runner, no dependencies. Covers the pure logic in `core.js` (keypad sums, SMS parsing, share maths and penny reconciliation, data checks) and the voice parser.

## Files

```
index.html             page shell (stays at the root)
sw.js                  offline cache (must stay at the root to cover the whole app)
manifest.webmanifest   install details, shortcuts, share target
js/
  app.js               the app: data, screens, add flow, balances, stats
  core.js              pure logic: dates, keypad sums, SMS parsing, share maths, data checks
  voice.js             voice add: listening and reading "auto 197 split 2"
  gestures.js          swipe to delete, long-press to duplicate
  heatmap.js           month and year calendar heatmaps
  insights.js          spending insights
  recap.js             monthly recap image
  review.js            Year in review numbers and image
css/
  styles.css           phone-first styles, themes and motion
icons/                 app icons
tests/                 node --test, no dependencies
```

## Host

Static site. On Vercel: framework preset "Other", no build command, output directory `.`. Every push to `main` deploys.
