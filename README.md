# Kharcha

Log an expense in three taps, split it, and see your day, week and month.

A phone-first web app (PWA). No account, no server: data stays on your phone.

- Type the full bill, pick a category, pick ÷1 to ÷5 (or more). Your share is saved.
- Home shows today, this week and this month. Stats breaks it down by day, week, month and category.
- "I paid the full bill" keeps a To collect list of what friends owe you.
- Monthly budget, your own categories, CSV export, backup and restore, dark mode, works offline.

## Run locally

```sh
python3 -m http.server 5173
```

Then open http://localhost:5173 (on your phone: use your computer's local IP on the same Wi-Fi).

## Host

Static site, no build step. On Vercel: import the repo, framework preset "Other", no build command, output directory `.`.
