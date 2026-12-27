# Kharcha

**Log a bill in three taps, split it with friends, and see where your money goes.**

A phone-first expense tracker that runs as an installable web app (PWA). No account, no server: everything stays on your phone and works offline.

**Live:** https://kharcha-hua.vercel.app

## What it does

**Adding**
- Type the full bill → pick a category → pick ÷1 to ÷5 (or more). Your share is saved.
- Keypad sums: `120+77` gives ₹197.
- 📋 Paste a bank or UPI SMS and the amount and shop fill themselves in.
- Add for today, yesterday or any past date.
- Optional one-line description, with your recent ones as one-tap chips.
- "Add again" buttons for things you log often; long-press a row to duplicate it.

**Splitting**
- Who paid: each their own, I paid all, or a friend paid.
- Custom splits: your exact share, or by shares (2 : 1 : 1).
- Balances nets everything per person ("Rahul owes you ₹50").
- One-tap WhatsApp reminder with what they owe and your UPI ID.
- Trips and events ("Goa trip") with their own totals and balances.

**Seeing**
- Home: today, this week, this month, a 7-day sparkline and your logging streak.
- Stats by day, week and month, with a calendar heatmap, a 12-month trend and insights.
- Custom range: pick any From and To dates (say 26 to 30 Dec) for the total, average a day, categories and every entry, with CSV export.
- Saving goals with progress rings, the weekly pace to hit a date, and a history of what you put aside.
- Monthly budget and per-category budgets with warnings at 80%.
- Shareable monthly recap image.
- Search by description, category, name, amount or trip.

**Everyday**
- Monthly repeats for rent, subscriptions and the gym.
- Daily reminder added to your calendar, plus an evening nudge.
- Swipe left to delete, with Undo everywhere; a one-time hint shows how.
- Confetti when you reach a goal, hit a 7, 30 or 100-day streak, or end a month under budget.
- Light, dark and five accent colours.
- CSV export, backup and restore.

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

## Files

| File | What it is |
|---|---|
| `index.html` | Page shell |
| `app.js` | The app: data, screens, add flow, balances, stats |
| `styles.css` | Phone-first styles, themes and motion |
| `gestures.js` | Swipe to delete, long-press to duplicate |
| `heatmap.js` | Month calendar heatmap |
| `insights.js` | Spending insights |
| `recap.js` | Monthly recap image |
| `sw.js` | Offline cache |
| `manifest.webmanifest` | Install details and app shortcuts |

## Host

Static site. On Vercel: framework preset "Other", no build command, output directory `.`. Every push to `main` deploys.
