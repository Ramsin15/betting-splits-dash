// Re-serialises data/splits.json back into the transcription line format and compares it with the source text, value by value.
// Also reports (does NOT fix) any side pairs that don't sum to 100, and line-mirror oddities.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./source/transcription-2026-12-06.txt', import.meta.url), 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const d = JSON.parse(fs.readFileSync(new URL('../data/splits.json', import.meta.url), 'utf8'));
const ALIAS_BACK = { WSH: 'WAS' };
const sg = n => (n > 0 ? '+' + n : String(n));
const mk = (o, f) => o[f] + (o.moved?.[f] === 'up' ? '▲' : o.moved?.[f] === 'down' ? '▼' : '');
const triple = (o, signed) => `${signed ? sg(o.line) : o.line} ${mk(o, 'handle')} ${mk(o, 'bets')}`;
const line = (team, mon, a, b, c) => `${mon ? '(Mon) ' : ''}${ALIAS_BACK[team] || team} ${triple(a, true)} | ${triple(b, false)} | ${triple(c, true)}`;
const exp = { DRAFTKINGS: [], CIRCA: [] };
for (const r of d.records) {
  const mon = r.gameTime.startsWith('2026-12-07'), m = r.markets, key = r.book === 'Circa' ? 'CIRCA' : 'DRAFTKINGS';
  exp[key].push({ t: r.gameTime, g: r.game, rows: [line(r.away, mon, m.spread.away, m.total.over, m.moneyline.away), line(r.home, mon, m.spread.home, m.total.under, m.moneyline.home)] });
}
let bad = 0, checked = 0;
let cur = null; const srcRows = { DRAFTKINGS: [], CIRCA: [] };
for (const l of src) { if (l === 'DRAFTKINGS' || l === 'CIRCA') cur = l; else srcRows[cur].push(l); }
for (const k of ['DRAFTKINGS', 'CIRCA']) {
  const dataRows = exp[k].flatMap(x => x.rows);
  // compare as multisets keyed by line text (order in file is by kickoff, source is by screenshot order)
  const a = [...dataRows].sort(), b = [...srcRows[k]].sort();
  if (a.length !== b.length) { console.log(`${k}: row count ${a.length} vs source ${b.length}`); bad++; }
  const sa = new Set(a), sb = new Set(b);
  for (const x of b) { checked++; if (!sa.has(x)) { bad++; console.log(`${k} MISMATCH source line not in data: ${x}`); } }
  for (const x of a) if (!sb.has(x)) { bad++; console.log(`${k} MISMATCH data line not in source: ${x}`); }
}
console.log(`value-by-value round trip: ${checked} source lines checked, ${bad} mismatch(es)`);
// pair-sum checks (report only)
const issues = [];
for (const r of d.records) for (const [mkt, [s1, s2]] of Object.entries({ spread: ['away', 'home'], total: ['over', 'under'], moneyline: ['away', 'home'] })) {
  const x = r.markets[mkt][s1], y = r.markets[mkt][s2];
  for (const f of ['bets', 'handle']) if (x[f] + y[f] !== 100) issues.push(`${r.book} ${r.game} ${mkt} ${f}: ${x[f]} + ${y[f]} = ${x[f] + y[f]}`);
  if (mkt === 'spread' && x.line !== -y.line) issues.push(`${r.book} ${r.game} spread lines not mirrored: ${x.line} / ${y.line}`);
  if (mkt === 'total' && x.line !== y.line) issues.push(`${r.book} ${r.game} total lines differ between rows: ${x.line} / ${y.line}`);
}
console.log(issues.length ? `PAIR ISSUES (${issues.length}):\n` + issues.join('\n') : 'all side pairs sum to 100 (bets and handle, all markets, both books); spread lines mirror; total rows agree');
console.log('games without kickoff time:', d.records.filter(r => !r.gameTime).length);
