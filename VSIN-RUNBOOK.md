# VSIN import runbook

How to turn a new VSIN Pro (rendered page text) paste into a production deploy of the betting splits dashboard.

The site at https://betting-splits-dash.vercel.app is **intentionally public**. Anyone with the link can open it. Do **not** re-enable Vercel Authentication / Deployment Protection. Keep `robots.txt` and the `X-Robots-Tag: noindex, nofollow, noarchive` header so it stays unlisted from search. Do not attach a custom domain.

## 1. Save the text file

Put the paste at:

```
vsin-text/YYYY-MM-DD-HHMM.txt
```

- `YYYY-MM-DD` is the Pacific date of the read (the day you captured the boards).
- `HHMM` is the start of the read window in PT, 24-hour, zero-padded (e.g. `2026-12-06-0512` for a 5:12 AM PT read).

Keep the existing header conventions:

```
# VSIN splits read from rendered page text (signed-in VSiN Pro), … Times PT.
# Format: TEAM | spread line | handle | bets | total line | handle | bets | ML odds | handle | bets
#   (away first, home second; total: top=Over, bottom=Under)

## DraftKings | NFL | read 5:12 AM PT
SUNDAY, DEC 6
Cincinnati Bengals | -7 | 54% | 63% | …
```

Board headers must be `## DraftKings|Circa | NFL|NBA|NHL | read H:MM AM|PM PT`. Date headers look like `SUNDAY, DEC 6`. Leave arrows (`▲`/`▼`) and commas in odds (`+1,040`) as they appear. Do not invent or “fix” 0/100 or 50/50 splits.

## 2. Import and validate

From `/workspace/betting-splits-dash` (or the project root):

```bash
node scripts/import-vsin.mjs vsin-text/YYYY-MM-DD-HHMM.txt
node scripts/validate.mjs
```

If you omit the path, the importer uses the newest `vsin-text/*.txt`.

The importer:

- Writes `data/splits.json`.
- Stores values exactly as read (`timeSource: 'vsin'`, `source: 'VSIN'`, `capturedAt` = that board’s read time in PT).
- Maps full team names to ESPN abbreviations and fills `gameTime` from the ESPN public scoreboard (`?dates=YYYYMMDD` for NFL, NBA, and NHL).
- Replaces any previous **VSIN** row for the same sport + game date + matchup + book. Older screenshot rows (`timeSource: 'upload'`) stay as history; the UI shows the latest capture.
- Drops games that finished more than about 6 hours ago.
- Prints a per-sport / per-book count, ESPN match failures, and the top divergences after the low-volume filter.

Check the printed issues list before deploying. A record count that jumps by a full extra board usually means a re-import did not replace the previous VSIN rows — fix that before shipping.

## 3. Deploy to production (full file set at the project root)

Ship `data/splits.json` plus the rest of the app to the Vercel project `betting-splits-dash`, **production** target, using the connected Vercel connector (`create_deployment`) or, if the CLI is logged into Ramsin’s team:

```bash
node scripts/pack-vercel-files.mjs
# then create_deployment with those {file, sha, size} entries (paths are already root-relative)
# or:
vercel deploy --prod --yes
```

**Required files, with paths exactly as shown (no `src/` prefix):**

- `index.html`, `app.js`, `style.css`, `vercel.json`, `robots.txt`, `site.webmanifest`
- `data/splits.json`, `data/stadiums.json`
- `api/schedule.js`
- `favicon.svg`, `favicon-16.png`, `favicon-32.png`, `favicon.png`, `favicon.ico`, `apple-touch-icon.png`

Always use `scripts/pack-vercel-files.mjs` to build the list, and pass those paths **unchanged** to `create_deployment`. Vercel lists uploaded source under a single `src/` prefix, so a correct pack (`file: "index.html"`) appears in the file tree as `src/index.html`.

Never do any of the following (each caused a 404 on 2026-12-06):

- Prefix pack paths with `src/` (lands at `src/src/index.html`).
- Copy paths from `list_deployment_files` without stripping the leading `src/` (a second or third prefix lands at `src/src/src/index.html`).
- Reuse stale `/tmp/pack-deploy.mjs` or `/tmp/deploy-files.json` that map files to `src/…`.

Leave the project `rootDirectory` unset (project root). Do not attach a custom domain. Do not turn off noindex. **Do not pass `projectSettings` at all** on routine deploys — passing them re-enabled Vercel Authentication. Wait until the deployment state is `READY`.

If a previous `request_rollback` ran, Vercel turns off automatic alias assignment. A new production deploy can be `READY` with a correct file tree but still not serve `betting-splits-dash.vercel.app`. In that case use `request_promote` on the new deployment id, then confirm both production aliases point at it before considering the ship done.


## 4. After every deploy: confirm a public 200, never re-enable Auth

The site must stay **public**. As of Dec 6, 2026, Ramsin wants anyone with the link to open it. Never turn Vercel Authentication or Deployment Protection back on.

1. Vercel Authentication (SSO / Deployment Protection) must stay **off** (`ssoProtection` null / `enabled: false`). **Never re-enable it.** If a deploy turned it back on, immediately `update_project` with `ssoProtection: null`. Leave password protection and Trusted IPs off.
2. Unauthenticated `GET https://betting-splits-dash.vercel.app/` must return **200** with the app HTML (`<!doctype html` / “Betting Splits” / “Splits”). It must **not** return **404**. A 302 to `vercel.com/sso-api` means Auth was turned back on — turn it off again immediately.
3. Unauthenticated `GET https://betting-splits-dash.vercel.app/data/splits.json` must return **200** JSON. Confirm `updatedAt` matches the import you just shipped.
4. Confirm the new deployment’s file tree includes `src/index.html` and does **not** include `src/src/` or `src/src/src/`. A correct pack appears as `src/index.html`. `src/src/` or deeper means the pack added a `src/` prefix and `/` will 404.
5. `robots.txt` / `X-Robots-Tag` should still say noindex.

**If `/` returns 404** (or the file tree is `src/src/…` or missing `src/index.html`): roll back immediately to the previous production deployment that had `src/index.html` using connector `request_rollback` (project `prj_ONXCzRaCJ5uYfadA1QcZrsk91vFF`, team `team_z0jQpw412fU1HuL8aJgnXwbU`, `deploymentId` of the last good production deploy). Then fix the file paths and redeploy the full set. Do not leave the production alias on a broken file tree.

Ramsin (and anyone with the link) opens the site directly — no Vercel sign-in.
