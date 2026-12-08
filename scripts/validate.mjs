// Usage: node scripts/validate.mjs   — sanity-checks data/splits.json before redeploying
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(new URL('../data/splits.json', import.meta.url)));
const errs = [];
const isVal = v => v === null || v === 'unreadable' || typeof v === 'number' || typeof v === 'string';
(d.records || []).forEach((r, i) => {
  const at = `records[${i}]`;
  if (!['NFL', 'NBA', 'NHL'].includes(r.sport)) errs.push(`${at}.sport must be NFL/NBA/NHL`);
  if (!r.game || !/@/.test(r.game)) errs.push(`${at}.game should look like "AWAY @ HOME"`);
  if (!['Circa', 'DraftKings'].includes(r.book)) errs.push(`${at}.book must be Circa or DraftKings`);
  for (const k of ['gameTime', 'capturedAt']) if (r[k] != null && isNaN(Date.parse(r[k]))) errs.push(`${at}.${k} is not an ISO timestamp (use e.g. 2026-12-06T10:00:00-08:00)`);
  const M = { spread: ['away', 'home'], moneyline: ['away', 'home'], total: ['over', 'under'] };
  for (const [m, sides] of Object.entries(M)) for (const s of sides) {
    const x = r.markets?.[m]?.[s]; if (x == null) continue;
    for (const f of ['line', 'bets', 'handle']) if (f in x && !isVal(x[f])) errs.push(`${at}.markets.${m}.${s}.${f} must be number, null or "unreadable"`);
    for (const f of ['bets', 'handle']) if (typeof x[f] === 'number' && (x[f] < 0 || x[f] > 100)) errs.push(`${at}.markets.${m}.${s}.${f} out of 0-100`);
  }
});
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`OK — ${(d.records || []).length} record(s)`);
