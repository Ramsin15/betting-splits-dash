#!/usr/bin/env node
// Compare two VSIN pipe-delimited dumps for report-worthy changes.
import fs from 'node:fs';

function parse(path) {
  const text = fs.readFileSync(path, 'utf8');
  const boards = [];
  let book, sport, date;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || (line.startsWith('#') && !line.startsWith('##'))) continue;
    const bh = line.match(/^## (DraftKings|Circa) \| (NFL|NBA|NHL) \| read /);
    if (bh) { book = bh[1]; sport = bh[2]; date = null; continue; }
    if (/^(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY), /i.test(line)) {
      date = line; continue;
    }
    if (!line.includes('|')) continue;
    const parts = line.split('|').map(s => s.trim());
    if (parts.length !== 10) {
      console.warn('bad row', path, line);
      continue;
    }
    const [team, sprLine, sprH, sprB, totLine, totH, totB, mlLine, mlH, mlB] = parts;
    boards.push({ book, sport, date, team, sprLine, sprH, sprB, totLine, totH, totB, mlLine, mlH, mlB, raw: line });
  }
  return boards;
}

function pct(s) {
  if (s == null) return null;
  const m = String(s).replace(/[▲▼]/g, '').trim();
  if (m === '-' || m === '−' || m === '–' || m === '') return null;
  const n = Number(m.replace(/%/g, ''));
  return Number.isFinite(n) ? n : null;
}
function lineVal(s) {
  if (s == null) return null;
  const m = String(s).replace(/[▲▼]/g, '').replace(/,/g, '').trim();
  if (m === '-' || m === '−' || m === '–' || m === '') return null;
  const n = Number(m);
  return Number.isFinite(n) ? n : null;
}
function pairKey(rows, i) {
  // rows are away then home
  const a = rows[i], b = rows[i + 1];
  return [a.sport, a.book, a.date, a.team, b.team].join(' || ');
}

function pairGames(rows) {
  const games = [];
  let i = 0;
  while (i < rows.length) {
    const a = rows[i], b = rows[i + 1];
    if (!b || a.book !== b.book || a.sport !== b.sport || a.date !== b.date) {
      console.warn('unpaired', a.book, a.sport, a.team);
      i += 1; continue;
    }
    games.push({
      key: pairKey(rows, i),
      sport: a.sport, book: a.book, date: a.date,
      away: a.team, home: b.team,
      spreadLine: lineVal(a.sprLine),
      totalLine: lineVal(a.totLine),
      sides: {
        spreadAway: { handle: pct(a.sprH), bets: pct(a.sprB), line: a.sprLine },
        spreadHome: { handle: pct(b.sprH), bets: pct(b.sprB), line: b.sprLine },
        totalOver: { handle: pct(a.totH), bets: pct(a.totB), line: a.totLine },
        totalUnder: { handle: pct(b.totH), bets: pct(b.totB), line: b.totLine },
        mlAway: { handle: pct(a.mlH), bets: pct(a.mlB), line: a.mlLine },
        mlHome: { handle: pct(b.mlH), bets: pct(b.mlB), line: b.mlLine },
      }
    });
    i += 2;
  }
  return games;
}

const isLowVol = (h, b) => {
  if (h == null || b == null) return true;
  const pair = [h, b].sort((x, y) => x - y).join('/');
  // 0/100, 100/0, 0/0, 100/100, 50/50
  if ((h === 0 && b === 100) || (h === 100 && b === 0) || (h === 0 && b === 0) || (h === 100 && b === 100) || (h === 50 && b === 50)) return true;
  return false;
};
const marketLowVol = (side) => isLowVol(side.handle, side.bets);
const bothBooksLowVol = (c, k) => {
  // ignore if either book is 0/100 or 50/50 style thin market on that field
  const thin = (v) => v === 0 || v === 50 || v === 100;
  // The instruction: ignore 0/100 and 50/50 low-volume markets.
  // Treat a Circa-vs-DK comparison as low-volume if either book's handle/bets pair is 0/100 or 50/50,
  // or if the compared field itself is 0, 50, or 100 on both books in a 0/100 or 50/50 pattern.
  return false;
};

const oldG = pairGames(parse(process.argv[2]));
const newG = pairGames(parse(process.argv[3]));
const oldBy = Object.fromEntries(oldG.map(g => [g.key, g]));

const SIDE_LABEL = {
  spreadAway: 'Spread away', spreadHome: 'Spread home',
  totalOver: 'Total Over', totalUnder: 'Total Under',
  mlAway: 'ML away', mlHome: 'ML home',
};

// NFL line moves >= 0.5
const lineMoves = [];
for (const g of newG) {
  if (g.sport !== 'NFL') continue;
  const o = oldBy[g.key];
  if (!o) {
    // new game — not a "move"
    continue;
  }
  const chk = (lab, a, b) => {
    if (a == null || b == null) return;
    const d = Math.abs(a - b);
    if (d >= 0.5) lineMoves.push({ game: g.away + ' @ ' + g.home, book: g.book, lab, from: a, to: b, d, date: g.date });
  };
  chk('spread', o.spreadLine, g.spreadLine);
  chk('total', o.totalLine, g.totalLine);
}

// handle vs bets 30+
function sharpFlags(games) {
  const out = [];
  for (const g of games) {
    for (const [k, lab] of Object.entries(SIDE_LABEL)) {
      const s = g.sides[k];
      if (s.handle == null || s.bets == null) continue;
      const gap = s.handle - s.bets;
      if (Math.abs(gap) >= 30) {
        out.push({
          id: g.key + ' || ' + k,
          gap: Math.abs(gap), signed: gap,
          game: g.away + ' @ ' + g.home, book: g.book, sport: g.sport, date: g.date,
          lab, handle: s.handle, bets: s.bets, line: s.line,
        });
      }
    }
  }
  return out;
}

const oldSharp = Object.fromEntries(sharpFlags(oldG).map(x => [x.id, x]));
const newSharp = sharpFlags(newG);
const newSharpOnly = newSharp.filter(x => !oldSharp[x.id]);

// Circa vs DK gaps 30+, ignore 0/100 and 50/50
function bookIndex(games) {
  const by = {};
  for (const g of games) {
    const k = [g.sport, g.date, g.away, g.home].join(' || ');
    (by[k] ||= { sport: g.sport, date: g.date, away: g.away, home: g.home })[g.book] = g;
  }
  return by;
}
const FIELDS = [
  ['spreadAway', 'handle', 'Spread handle'],
  ['spreadAway', 'bets', 'Spread bets'],
  ['totalOver', 'handle', 'Total handle'],
  ['totalOver', 'bets', 'Total bets'],
  ['mlAway', 'handle', 'ML handle'],
  ['mlAway', 'bets', 'ML bets'],
];
function isThinMarket(side) {
  return marketLowVol(side);
}
function bookGaps(games) {
  const by = bookIndex(games);
  const out = [];
  for (const [id, g] of Object.entries(by)) {
    if (!g.Circa || !g.DraftKings) continue;
    for (const [side, field, lab] of FIELDS) {
      const c = g.Circa.sides[side];
      const k = g.DraftKings.sides[side];
      if (isThinMarket(c) || isThinMarket(k)) continue;
      const cv = c[field], kv = k[field];
      if (cv == null || kv == null) continue;
      const gap = Math.abs(cv - kv);
      if (gap >= 30) {
        out.push({
          id: id + ' || ' + side + ' || ' + field,
          gap, game: g.away + ' @ ' + g.home, sport: g.sport, date: g.date,
          lab, circa: cv, dk: kv,
        });
      }
    }
  }
  return out;
}
const oldGaps = Object.fromEntries(bookGaps(oldG).map(x => [x.id, x]));
const newGaps = bookGaps(newG);
const newGapsOnly = newGaps.filter(x => !oldGaps[x.id]);

console.log('=== NFL LINE MOVES (>=0.5) since previous file ===');
if (!lineMoves.length) console.log('(none)');
for (const m of lineMoves) {
  console.log(`  ${m.book} ${m.date} ${m.game} ${m.lab}: ${m.from} -> ${m.to} (${m.d >= 0 ? '+' : ''}${(m.to - m.from)})`);
}

console.log('\n=== NEW handle-vs-bets gaps (>=30) ===');
if (!newSharpOnly.length) console.log('(none)');
for (const x of newSharpOnly.sort((a,b)=>b.gap-a.gap)) {
  console.log(`  ${x.gap}  ${x.sport} ${x.book} ${x.date} ${x.game} ${x.lab} ${x.line}: handle ${x.handle}% vs bets ${x.bets}%`);
}

console.log('\n=== NEW Circa-vs-DK gaps (>=30, excluding 0/100 and 50/50) ===');
if (!newGapsOnly.length) console.log('(none)');
for (const x of newGapsOnly.sort((a,b)=>b.gap-a.gap)) {
  console.log(`  ${x.gap}  ${x.sport} ${x.date} ${x.game} ${x.lab}: Circa ${x.circa}% vs DK ${x.dk}%`);
}

console.log('\n=== counts ===');
console.log('old games', oldG.length, 'new games', newG.length);
console.log('all sharp>=30 now', newSharp.length, 'new', newSharpOnly.length);
console.log('all book>=30 now (filtered)', newGaps.length, 'new', newGapsOnly.length);
