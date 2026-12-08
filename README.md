# Betting Splits dashboard

Private, noindex static site (no build step) + one serverless function. Deployed on Vercel project **betting-splits-dash**.

## Files
- `index.html`, `style.css`, `app.js` — the dashboard (dark, mobile-first).
- `data/splits.json` — **betting data lives here** (ships empty).
- `data/stadiums.json` — all 32 NFL stadiums: coordinates + roof type.
- `api/schedule.js` — serverless fallback proxy for the ESPN scoreboard (used only if the browser can't reach ESPN directly).
- `robots.txt` + `<meta name="robots">` + `X-Robots-Tag` header (vercel.json) — noindex.
- `scripts/validate.mjs` — `node scripts/validate.mjs` checks the JSON.

## Live data (no redeploy needed)
NFL schedule (ESPN public scoreboard) and weather (Open-Meteo) are fetched in the browser each time the NFL Weather tab loads/refreshes.

## Adding screenshot data
Append one record per screenshot (one book, one game) to `records` in `data/splits.json`, bump `updatedAt`, validate, redeploy.
Any value you can't read: use `null` (shows `?`) or `"unreadable"` (shows an "unreadable" badge). Never guess.

```json
{
  "sport": "NFL",
  "game": "DET @ ATL",
  "away": "DET", "home": "ATL",
  "gameTime": "2026-12-06T10:00:00-08:00",
  "book": "Circa",
  "capturedAt": "2026-12-06T08:15:00-08:00",
  "markets": {
    "spread":    { "away": {"line": 3,   "bets": 42, "handle": 61}, "home": {"line": -3,  "bets": 58, "handle": 39} },
    "moneyline": { "away": {"line": 140, "bets": 40, "handle": "unreadable"}, "home": {"line": -160, "bets": 60, "handle": null} },
    "total":     { "over": {"line": 47.5, "bets": 55, "handle": 40}, "under": {"line": 47.5, "bets": 45, "handle": 60} }
  }
}
```
(Example only — do not commit it as real data.) Use NFL team abbreviations in `away`/`home` (ESPN style: WSH, LAR, LAC…) so the weather chip attaches to the game card.
Several screenshots for the same game+book: the latest `capturedAt` is shown.
Thresholds: `settings.divergenceThreshold` (handle% − bets%, default 15), `settings.bookDisagreementThreshold` (Circa vs DK, default 15), `settings.moneylineLineDiff` (default 15 cents).

## Redeploy
From this folder: `vercel deploy --prod` (CLI), or via the Vercel MCP `create_deployment` with the project files (target `production`).
