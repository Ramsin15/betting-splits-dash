#!/usr/bin/env node
// Convert raw VSIN innerText board dumps into the pipe-delimited import format.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const out = process.argv[3];
if (!dir || !out) {
  console.error('usage: convert-vsin-raw.mjs <raw-dir> <out-txt>');
  process.exit(1);
}

const BOARD_FILES = [
  '01-nfl-draftkings.txt',
  '02-nfl-circa.txt',
  '03-nba-draftkings.txt',
  '04-nba-circa.txt',
  '05-nhl-draftkings.txt',
  '06-nhl-circa.txt',
];

const problems = [];
function warn(msg) { problems.push(msg); console.warn('! ' + msg); }

function glueArrows(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n([▲▼])/g, '$1');
}

const DATE_RE = /^(NFL|NBA|NHL)\s+-\s+(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY),\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+\d{1,2}\b/i;

function dateHeaderOut(line) {
  const m = String(line).trim().match(/(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY),\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+(\d{1,2})/i);
  if (!m) return null;
  return m[1].toUpperCase() + ', ' + m[2].toUpperCase() + ' ' + m[3];
}

function parseBoardHeader(firstLine) {
  const m = firstLine.match(/^BOARD:\s*(DraftKings|Circa)\s*\|\s*(NFL|NBA|NHL)\s*\|\s*read\s+(.+?)\s*\|\s*URL:/i);
  if (!m) return null;
  return { book: m[1] === 'Circa' ? 'Circa' : 'DraftKings', sport: m[2].toUpperCase(), read: m[3].trim() };
}

// A value cell: line, percent, money odds, or dash placeholder; optional movement arrow.
const VALUE_RE = /^([+\-−–]?(\d{1,3}(?:,\d{3})*|\d+)(\.\d+)?%?|-|−|–)[▲▼]?$/;

function isValue(tok) {
  return VALUE_RE.test(tok);
}

function isPrefix(tok) {
  return tok === '↺' || tok === '↻' || /^\d+$/.test(tok);
}

function parseBoard(fname, raw) {
  const text = glueArrows(raw);
  const lines = text.split('\n');
  const meta = parseBoardHeader(lines[0] || '');
  if (!meta) warn(fname + ': bad or missing BOARD header: ' + (lines[0] || ''));

  const body = [];
  let seenTable = false;
  let buf = []; // token buffer for the current row

  function flush(reason) {
    if (!buf.length) return;
    // strip leading prefixes
    const tokens = buf.slice();
    buf = [];
    while (tokens.length && isPrefix(tokens[0]) && !(tokens.length === 10 && isValue(tokens[0]))) {
      // A lone 0 can be a spread (NBA pick'em) but never the first token of a new row
      // because a row always starts with a team name (optionally after ↺ / ticket count).
      tokens.shift();
    }
    if (!tokens.length) return;
    const team = tokens[0];
    const cells = tokens.slice(1);
    if (cells.length !== 9 || !cells.every(isValue) || isValue(team)) {
      warn(`${fname}: bad row (${reason}): team=${JSON.stringify(team)} cells=${JSON.stringify(cells)}`);
      return;
    }
    body.push(team + ' | ' + cells.join(' | '));
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!seenTable) {
      if (DATE_RE.test(trimmed) || (trimmed.includes('SPREAD') && DATE_RE.test(trimmed))) {
        seenTable = true;
      } else {
        continue;
      }
    }
    if (DATE_RE.test(trimmed) || (trimmed.includes('SPREAD') && DATE_RE.test(trimmed.split('\t')[0] || trimmed))) {
      flush('before-date');
      const dh = dateHeaderOut(trimmed);
      if (dh) body.push(dh);
      else warn(fname + ': unparsed date header: ' + trimmed);
      continue;
    }
    const parts = line.split('\t').map(s => s.trim()).filter(s => s !== '');
    for (const tok of parts) {
      if (isPrefix(tok) && buf.length === 0) {
        buf.push(tok);
        continue;
      }
      // New team name starts a new row when we already have a complete-or-started row
      // with a team in it. A team name is any token that is not a value and not a prefix.
      if (!isValue(tok) && !isPrefix(tok) && buf.some(t => !isPrefix(t) && !isValue(t))) {
        flush('new-team');
      }
      buf.push(tok);
      // If we have prefix? + team + 9 values, flush
      const start = buf.findIndex(t => !isPrefix(t));
      if (start >= 0 && buf.length - start === 10) {
        const maybeCells = buf.slice(start + 1);
        if (maybeCells.every(isValue)) flush('complete');
      }
    }
  }
  flush('eof');
  return { meta, body };
}

const chunks = [];
let finishedNote = 'No Saturday Dec 5 or earlier blocks present on the boards.';
const finished = [];
let rows = 0;

for (const fname of BOARD_FILES) {
  const p = path.join(dir, fname);
  if (!fs.existsSync(p)) { warn('missing ' + p); continue; }
  const { meta, body } = parseBoard(fname, fs.readFileSync(p, 'utf8'));
  for (const line of body) {
    if (/DEC\s+5\b|DEC\s+4\b|FINAL/i.test(line)) finished.push(fname + ' ' + line);
  }
  rows += body.filter(l => l.includes('|')).length;
  if (!meta) continue;
  chunks.push(`## ${meta.book} | ${meta.sport} | read ${meta.read}\n` + body.join('\n'));
}

if (finished.length) finishedNote = 'Finished/early sections present: ' + finished.join('; ');

const header = [
  '# VSIN splits read from rendered page text (signed-in VSiN Pro), Sun Dec 6 2026. Times PT.',
  '# Format: TEAM | spread line | handle | bets | total line | handle | bets | ML odds | handle | bets  (away first, home second; total: top=Over, bottom=Under)',
  '# ' + finishedNote,
].join('\n');

const text = header + '\n' + chunks.join('\n') + '\n';
fs.writeFileSync(out, text);
console.log('Wrote', out, '(' + text.split('\n').length + ' lines, ' + rows + ' team rows)');
if (problems.length) {
  console.log('PROBLEMS:', problems.length);
  for (const p of problems) console.log(' -', p);
  process.exitCode = 2;
} else {
  console.log('No parse problems');
}
