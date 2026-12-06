# Tenfold World Tour

A number-matching puzzle: tap two numbers that are **equal** or **add up to the target** (usually 10).
They must touch (side, up/down, diagonal), have only cleared tiles between them, or run from the end of one row to the start of the next.
When no pairs are left, **Add rows** copies every remaining number to the bottom — but you only get a few.

## What's inside
- **World tour:** 15 cities × 10 levels (150 levels), each city adds a twist:
  gems to collect, padlocked tiles, new target sums (9, 11, 12), a countdown timer, fewer extra rows, and a boss level per city.
- **World Tour II (Maths masters):** unlocks after Antarctica. 15 new cities where every level has its own rule: new sums (11–15), differences, times tables, multiples, doubles, and later two rules at once.
- **Expeditions (endless tour):** after Ushuaia, a new city every 10 levels, forever. Every finished city is a stamp in your **Passport**. Failing a level twice gives +1 add rows (up to +2).
- **Leaderboard:** weekly and monthly, shared with everyone the game is shared with on Claude.
- **Daily streak rewards:** streak milestones (3, 7, 14, 30, 60, 100, 365 days) raise your daily hints and give bonus rows, streak freezes and badges.
- **Daily challenge** with a calendar, streak counter and monthly Bronze/Silver/Gold trophies. Gets harder Monday → Sunday; catch up on missed days.
- **Endless mode** with a best score.
- Combos, distance bonuses, row-clear bonuses, 1–3 stars per level.
- **Hints:** 3 free hints a day (more with a long streak, +2 for finishing the daily); they expire at midnight. Earn extra hints by scoring (one per 75 points), usable only in that game.

## Phone apps and testing
See [TESTING.md](TESTING.md) for building the Android and iPhone apps and getting them to testers.

## Play in a browser
Open `index.html` in a browser, or host the folder (e.g. GitHub Pages) and use "Add to Home Screen" — it works offline after the first visit.
Progress is saved in the browser.

## Files
- `core.js` – rules, board and level generation (no DOM; runs in Node)
- `app.js` – screens and game loop
- `tools/simulate.js` – a bot plays every level to check the difficulty curve: `node tools/simulate.js`
