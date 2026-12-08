#!/usr/bin/env node
// Import a VSIN rendered-page text file into data/splits.json.
// Usage: node scripts/import-vsin.mjs [vsin-text/YYYY-MM-DD-HHMM.txt]
// Default: newest .txt in vsin-text/.
//
// Merge rules:
//   • New VSIN records (source=VSIN) replace any previous VSIN record for the
//     same sport + kickoff date (PT, from ESPN gameTime when known; otherwise
//     the VSIN board date) + away + home + book. This avoids duplicates when a
//     late PT kickoff is listed under the next calendar day on the board
//     (e.g. 9 PM PT Saturday listed as Sunday). Screenshot / other-source
//     records are kept as history; the UI shows the latest capturedAt.
//   • Games that finished more than STALE_HOURS (6) ago are dropped. If ESPN
//     status is unavailable (game already off the board), kickoff + a typical
//     game length is used.
// Kickoff times are matched from ESPN public scoreboards (?dates=YYYYMMDD).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STALE_HOURS = 6;
const TYPICAL_LENGTH_MS = { NFL: 3.5 * 3600e3, NBA: 2.5 * 3600e3, NHL: 2.75 * 3600e3 };
const ESPN = {
  NFL: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',
  NBA: 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard',
  NHL: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard'
};
const UA = 'betting-splits-dash/1.0 (VSIN import; personal dashboard)';

// Full / short names → ESPN abbreviations (logos + scoreboard matching).
const TEAMS = {
  NFL: {
    'arizona cardinals': 'ARI', 'atlanta falcons': 'ATL', 'baltimore ravens': 'BAL',
    'buffalo bills': 'BUF', 'carolina panthers': 'CAR', 'chicago bears': 'CHI',
    'cincinnati bengals': 'CIN', 'cleveland browns': 'CLE', 'dallas cowboys': 'DAL',
    'denver broncos': 'DEN', 'detroit lions': 'DET', 'green bay packers': 'GB',
    'houston texans': 'HOU', 'indianapolis colts': 'IND', 'jacksonville jaguars': 'JAX',
    'kansas city chiefs': 'KC', 'las vegas raiders': 'LV', 'los angeles chargers': 'LAC',
    'los angeles rams': 'LAR', 'miami dolphins': 'MIA', 'minnesota vikings': 'MIN',
    'new england patriots': 'NE', 'new orleans saints': 'NO', 'new york giants': 'NYG',
    'new york jets': 'NYJ', 'philadelphia eagles': 'PHI', 'pittsburgh steelers': 'PIT',
    'san francisco 49ers': 'SF', 'seattle seahawks': 'SEA', 'tampa bay buccaneers': 'TB',
    'tennessee titans': 'TEN', 'washington commanders': 'WSH', 'wash commanders': 'WSH',
    'commanders': 'WSH'
  },
  NBA: {
    'atlanta hawks': 'ATL', 'boston celtics': 'BOS', 'brooklyn nets': 'BKN',
    'charlotte hornets': 'CHA', 'chicago bulls': 'CHI', 'cleveland cavaliers': 'CLE',
    'dallas mavericks': 'DAL', 'denver nuggets': 'DEN', 'detroit pistons': 'DET',
    'golden state warriors': 'GS', 'houston rockets': 'HOU', 'indiana pacers': 'IND',
    'la clippers': 'LAC', 'los angeles clippers': 'LAC', 'los angeles lakers': 'LAL',
    'memphis grizzlies': 'MEM', 'miami heat': 'MIA', 'milwaukee bucks': 'MIL',
    'minnesota timberwolves': 'MIN', 'new orleans pelicans': 'NO', 'new york knicks': 'NY',
    'oklahoma city thunder': 'OKC', 'orlando magic': 'ORL', 'philadelphia 76ers': 'PHI',
    'phoenix suns': 'PHX', 'portland trail blazers': 'POR', 'sacramento kings': 'SAC',
    'san antonio spurs': 'SA', 'toronto raptors': 'TOR', 'utah jazz': 'UTAH',
    'washington wizards': 'WSH'
  },
  NHL: {
    'anaheim ducks': 'ANA', 'boston bruins': 'BOS', 'buffalo sabres': 'BUF',
    'calgary flames': 'CGY', 'carolina hurricanes': 'CAR', 'chicago blackhawks': 'CHI',
    'colorado avalanche': 'COL', 'columbus blue jackets': 'CBJ', 'dallas stars': 'DAL',
    'detroit red wings': 'DET', 'edmonton oilers': 'EDM', 'florida panthers': 'FLA',
    'los angeles kings': 'LA', 'minnesota wild': 'MIN', 'montreal canadiens': 'MTL',
    'nashville predators': 'NSH', 'new jersey devils': 'NJ', 'new york islanders': 'NYI',
    'new york rangers': 'NYR', 'ottawa senators': 'OTT', 'philadelphia flyers': 'PHI',
    'pittsburgh penguins': 'PIT', 'san jose sharks': 'SJ', 'seattle kraken': 'SEA',
    'st louis blues': 'STL', 'st. louis blues': 'STL', 'tampa bay lightning': 'TB',
    'toronto maple leafs': 'TOR', 'utah hockey club': 'UTAH', 'utah mammoth': 'UTAH',
    'vancouver canucks': 'VAN', 'vegas golden knights': 'VGK', 'washington capitals': 'WSH',
    'winnipeg jets': 'WPG'
  }
};

const problems = [];
function warn(msg) { problems.push(msg); console.warn('! ' + msg); }
function normalizeOffset(off) {
  const s = String(off || '').replace(/^GMT/, '').replace(/^UTC/, '') || '-08:00';
  const m = s.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return '-08:00';
  return m[1] + m[2].padStart(2, '0') + ':' + (m[3] || '00');
}

function normName(s) {
  return String(s).toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
}
function abbrFor(sport, name) {
  const n = normName(name);
  const map = TEAMS[sport] || {};
  if (map[n]) return map[n];
  // already an abbreviation?
  const up = String(name).trim().toUpperCase();
  if (Object.values(map).includes(up)) return up;
  return null;
}

function parseCell(raw) {
  const s = String(raw).trim();
  if (s === '-' || s === '−' || s === '–') return { v: null };
  const m = s.match(/^([+\-−]?)(\d{1,3}(?:,\d{3})*|\d+)(\.\d+)?(%)?([▲▼])?$/);
  if (!m) return { error: 'bad cell: ' + JSON.stringify(raw) };
  const num = parseFloat((m[1] === '−' ? '-' : m[1]) + m[2].replace(/,/g, '') + (m[3] || ''));
  return { v: num, moved: m[5] === '▲' ? 'up' : m[5] === '▼' ? 'down' : null };
}
function sideObj(lineCell, handleCell, betsCell) {
  const o = { line: lineCell.v, bets: betsCell.v, handle: handleCell.v };
  const moved = {};
  if (lineCell.moved) moved.line = lineCell.moved;
  if (handleCell.moved) moved.handle = handleCell.moved;
  if (betsCell.moved) moved.bets = betsCell.moved;
  if (Object.keys(moved).length) o.moved = moved;
  return o;
}

function parseReadClock(s) {
  // "5:12 AM PT" or "5:12 PM PT"
  const m = String(s).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*PT$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ap = m[3].toUpperCase();
  if (ap === 'AM') { if (h === 12) h = 0; } else if (h !== 12) h += 12;
  return { h, min };
}
function isoPT(year, month, day, h = 0, min = 0) {
  const mm = String(month).padStart(2, '0'), dd = String(day).padStart(2, '0');
  const hh = String(h).padStart(2, '0'), mi = String(min).padStart(2, '0');
  // December–February are PST (-08:00); this dashboard is for winter 2026 boards.
  // For a reusable importer we still emit a zoned offset from America/Los_Angeles.
  const guess = new Date(`${year}-${mm}-${dd}T${hh}:${mi}:00-08:00`);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(guess);
  const get = t => parts.find(p => p.type === t)?.value;
  const offset = normalizeOffset(get('timeZoneName'));
  return `${year}-${mm}-${dd}T${hh}:${mi}:00${offset}`;
}
function parseDateHeader(line, fileYear, fileMonth) {
  const m = line.trim().match(/^(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY),\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+(\d{1,2})$/i);
  if (!m) return null;
  const months = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const month = months[m[2].toUpperCase()], day = parseInt(m[3], 10);
  let year = fileYear;
  if (fileMonth === 12 && month === 1) year = fileYear + 1;
  if (fileMonth === 1 && month === 12) year = fileYear - 1;
  return { year, month, day, ymd: `${year}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}` };
}

function parseVsinText(text, fileMeta) {
  const lines = text.split(/\r?\n/);
  const records = [];
  let book = null, sport = null, capturedAt = null, gameDate = null;
  const pending = [];

  function flushPair() {
    if (pending.length === 0) return;
    if (pending.length !== 2) {
      warn(`${book}/${sport}: unpaired row(s): ${pending.map(p => p.team).join(', ')}`);
      pending.length = 0;
      return;
    }
    const [A, H] = pending; pending.length = 0;
    const away = abbrFor(sport, A.team), home = abbrFor(sport, H.team);
    if (!away) warn(`Unknown ${sport} team: ${A.team}`);
    if (!home) warn(`Unknown ${sport} team: ${H.team}`);
    if (!away || !home || !book || !sport || !capturedAt || !gameDate) return;
    records.push({
      sport, game: `${away} @ ${home}`, away, home,
      gameDate: gameDate.ymd, // ESPN dates= key; stripped before write
      gameTime: null,
      book, capturedAt, timeSource: 'vsin', source: 'VSIN',
      markets: {
        spread: { away: sideObj(A.spreadL, A.spreadH, A.spreadB), home: sideObj(H.spreadL, H.spreadH, H.spreadB) },
        total: { over: sideObj(A.totalL, A.totalH, A.totalB), under: sideObj(H.totalL, H.totalH, H.totalB) },
        moneyline: { away: sideObj(A.mlL, A.mlH, A.mlB), home: sideObj(H.mlL, H.mlH, H.mlB) }
      }
    });
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) { flushPair(); continue; }
    if (line.startsWith('#') && !line.startsWith('##')) continue;

    const board = line.match(/^##\s+(DraftKings|Circa)\s*\|\s*(NFL|NBA|NHL)\s*\|\s*read\s+(.+?)\s*$/i);
    if (board) {
      flushPair();
      book = board[1] === 'Circa' ? 'Circa' : 'DraftKings';
      sport = board[2].toUpperCase();
      const clock = parseReadClock(board[3]);
      if (!clock) { warn(`Bad read time on line ${i + 1}: ${line}`); capturedAt = null; }
      else capturedAt = isoPT(fileMeta.year, fileMeta.month, fileMeta.day, clock.h, clock.min);
      gameDate = null;
      continue;
    }
    const dh = parseDateHeader(line, fileMeta.year, fileMeta.month);
    if (dh) { flushPair(); gameDate = dh; continue; }

    if (!line.includes('|')) { warn(`Skipped line ${i + 1}: ${line}`); continue; }
    const parts = line.split('|').map(s => s.trim());
    if (parts.length !== 10) { warn(`Line ${i + 1} has ${parts.length} fields (expected 10): ${line}`); continue; }
    const cells = parts.slice(1).map(parseCell);
    const bad = cells.find(c => c.error);
    if (bad) { warn(`Line ${i + 1}: ${bad.error} in ${line}`); continue; }
    if (!book || !sport || !capturedAt) { warn(`Line ${i + 1} before a board header: ${line}`); continue; }
    if (!gameDate) { warn(`Line ${i + 1} has no date header above it: ${line}`); continue; }
    pending.push({
      team: parts[0],
      spreadL: cells[0], spreadH: cells[1], spreadB: cells[2],
      totalL: cells[3], totalH: cells[4], totalB: cells[5],
      mlL: cells[6], mlH: cells[7], mlB: cells[8]
    });
    if (pending.length === 2) flushPair();
  }
  flushPair();
  return records;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}

function toPTISOFromUtc(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(d);
  const get = t => parts.find(p => p.type === t)?.value;
  const offset = normalizeOffset(get('timeZoneName'));
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}${offset}`;
}

async function loadEspn(records) {
  const needed = new Map(); // sport|ymd -> true
  for (const r of records) needed.set(r.sport + '|' + r.gameDate, true);
  const index = {}; // sport|AWAY@HOME|ymd and sport|AWAY@HOME (unique)
  const byAbbr = {};
  for (const key of needed.keys()) {
    const [sport, ymd] = key.split('|');
    const url = `${ESPN[sport]}?dates=${ymd}`;
    let data;
    try { data = await fetchJson(url); }
    catch (e) { warn(`ESPN fetch failed for ${sport} ${ymd}: ${e.message}`); continue; }
    for (const e of data.events || []) {
      const c = e.competitions?.[0]; if (!c) continue;
      const home = c.competitors.find(x => x.homeAway === 'home')?.team?.abbreviation;
      const away = c.competitors.find(x => x.homeAway === 'away')?.team?.abbreviation;
      if (!home || !away) continue;
      const rec = {
        gameTime: toPTISOFromUtc(e.date),
        kickoffUtc: e.date,
        state: e.status?.type?.state,
        completed: !!(e.status?.type?.completed || e.status?.type?.name === 'STATUS_FINAL' || e.status?.type?.state === 'post'),
        sport, away, home, ymd
      };
      index[`${sport}|${away}@${home}|${ymd}`] = rec;
      const loose = `${sport}|${away}@${home}`;
      if (!byAbbr[loose] || byAbbr[loose].ymd === ymd) byAbbr[loose] = rec;
    }
  }
  return { index, byAbbr };
}

// YYYYMMDD in America/Los_Angeles. Prefer ESPN kickoff so board-date vs
// late-PT kickoff mismatches still identify the same game.
function gameDay(r) {
  if (r.gameTime) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(r.gameTime));
    return p.replace(/-/g, '');
  }
  if (r.gameDate) return String(r.gameDate).replace(/-/g, '');
  return '';
}
function recKey(r) { return [r.sport, gameDay(r), r.away, r.home, r.book].join('|'); }
function vsinKey(r) { return recKey(r) + '|VSIN'; }
function gameKey(r) { return `${r.sport}|${r.away}@${r.home}|${gameDay(r)}`; }
function isVsin(r) { return r.source === 'VSIN' || r.timeSource === 'vsin'; }

function isFinishedStale(espn, sport, rec, now = Date.now()) {
  const start = Date.parse(espn?.kickoffUtc || espn?.gameTime || rec?.gameTime);
  if (!start) return false;
  const end = start + (TYPICAL_LENGTH_MS[sport] || 3 * 3600e3);
  return now - end > STALE_HOURS * 3600e3;
}

function extremePair(a, b) {
  return (a === 0 && b === 100) || (a === 100 && b === 0) || (a === 50 && b === 50);
}
function isLowVolumeMarket(rec, mkey) {
  const sides = mkey === 'total' ? ['over', 'under'] : ['away', 'home'];
  const m = rec.markets?.[mkey]; if (!m) return false;
  const b0 = m[sides[0]]?.bets, b1 = m[sides[1]]?.bets;
  const h0 = m[sides[0]]?.handle, h1 = m[sides[1]]?.handle;
  if (![b0, b1, h0, h1].every(v => typeof v === 'number')) return false;
  return extremePair(b0, b1) && extremePair(h0, h1);
}

function tallyDivergences(records, threshold = 15) {
  // Pair latest VSIN (or latest overall) per game for reporting
  const games = new Map();
  for (const r of records) {
    const k = [r.sport, gameDay(r), r.away, r.home].join('|');
    const g = games.get(k) || { sport: r.sport, game: r.game, recs: {} };
    const prev = g.recs[r.book];
    if (!prev || Date.parse(r.capturedAt) >= Date.parse(prev.capturedAt)) g.recs[r.book] = r;
    games.set(k, g);
  }
  const sharp = [], dis = [];
  const MARKETS = [['spread', 'away', 'home', 'Spread'], ['total', 'over', 'under', 'Total'], ['moneyline', 'away', 'home', 'Moneyline']];
  for (const g of games.values()) {
    for (const [book, r] of Object.entries(g.recs)) {
      for (const [mkey, s1, s2, lab0] of MARKETS) {
        const lab = (mkey === 'spread' && r.sport === 'NHL') ? 'Puck line' : lab0;
        if (isLowVolumeMarket(r, mkey)) continue;
        for (const [side, name] of [[s1, s1 === 'over' ? 'Over' : r.away], [s2, s2 === 'under' ? 'Under' : r.home]]) {
          const x = r.markets[mkey][side];
          if (typeof x.bets !== 'number' || typeof x.handle !== 'number') continue;
          const gap = x.handle - x.bets;
          if (gap >= threshold) sharp.push({ gap, txt: `${r.sport} ${r.game} · ${book} · ${lab} ${name}: handle ${x.handle}% vs bets ${x.bets}%` });
        }
      }
    }
    const c = g.recs.Circa, d = g.recs.DraftKings;
    if (!c || !d) continue;
    for (const [mkey, s1, s2, lab0] of MARKETS) {
      if (isLowVolumeMarket(c, mkey) || isLowVolumeMarket(d, mkey)) continue;
      const lab = (mkey === 'spread' && c.sport === 'NHL') ? 'Puck line' : lab0;
      for (const field of ['bets', 'handle']) {
        const a = c.markets[mkey][s1][field], b = d.markets[mkey][s1][field];
        if (typeof a !== 'number' || typeof b !== 'number') continue;
        const gap = Math.abs(a - b);
        if (gap >= threshold) {
          const name = s1 === 'over' ? 'Over' : c.away;
          dis.push({ gap, txt: `${c.sport} ${c.game} · ${lab} ${name} ${field}: Circa ${a}% vs DK ${b}%` });
        }
      }
    }
  }
  sharp.sort((a, b) => b.gap - a.gap);
  dis.sort((a, b) => b.gap - a.gap);
  return { sharp, dis };
}

function latestTxt(dir) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort();
  if (!files.length) throw new Error('No .txt files in ' + dir);
  return path.join(dir, files[files.length - 1]);
}
function fileMetaFrom(name, text) {
  const base = path.basename(name);
  let year, month, day;
  const fn = base.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (fn) { year = +fn[1]; month = +fn[2]; day = +fn[3]; }
  const hdr = text.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s+(\d{1,2})\s+(\d{4})/i)
    || text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (!year && hdr && hdr[3] && /[A-Za-z]/.test(hdr[1])) {
    const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    year = +hdr[3]; month = months[hdr[1].slice(0, 3).toLowerCase()]; day = +hdr[2];
  }
  if (!year) throw new Error('Cannot determine file date from name or header: ' + base);
  return { year, month, day, base };
}

async function main() {
  const dir = path.join(ROOT, 'vsin-text');
  const srcPath = path.resolve(process.argv[2] || latestTxt(dir));
  const text = fs.readFileSync(srcPath, 'utf8');
  const meta = fileMetaFrom(srcPath, text);
  console.log(`Parsing ${srcPath}`);
  const incoming = parseVsinText(text, meta);
  const espn = await loadEspn(incoming);

  let unmatched = 0;
  for (const r of incoming) {
    const ev = espn.index[`${r.sport}|${r.away}@${r.home}|${r.gameDate}`]
      || espn.byAbbr[`${r.sport}|${r.away}@${r.home}`];
    if (ev?.gameTime) r.gameTime = ev.gameTime;
    else { unmatched++; warn(`No ESPN kickoff for ${r.sport} ${r.game} (${r.gameDate})`); }
    r._espn = ev || null;
  }

  const existingPath = path.join(ROOT, 'data/splits.json');
  const existing = JSON.parse(fs.readFileSync(existingPath, 'utf8'));
  const staleKeys = new Set();
  const seenGames = new Map();
  for (const r of [...existing.records, ...incoming]) {
    const ev = r._espn || espn.index[`${r.sport}|${r.away}@${r.home}|${r.gameDate}`] || espn.byAbbr[`${r.sport}|${r.away}@${r.home}`];
    const gk = gameKey(r);
    if (isFinishedStale(ev, r.sport, r)) staleKeys.add(gk);
    if (ev) seenGames.set(gk, ev);
  }

  // Keep non-VSIN history; replace previous VSIN rows for the same game+book.
  const incomingKeys = new Set(incoming.map(vsinKey));
  const kept = (existing.records || []).filter(r => {
    if (staleKeys.has(gameKey(r))) return false;
    if (isVsin(r) && incomingKeys.has(vsinKey(r))) return false;
    return true;
  });

  const fresh = incoming.filter(r => !staleKeys.has(gameKey(r)));
  const droppedStale = incoming.length - fresh.length;
  if (droppedStale) console.log(`Dropped ${droppedStale} incoming record(s) for games finished > ${STALE_HOURS}h ago`);

  const records = [...kept, ...fresh].map(r => {
    const { gameDate, _espn, ...rest } = r;
    return rest;
  });
  records.sort((a, b) => (a.gameTime || 'z').localeCompare(b.gameTime || 'z') || a.sport.localeCompare(b.sport) || a.game.localeCompare(b.game) || a.book.localeCompare(b.book) || (a.capturedAt || '').localeCompare(b.capturedAt || ''));

  const out = {
    version: 3,
    updatedAt: fresh[0]?.capturedAt || isoPT(meta.year, meta.month, meta.day, 0, 0),
    settings: existing.settings || { divergenceThreshold: 15, bookDisagreementThreshold: 15, moneylineLineDiff: 15 },
    notes: 'Latest boards are VSIN Pro (source: VSIN, timeSource: vsin, capturedAt = board read time in PT). Older Circa/DraftKings screenshot records (timeSource: upload) are kept as history; the UI shows the latest capture per game+book. Total rows: top = Over, bottom = Under. "moved" = ▲/▼ in the source. Values are stored exactly as read; 0/100 and 50/50 Circa markets may be low-volume.',
    records
  };
  fs.writeFileSync(existingPath, JSON.stringify(out, null, 2) + '\n');

  // Summary
  const by = {};
  for (const r of fresh) {
    const k = `${r.sport} ${r.book}`;
    by[k] = (by[k] || 0) + 1;
  }
  const games = new Set(fresh.map(r => `${r.sport}|${r.game}|${r.gameDate}`));
  const gamesBySport = {};
  for (const r of fresh) {
    gamesBySport[r.sport] = gamesBySport[r.sport] || new Set();
    gamesBySport[r.sport].add(`${r.game}|${r.gameDate}`);
  }
  console.log('\nRecords written:', records.length, `(${fresh.length} new VSIN, ${kept.length} historical kept)`);
  console.log('New VSIN records by sport/book:');
  for (const k of Object.keys(by).sort()) console.log(`  ${k}: ${by[k]}`);
  console.log('Unique games by sport:');
  for (const s of ['NFL', 'NBA', 'NHL']) console.log(`  ${s}: ${gamesBySport[s]?.size || 0}`);
  console.log('ESPN kickoff unmatched:', unmatched);

  const { sharp, dis } = tallyDivergences(records);
  console.log('\nTop 5 sharp vs public (low-volume 0/100 & 50/50 markets excluded):');
  sharp.slice(0, 5).forEach((x, i) => console.log(`  ${i + 1}. +${x.gap}  ${x.txt}`));
  console.log('Top 5 Circa vs DK (low-volume markets excluded):');
  dis.slice(0, 5).forEach((x, i) => console.log(`  ${i + 1}. ${x.gap}  ${x.txt}`));
  if (problems.length) {
    console.log(`\nParse/match issues (${problems.length}):`);
    problems.forEach(p => console.log('  - ' + p));
  } else console.log('\nNo parse problems.');
}

main().catch(err => { console.error(err); process.exit(1); });
