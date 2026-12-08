// Builds data/splits.json from scripts/source/transcription-*.txt (values copied EXACTLY; nothing computed or guessed).
// Usage: node scripts/build-data.mjs
import fs from 'node:fs';
const dir = new URL('./source/', import.meta.url);
const src = fs.readFileSync(new URL('transcription-2026-12-06.txt', dir), 'utf8').split('\n');
const espn = JSON.parse(fs.readFileSync(new URL('espn-scoreboard-2026-12-06.json', dir), 'utf8'));
const ALIAS = { WAS: 'WSH' }; // ESPN abbreviation for Washington
const CAPTURED_AT = '2026-12-06T03:37:00-08:00';

const toPT = iso => { // ISO Z -> ISO with -08:00 (PST, no DST in December)
  const d = new Date(new Date(iso).getTime() - 8 * 3600e3);
  return d.toISOString().replace('Z', '').replace(/\.\d+$/, '') + '-08:00';
};
const kick = {};
for (const e of espn.events) {
  const c = e.competitions[0], h = c.competitors.find(x => x.homeAway === 'home').team.abbreviation, a = c.competitors.find(x => x.homeAway === 'away').team.abbreviation;
  kick[a + '@' + h] = toPT(e.date);
}
const MARK = { '▲': 'up', '▼': 'down' };
function parseLine(line) {
  const mon = /^\(Mon\)\s+/.test(line);
  const toks = line.replace(/^\(Mon\)\s+/, '').split(/[\s|]+/).filter(Boolean);
  const team = toks.shift();
  if (toks.length !== 9) throw new Error('bad line: ' + line);
  const vals = toks.map(t => { const m = t.match(/^([+-]?\d+(?:\.\d+)?)([▲▼])?$/); if (!m) throw new Error('bad token ' + t + ' in ' + line); return { v: parseFloat(m[1]), mv: m[2] ? MARK[m[2]] : null }; });
  return { mon, team, vals };
}
function sideObj(x3) { // [line, handle, bets]
  const o = { line: x3[0].v, bets: x3[2].v, handle: x3[1].v };
  const moved = {};
  if (x3[0].mv) moved.line = x3[0].mv; if (x3[1].mv) moved.handle = x3[1].mv; if (x3[2].mv) moved.bets = x3[2].mv;
  if (Object.keys(moved).length) o.moved = moved;
  return o;
}
const books = []; let cur = null;
for (const raw of src) {
  const line = raw.trim(); if (!line) continue;
  if (line === 'DRAFTKINGS' || line === 'CIRCA') { cur = { book: line === 'CIRCA' ? 'Circa' : 'DraftKings', rows: [] }; books.push(cur); continue; }
  cur.rows.push(parseLine(line));
}
const records = [];
for (const b of books) {
  if (b.rows.length % 2) throw new Error('odd rows for ' + b.book);
  for (let i = 0; i < b.rows.length; i += 2) {
    const A = b.rows[i], H = b.rows[i + 1];
    const away = ALIAS[A.team] || A.team, home = ALIAS[H.team] || H.team;
    const k = away + '@' + home;
    records.push({
      sport: 'NFL', game: `${away} @ ${home}`, away, home,
      gameTime: kick[k] || null,
      book: b.book, capturedAt: CAPTURED_AT, timeSource: 'upload',
      markets: {
        spread: { away: sideObj(A.vals.slice(0, 3)), home: sideObj(H.vals.slice(0, 3)) },
        total: { over: sideObj(A.vals.slice(3, 6)), under: sideObj(H.vals.slice(3, 6)) },
        moneyline: { away: sideObj(A.vals.slice(6, 9)), home: sideObj(H.vals.slice(6, 9)) }
      }
    });
  }
}
// order: by game time, then Circa before DraftKings
records.sort((a, b) => (a.gameTime || 'z').localeCompare(b.gameTime || 'z') || a.game.localeCompare(b.game) || a.book.localeCompare(b.book));
const out = {
  version: 2, updatedAt: CAPTURED_AT,
  settings: { divergenceThreshold: 15, bookDisagreementThreshold: 15, moneylineLineDiff: 15 },
  notes: 'Transcribed by hand from Circa Sports and DraftKings Sportsbook screenshots. Total rows: top (away) row = Over, bottom (home) row = Under. "moved" = ▲/▼ arrow shown on that value in the screenshot. No capture time on screenshots; capturedAt = upload time (timeSource: upload). WAS is stored as WSH (ESPN abbreviation).',
  records
};
fs.writeFileSync(new URL('../data/splits.json', import.meta.url), JSON.stringify(out, null, 1).replace(/\n\s+("line"|"bets"|"handle"|"moved")/g, ' $1').replace(/\n\s+\}(,?)\n/g, ' }$1\n'));
const unmatched = records.filter(r => !r.gameTime).map(r => r.game);
console.log(`wrote ${records.length} records; games without ESPN kickoff: ${[...new Set(unmatched)].join(', ') || 'none'}`);
