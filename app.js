/* Betting Splits dashboard — static, no build step. Data: data/splits.json, data/stadiums.json */
(function () {
  'use strict';
  var TZ = 'America/Los_Angeles';
  var BOOKS = ['Circa', 'DraftKings'];
  var BOOK_SHORT = { Circa: 'Circa', DraftKings: 'DK' };
  var MARKETS = [
    { key: 'spread', label: 'Spread', sides: ['away', 'home'] },
    { key: 'moneyline', label: 'Moneyline', sides: ['away', 'home'] },
    { key: 'total', label: 'Total', sides: ['over', 'under'] }
  ];
  // Team colors per sport: [primary, secondary]. Abbreviations repeat across leagues
  // (PHI = Eagles / 76ers / Flyers, CAR = Panthers / Hurricanes, ...), so look up by sport first.
  // Very dark official colors are lightened (same hue) so the bars stay visible on the dark theme.
  var TEAM_COLORS = {
    NFL: {
      ARI: ['#c8354f', '#ffb612'], ATL: ['#d12a3f', '#a5acaf'], BAL: ['#6b4fd3', '#d4a017'], BUF: ['#2f6bd6', '#c8102e'],
      CAR: ['#0a9bdc', '#bfc0bf'], CHI: ['#e8581c', '#3d5a80'], CIN: ['#fb4f14', '#111111'], CLE: ['#ff7a1a', '#6b4a2b'],
      DAL: ['#3a7bd5', '#b0b7bc'], DEN: ['#fb7a24', '#1f3f7a'], DET: ['#2d9cdb', '#b0b7bc'], GB: ['#2e9b5b', '#ffb612'],
      HOU: ['#d6293e', '#3a6ea5'], IND: ['#2e6fd1', '#a5acaf'], JAX: ['#1b9aaa', '#d7a22a'], KC: ['#e31837', '#ffb81c'],
      LV: ['#a5acaf', '#3a3a3a'], LAC: ['#1b9ce0', '#ffc20e'], LAR: ['#3b6fd1', '#ffd100'], MIA: ['#00a5b5', '#fc4c02'],
      MIN: ['#7c4fd0', '#ffc62f'], NE: ['#2a5aa8', '#c8102e'], NO: ['#d3bc8d', '#3a3a3a'], NYG: ['#2b5cc0', '#c8102e'],
      NYJ: ['#1e8f5a', '#e8e8e8'], PHI: ['#1e9a7a', '#a5acaf'], PIT: ['#ffb612', '#3a3a3a'], SF: ['#d1243b', '#b3995d'],
      SEA: ['#4caf3a', '#2a5aa8'], TB: ['#e03a3e', '#b1babf'], TEN: ['#4b92db', '#c8102e'], WSH: ['#c23a55', '#ffb612']
    },
    NBA: {
      ATL: ['#e03a3e', '#c1d32f'], BOS: ['#007a33', '#ba9653'], BKN: ['#9a9a9a', '#e8e8e8'], CHA: ['#1d8cab', '#1d1160'],
      CHI: ['#ce1141', '#111111'], CLE: ['#860038', '#fdbb30'], DAL: ['#00538c', '#b8c4ca'], DEN: ['#fec524', '#0e2240'],
      DET: ['#c8102e', '#1d42ba'], GS: ['#1d428a', '#ffc72c'], HOU: ['#ce1141', '#c4ced4'], IND: ['#fdbb30', '#002d62'],
      LAC: ['#c8102e', '#1d428a'], LAL: ['#552583', '#fdb927'], MEM: ['#5d76a9', '#f5b112'], MIA: ['#98002e', '#f9a01b'],
      MIL: ['#00471b', '#eee1c6'], MIN: ['#236192', '#78be20'], NOP: ['#b4975a', '#0c2340'], NY: ['#f58426', '#006bb6'],
      OKC: ['#007ac1', '#ef3b24'], ORL: ['#0077c0', '#c4ced4'], PHI: ['#006bb6', '#ed174c'], PHX: ['#e56020', '#1d1160'],
      POR: ['#e03a3e', '#111111'], SAC: ['#5a2d81', '#63727a'], SA: ['#c4ced4', '#3a3a3a'], TOR: ['#ce1141', '#a1a1a4'],
      UTAH: ['#f9a01b', '#3d6b35'], WAS: ['#e31837', '#002b5c']
    },
    NHL: {
      ANA: ['#f47a38', '#b9975b'], BOS: ['#ffb81c', '#3a3a3a'], BUF: ['#003087', '#ffb81c'], CGY: ['#c8102e', '#f1be48'],
      CAR: ['#cc0000', '#a2aaad'], CHI: ['#cf0a2c', '#ff671b'], COL: ['#6f263d', '#236192'], CBJ: ['#3a6cc4', '#ce1126'],
      DAL: ['#006847', '#8f8f8c'], DET: ['#ce1126', '#e8e8e8'], EDM: ['#ff4c00', '#2b5dab'], FLA: ['#c8102e', '#b9975b'],
      LA: ['#a2aaad', '#3a3a3a'], MIN: ['#1f8a4c', '#a6192e'], MTL: ['#af1e2d', '#192168'], NSH: ['#ffb81c', '#4f758b'],
      NJ: ['#ce1126', '#3a3a3a'], NYI: ['#f47d30', '#00539b'], NYR: ['#2f6fd6', '#ce1126'], OTT: ['#c52032', '#c2912c'],
      PHI: ['#f74902', '#3a3a3a'], PIT: ['#fcb514', '#3a3a3a'], SJ: ['#006d75', '#ea7200'], SEA: ['#5fc4d6', '#9aa7b0'],
      STL: ['#2b5cb8', '#fcb514'], TB: ['#3b6fd1', '#e8e8e8'], TOR: ['#2b6fd6', '#e8e8e8'], UTAH: ['#6cace4', '#e8e8e8'],
      VAN: ['#00843d', '#2b6fd6'], VGK: ['#b4975a', '#333f48'], WPG: ['#3f6fd1', '#6fa8dc'], WSH: ['#c8102e', '#2b6fd6']
    }
  };
  var S = { splits: [], settings: { divergenceThreshold: 15, bookDisagreementThreshold: 15, moneylineLineDiff: 15 },
            sport: 'ALL', day: 'ALL', game: 'ALL', flagsOnly: false, stadiums: {}, wx: {}, all: [] };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtPT(d, opts) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: TZ }, opts)).format(d); }
  function dateTimePT(iso) { var d = new Date(iso); if (isNaN(d)) return null; return fmtPT(d, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT'; }
  function timePT(iso) { var d = new Date(iso); if (isNaN(d)) return null; return fmtPT(d, { hour: 'numeric', minute: '2-digit' }) + ' PT'; }
  function dayKeyPT(iso) { var d = new Date(iso); if (isNaN(d)) return 'unknown'; var p = fmtPT(d, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/'); return p[2] + '-' + p[0] + '-' + p[1]; }
  function dayLabel(key) { if (key === 'unknown') return 'Date unknown'; var d = new Date(key + 'T12:00:00Z'); return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(d); }
  function todayKey() { return dayKeyPT(new Date().toISOString()); }
  function isUnk(v) { return v === null || v === undefined || v === '' || v === 'unreadable' || v === '?'; }
  function num(v) {
    if (isUnk(v)) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).trim().toLowerCase();
    if (s === 'pk' || s === 'pick' || s === "pick'em") return 0;
    if (s === 'ev' || s === 'even') return 100;
    var m = s.replace(/,/g, '').match(/[-+−]?\d+(\.\d+)?/);
    return m ? parseFloat(m[0].replace('−', '-')) : null;
  }
  function badge(v) {
    if (v === 'unreadable') return '<span class="q unr" title="Value was unreadable in the screenshot">unreadable</span>';
    return '<span class="q" title="Value missing / not captured">?</span>';
  }
  function round1(n) { return Math.round(n * 10) / 10; }
  function signed(n) { return n > 0 ? '+' + n : String(n); }
  function lineTxt(v, mkey) { if (isUnk(v)) return badge(v); if (typeof v === 'number') return esc(mkey === 'total' ? v : signed(v)); return esc(v); }
  function parseTeams(rec) {
    var away = rec.away, home = rec.home;
    if ((!away || !home) && rec.game) { var m = String(rec.game).split(/\s+@\s+|\s+at\s+/i); if (m.length === 2) { away = away || m[0].trim(); home = home || m[1].trim(); } }
    return { away: away || 'Away', home: home || 'Home' };
  }
  function normGame(g) { return String(g || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function getJSON(url, opts) {
    var ctrl = new AbortController(); var t = setTimeout(function () { ctrl.abort(); }, 12000);
    return fetch(url, Object.assign({ signal: ctrl.signal }, opts || {})).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error(url.split('?')[0] + ' → HTTP ' + r.status); return r.json(); });
  }
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return 'hsl(' + h + ',45%,45%)'; }
  function teamPalette(abbr, sport) {
    var a = String(abbr || '').toUpperCase(), sp = String(sport || '').toUpperCase();
    if (TEAM_COLORS[sp] && TEAM_COLORS[sp][a]) return TEAM_COLORS[sp][a];
    var order = ['NFL', 'NBA', 'NHL'];
    for (var i = 0; i < order.length; i++) if (TEAM_COLORS[order[i]][a]) return TEAM_COLORS[order[i]][a];
    var h = hue(a); return [h, h];
  }
  function teamColor(abbr, sport) { return teamPalette(abbr, sport)[0]; }
  // CIE76 color difference between two hex colors (NaN-safe for hsl fallbacks -> treated as distinct).
  function colorDistance(c1, c2) {
    function lab(hex) {
      var m = /^#([0-9a-f]{6})$/i.exec(String(hex)); if (!m) return null;
      var v = [0, 2, 4].map(function (i) { var c = parseInt(m[1].substr(i, 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
      var X = (0.4124 * v[0] + 0.3576 * v[1] + 0.1805 * v[2]) / 0.95047, Y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], Z = (0.0193 * v[0] + 0.1192 * v[1] + 0.9505 * v[2]) / 1.08883;
      var f = function (t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116; };
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    }
    var a = lab(c1), b = lab(c2); if (!a || !b) return Infinity;
    return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2));
  }
  var SIMILAR_COLOR_DE = 25;
  // Spread / puck line / moneyline bars: each side uses its own team's color. If the two primaries
  // are too similar, swap one side to that team's secondary (never a generic color).
  function teamPairColors(g) {
    var pa = teamPalette(g.teams.away, g.sport), ph = teamPalette(g.teams.home, g.sport);
    var opts = [[pa[0], ph[0]], [pa[0], ph[1]], [pa[1], ph[0]], [pa[1], ph[1]]];
    for (var i = 0; i < opts.length; i++) if (colorDistance(opts[i][0], opts[i][1]) >= SIMILAR_COLOR_DE) return { away: opts[i][0], home: opts[i][1] };
    var best = opts[0];
    opts.forEach(function (o) { if (colorDistance(o[0], o[1]) > colorDistance(best[0], best[1])) best = o; });
    return { away: best[0], home: best[1] };
  }
  function logo(abbr, sport, cls) {
    cls = cls || '';
    var sp = String(sport || 'NFL').toLowerCase();
    var fb = '<span class="ab ' + cls + '" style="background:' + teamColor(abbr, sport) + '">' + esc(abbr) + '</span>';
    if (['nfl', 'nba', 'nhl'].indexOf(sp) < 0) return fb;
    return '<img class="lg ' + cls + '" src="https://a.espncdn.com/i/teamlogos/' + sp + '/500/' + esc(String(abbr).toLowerCase()) + '.png" alt="' + esc(abbr) + '" loading="lazy" referrerpolicy="no-referrer" data-fb="' + esc(abbr) + '" data-cls="' + cls + '" data-col="' + esc(teamColor(abbr, sport)) + '">';
  }
  document.addEventListener('error', function (e) {
    var t = e.target; if (!t || t.tagName !== 'IMG' || !t.dataset.fb) return;
    var s = document.createElement('span'); s.className = 'ab ' + (t.dataset.cls || ''); s.style.background = t.dataset.col; s.textContent = t.dataset.fb; t.replaceWith(s);
  }, true);
  function capLabel(rec) {
    if (!rec.capturedAt) return 'time ' + badge(null);
    var same = dayKeyPT(rec.capturedAt) === todayKey();
    var when = same ? timePT(rec.capturedAt) : dateTimePT(rec.capturedAt);
    var src = (rec.source === 'VSIN' || rec.timeSource === 'vsin') ? 'VSIN · ' : '';
    if (rec.timeSource === 'upload') return src + 'uploaded ' + esc(when);
    return src + 'captured ' + esc(when);
  }
  function marketLabel(sport, m) {
    if (m.key === 'spread' && sport === 'NHL') return 'Puck line';
    return m.label;
  }
  function extremePair(a, b) {
    return (a === 0 && b === 100) || (a === 100 && b === 0) || (a === 50 && b === 50);
  }
  function isLowVolumeMarket(rec, mkey) {
    if (!rec) return false;
    var sides = mkey === 'total' ? ['over', 'under'] : ['away', 'home'];
    var m = rec.markets && rec.markets[mkey]; if (!m) return false;
    var b0 = num(m[sides[0]] && m[sides[0]].bets), b1 = num(m[sides[1]] && m[sides[1]].bets);
    var h0 = num(m[sides[0]] && m[sides[0]].handle), h1 = num(m[sides[1]] && m[sides[1]].handle);
    if (b0 === null || b1 === null || h0 === null || h1 === null) return false;
    return extremePair(b0, b1) && extremePair(h0, h1);
  }

  /* ---------- data model: group records into games ---------- */
  function buildGames() {
    var map = {};
    S.splits.forEach(function (r) {
      var dk = r.gameTime ? dayKeyPT(r.gameTime) : 'unknown';
      var key = [r.sport, dk, normGame(r.game)].join('|');
      var g = map[key] || (map[key] = { key: key, sport: r.sport, day: dk, game: r.game, gameTime: r.gameTime, teams: parseTeams(r), recs: { Circa: [], DraftKings: [] } });
      if (r.gameTime && !g.gameTime) g.gameTime = r.gameTime;
      if (BOOKS.indexOf(r.book) >= 0) g.recs[r.book].push(r);
    });
    var games = Object.keys(map).map(function (k) {
      var g = map[k]; g.latest = {}; g.earlier = {};
      BOOKS.forEach(function (b) {
        var arr = g.recs[b].slice().sort(function (a, c) { return (new Date(c.capturedAt) || 0) - (new Date(a.capturedAt) || 0); });
        g.latest[b] = arr[0] || null; g.earlier[b] = Math.max(0, arr.length - 1);
      });
      g.flags = computeFlags(g);
      return g;
    });
    games.sort(function (a, b) { return (new Date(a.gameTime) || 8.64e15) - (new Date(b.gameTime) || 8.64e15) || String(a.game).localeCompare(String(b.game)); });
    games.forEach(function (g, i) { g.id = 'game-' + i; });
    return games;
  }
  function sideName(g, side) { return side === 'over' ? 'Over' : side === 'under' ? 'Under' : (side === 'away' ? g.teams.away : g.teams.home); }
  function mk(rec, m, side) { var x = rec && rec.markets && rec.markets[m] && rec.markets[m][side]; return x || {}; }
  function mlDiff(a, b) { return (a >= 0) === (b >= 0) ? Math.abs(a - b) : Math.abs(a) + Math.abs(b) - 200; }
  function computeFlags(g) {
    var out = [], T = S.settings.divergenceThreshold, D = S.settings.bookDisagreementThreshold, ML = S.settings.moneylineLineDiff;
    MARKETS.forEach(function (m) {
      BOOKS.forEach(function (b) {
        var rec = g.latest[b]; if (!rec) return;
        m.sides.forEach(function (s, i) {
          var x = mk(rec, m.key, s), bets = num(x.bets), hand = num(x.handle);
          if (bets === null || hand === null) return;
          var gap = hand - bets, other = mk(rec, m.key, m.sides[1 - i]);
          var otherKnown = num(other.bets) !== null && num(other.handle) !== null, nm = sideName(g, s), lab = marketLabel(g.sport, m), lv = isLowVolumeMarket(rec, m.key);
          if (gap >= T) out.push({ type: 'sharp', lowVolume: lv, gameKey: g.key, book: b, mkt: lab, side: s, sideName: nm, gap: gap, handle: hand, bets: bets, text: b + ' · ' + lab + ' · ' + nm + ': handle ' + hand + '% vs bets ' + bets + '% (gap +' + round1(gap) + ' pts — money > tickets)' });
          else if (-gap >= T && !otherKnown) out.push({ type: 'pub', lowVolume: lv, gameKey: g.key, book: b, mkt: lab, side: s, sideName: nm, gap: -gap, handle: hand, bets: bets, text: b + ' · ' + lab + ' · ' + nm + ': bets ' + bets + '% vs handle ' + hand + '% (gap ' + round1(gap) + ' pts — tickets > money)' });
        });
      });
      var c = g.latest.Circa, d = g.latest.DraftKings; if (!c || !d) return;
      var lineDone = false, pctDone = {};
      m.sides.forEach(function (s) {
        var cx = mk(c, m.key, s), dx = mk(d, m.key, s), lab = marketLabel(g.sport, m), nm = lab + ' · ' + sideName(g, s), lv = isLowVolumeMarket(c, m.key) || isLowVolumeMarket(d, m.key);
        var cl = num(cx.line), dl = num(dx.line);
        if (!lineDone && cl !== null && dl !== null) {
          var diff = m.key === 'moneyline' ? mlDiff(cl, dl) : Math.abs(cl - dl), thr = m.key === 'moneyline' ? ML : 0.001;
          if (diff >= thr) { lineDone = true; out.push({ type: 'dis', kind: 'line', lowVolume: lv, gameKey: g.key, mkt: lab, gap: diff, text: nm + ' line: Circa ' + signed(cl) + ' vs DK ' + signed(dl) + ' (differs by ' + round1(diff) + ')' }); }
        }
        ['bets', 'handle'].forEach(function (k) {
          if (pctDone[k]) return;
          var a = num(cx[k]), bb = num(dx[k]);
          if (a !== null && bb !== null && Math.abs(a - bb) >= D) { pctDone[k] = true; out.push({ type: 'dis', kind: 'pct', lowVolume: lv, metric: k, gameKey: g.key, mkt: lab, side: s, sideName: sideName(g, s), gap: Math.abs(a - bb), a: a, b: bb, text: nm + ' ' + k + ' %: Circa ' + a + '% vs DK ' + bb + '% (gap ' + round1(Math.abs(a - bb)) + ' pts' + (m.sides.length === 2 ? '; other side mirrors' : '') + ')' }); }
        });
      });
    });
    return out;
  }

  /* ---------- UI: filters ---------- */
  function filtered(all, ignoreGame) {
    return all.filter(function (g) {
      return (S.sport === 'ALL' || g.sport === S.sport) && (S.day === 'ALL' || g.day === S.day) && (ignoreGame || S.game === 'ALL' || g.key === S.game) && (ignoreGame || !S.flagsOnly || g.flags.length);
    });
  }
  function renderFilters(all) {
    var counts = { ALL: all.length, NFL: 0, NBA: 0, NHL: 0 }; all.forEach(function (g) { if (counts[g.sport] !== undefined) counts[g.sport]++; });
    $('sportChips').innerHTML = ['ALL', 'NFL', 'NBA', 'NHL'].map(function (s) { return '<button type="button" class="' + (S.sport === s ? 'on' : '') + '" data-sport="' + s + '">' + (s === 'ALL' ? 'All' : s) + (counts[s] ? '<span class="n">' + counts[s] + '</span>' : '') + '</button>'; }).join('');
    var bySport = all.filter(function (g) { return S.sport === 'ALL' || g.sport === S.sport; });
    var days = []; bySport.forEach(function (g) { if (days.indexOf(g.day) < 0) days.push(g.day); }); days.sort();
    if (S.day !== 'ALL' && days.indexOf(S.day) < 0) S.day = 'ALL';
    var t = todayKey();
    $('daySel').innerHTML = '<option value="ALL">All days</option>' + days.map(function (d) { var n = bySport.filter(function (g) { return g.day === d; }).length; return '<option value="' + d + '"' + (S.day === d ? ' selected' : '') + '>' + esc(dayLabel(d)) + (d === t ? ' (today)' : '') + ' · ' + n + '</option>'; }).join('');
    var byDay = bySport.filter(function (g) { return S.day === 'ALL' || g.day === S.day; });
    if (S.game !== 'ALL' && !byDay.some(function (g) { return g.key === S.game; })) S.game = 'ALL';
    $('gameSel').innerHTML = '<option value="ALL">All games</option>' + byDay.map(function (g) { return '<option value="' + esc(g.key) + '"' + (S.game === g.key ? ' selected' : '') + '>' + esc((S.sport === 'ALL' ? g.sport + ' · ' : '') + g.game + (g.gameTime ? ' · ' + timePT(g.gameTime).replace(' PT', '') : '')) + '</option>'; }).join('');
    $('flagsOnly').setAttribute('aria-pressed', S.flagsOnly ? 'true' : 'false');
  }

  /* ---------- UI: strip (biggest divergences) ---------- */
  function renderStrip(list) {
    var sharp = [], dis = [];
    list.forEach(function (g) { g.flags.forEach(function (f) { f._g = g; if (f.type === 'sharp') sharp.push(f); else if (f.type === 'dis' && f.kind === 'pct') dis.push(f); }); });
    sharp = sharp.filter(function (f) { return !f.lowVolume; });
    dis = dis.filter(function (f) { return !f.lowVolume; });
    sharp.sort(function (a, b) { return b.gap - a.gap; }); dis.sort(function (a, b) { return b.gap - a.gap; });
    sharp = sharp.slice(0, 8); dis = dis.slice(0, 8);
    if (!sharp.length && !dis.length) { $('strip').innerHTML = ''; return; }
    function row(title, sub, items, cls, build) {
      if (!items.length) return '';
      return '<div class="strip-h"><b>' + title + '</b><span>' + sub + '</span></div><div class="strip-row">' + items.map(build).join('') + '</div>';
    }
    var h = '<div class="strip">';
    h += row('Sharp vs public', 'biggest handle − bets gaps', sharp, 'sharp', function (f) {
      var g = f._g, ab = f.side === 'over' || f.side === 'under' ? null : g.teams[f.side];
      return '<button type="button" class="sc sharp" data-go="' + esc(g.id) + '"><div class="t">' + (ab ? logo(ab, g.sport, 'sm') : '') + esc(f.sideName) + ' <span class="muted" style="font-weight:600">' + esc(f.mkt) + '</span></div><div class="sub">' + esc(g.game) + '<br>' + esc(f.book) + ' · handle ' + f.handle + '% vs bets ' + f.bets + '%</div><div class="big"><strong>+' + round1(f.gap) + '</strong><span>pts</span></div></button>';
    });
    h += row('Circa vs DraftKings', 'biggest book gaps', dis, 'dis', function (f) {
      var g = f._g;
      return '<button type="button" class="sc dis" data-go="' + esc(g.id) + '"><div class="t">' + logo(g.teams.away, g.sport, 'sm') + logo(g.teams.home, g.sport, 'sm') + esc(g.game) + '</div><div class="sub">' + esc(f.mkt) + ' · ' + esc(f.sideName) + ' ' + f.metric + '<br>Circa ' + f.a + '% · DK ' + f.b + '%</div><div class="big"><strong>' + round1(f.gap) + '</strong><span>pt gap</span></div></button>';
    });
    $('strip').innerHTML = h + '</div>';
  }

  /* ---------- UI: game cards ---------- */
  function sideView(g, m, side) {
    if (side === 'over') return { abbr: 'O', label: 'Over', color: 'var(--over)', ou: 'o' };
    if (side === 'under') return { abbr: 'U', label: 'Under', color: 'var(--under)', ou: 'u' };
    var ab = g.teams[side], pair = teamPairColors(g);
    return { abbr: ab, label: ab, color: pair[side], team: true };
  }
  function lineChip(g, m, side, x, ox) {
    var v = sideView(g, m, side), diff = false;
    var a = num(x.line), b = ox ? num(ox.line) : null;
    if (a !== null && b !== null) diff = m.key === 'moneyline' ? mlDiff(a, b) >= S.settings.moneylineLineDiff : Math.abs(a - b) > 0.001;
    var lead = v.team ? logo(v.abbr, g.sport, 'sm') : '<em>' + v.abbr + '</em>';
    return '<span class="lc ' + (v.ou || '') + (diff ? ' diff' : '') + '"' + (diff ? ' title="Line differs between Circa and DraftKings"' : '') + '>' + lead + lineTxt(x.line, m.key) + '</span>';
  }
  function pctHTML(v, moved) {
    var n = num(v);
    var mv = moved === 'up' ? '<i class="mvd up" title="Moved up">▲</i>' : moved === 'down' ? '<i class="mvd down" title="Moved down">▼</i>' : '';
    return n === null ? badge(isUnk(v) ? v : 'unreadable') : '<span>' + esc(n) + '%</span>' + mv;
  }
  function gapPill(x, T) {
    var b = num(x.bets), h = num(x.handle); if (b === null || h === null) return '';
    var gap = h - b;
    if (gap >= T) return '<span class="gp sharp" title="Handle exceeds bets by ' + round1(gap) + ' pts">+' + round1(gap) + '</span>';
    if (gap <= -T) return '<span class="gp pub" title="Bets exceed handle by ' + round1(-gap) + ' pts">' + round1(gap) + '</span>';
    return '';
  }
  function barRow(label, field, xa, xb, ca, cb, pills) {
    var a = num(xa[field]), b = num(xb[field]), T = S.settings.divergenceThreshold;
    var left = '<span class="v a">' + pctHTML(xa[field], xa.moved && xa.moved[field]) + '</span>';
    var right = '<span class="v b">' + pctHTML(xb[field], xb.moved && xb.moved[field]) + '</span>';
    var bar = (a === null && b === null) ? '<div class="bar none"></div>' :
      '<div class="bar">' + (a !== null ? '<span class="seg" style="flex:0 1 ' + a + '%;background:' + ca + '"></span>' : '') + (b !== null ? '<span class="seg" style="flex:0 1 ' + b + '%;background:' + cb + '"></span>' : '') + '</div>';
    var pa = pills ? gapPill(xa, T) : '', pb = pills ? gapPill(xb, T) : '';
    var prow = (pa || pb) ? '<div class="gps"><span>' + pa + '</span><span>' + pb + '</span></div>' : '';
    return '<div class="br"><div class="br-n">' + left + '<span class="br-l">' + label + '</span>' + right + '</div>' + bar + prow + '</div>';
  }
  // Both books use the same bar colors: each team's own color for spread/puck line/moneyline, Over/Under colors for totals.
  function barColors(book, v0, v1) {
    return { a: v0.color, b: v1.color };
  }
  function colHTML(g, m, b) {
    var rec = g.latest[b]; if (!rec) return '<div class="col none">no ' + BOOK_SHORT[b] + ' screenshot</div>';
    var other = g.latest[b === 'Circa' ? 'DraftKings' : 'Circa'];
    var s0 = m.sides[0], s1 = m.sides[1], x0 = mk(rec, m.key, s0), x1 = mk(rec, m.key, s1);
    var v0 = sideView(g, m, s0), v1 = sideView(g, m, s1);
    var lv = isLowVolumeMarket(rec, m.key) ? '<div class="lowvol" title="Both bets and handle on this market are exactly 0/100 or 50/50 — often a tiny Circa sample early in the day. Values are shown as read; they are left out of Biggest divergences.">low-volume?</div>' : '';
    var bc = barColors(b, v0, v1);
    return '<div class="col"><div class="bt">' + BOOK_SHORT[b].toUpperCase() + '</div>' + lv + '<div class="lines">' + lineChip(g, m, s0, x0, other && mk(other, m.key, s0)) + lineChip(g, m, s1, x1, other && mk(other, m.key, s1)) + '</div>' +
      barRow('Bets', 'bets', x0, x1, bc.a, bc.b, false) + barRow('$ Handle', 'handle', x0, x1, bc.a, bc.b, true) + '</div>';
  }
  function bookHead(g, b) {
    var r = g.latest[b], cls = b === 'Circa' ? 'circa' : 'dk';
    if (!r) return '<div class="bookh ' + cls + ' missing"><b>' + b + '</b><small>no screenshot uploaded</small></div>';
    return '<div class="bookh ' + cls + '"><b>' + b + '</b><small>' + capLabel(r) + (g.earlier[b] ? ' · +' + g.earlier[b] + ' earlier' : '') + '</small></div>';
  }
  function vBarCol(x, kind, color) {
    var n = num(x[kind]);
    var label = kind === 'bets' ? 'Bets' : '$';
    var mv = x.moved && x.moved[kind];
    var arrow = mv === 'up' ? '<i class="mvd up" title="Moved up">▲</i>' : mv === 'down' ? '<i class="mvd down" title="Moved down">▼</i>' : '';
    if (n === null) {
      return '<div class="vcol"><span class="vpct">' + badge(isUnk(x[kind]) ? x[kind] : 'unreadable') + '</span><div class="vtrack none"></div><span class="vkind">' + label + '</span></div>';
    }
    return '<div class="vcol"><span class="vpct"><span>' + esc(n) + '%</span>' + arrow + '</span><div class="vtrack"><i class="vfill ' + kind + '" style="height:' + n + '%;--c:' + color + '"></i></div><span class="vkind">' + label + '</span></div>';
  }
  function vSideLabel(g, m, side, x) {
    var v = sideView(g, m, side);
    var line = lineTxt(x.line, m.key);
    if (v.ou) return '<div class="vlab"><span class="vteam">' + esc(v.label) + '</span><span class="vline">' + line + '</span></div>';
    return '<div class="vlab"><span class="vteam">' + logo(v.abbr, g.sport, 'sm') + esc(v.abbr) + '</span><span class="vline">' + line + '</span></div>';
  }
  function vSide(g, m, rec, side, color) {
    var x = mk(rec, m.key, side);
    return '<div class="vside"><div class="vcols">' + vBarCol(x, 'bets', color) + vBarCol(x, 'handle', color) + '</div>' + vSideLabel(g, m, side, x) + '</div>';
  }
  function vChart(g, m, rec, book) {
    var title = marketLabel(g.sport, m);
    if (!rec) return '<div class="vchart"><div class="vchart-h">' + title + '</div><div class="vempty">—</div></div>';
    var v0 = sideView(g, m, m.sides[0]), v1 = sideView(g, m, m.sides[1]);
    var bc = barColors(book, v0, v1);
    var lv = isLowVolumeMarket(rec, m.key) ? '<span class="lowvol">low-volume?</span>' : '';
    return '<div class="vchart"><div class="vchart-h">' + title + lv + '</div><div class="vpair">' + vSide(g, m, rec, m.sides[0], bc.a) + vSide(g, m, rec, m.sides[1], bc.b) + '</div></div>';
  }
  function vBookRow(g, b) {
    var rec = g.latest[b], cls = b === 'Circa' ? 'circa' : 'dk';
    if (!rec) return '<div class="vbook ' + cls + ' missing"><div class="vbook-h"><b>' + b + '</b><small>no screenshot uploaded</small></div><div class="vempty">No ' + BOOK_SHORT[b] + ' splits for this game</div></div>';
    var earlier = g.earlier[b] ? ' · +' + g.earlier[b] + ' earlier' : '';
    return '<div class="vbook ' + cls + '"><div class="vbook-h"><b>' + b + '</b><small>' + capLabel(rec) + earlier + '</small></div><div class="vcharts">' + MARKETS.map(function (m) { return vChart(g, m, rec, b); }).join('') + '</div></div>';
  }
  function cardHTML(g, i) {

    var T = S.settings.divergenceThreshold;
    var nS = g.flags.filter(function (f) { return f.type === 'sharp'; }).length, nD = g.flags.filter(function (f) { return f.type === 'dis'; }).length, nP = g.flags.filter(function (f) { return f.type === 'pub'; }).length;
    var nL = 0; BOOKS.forEach(function (b) { if (!g.latest[b]) return; MARKETS.forEach(function (m) { if (isLowVolumeMarket(g.latest[b], m.key)) nL++; }); });
    var chips = '<div class="chips">' + (nS ? '<span class="chip sharp">⚡ Sharp money · ' + nS + '</span>' : '') + (nP ? '<span class="chip pub">Public-heavy · ' + nP + '</span>' : '') + (nD ? '<span class="chip dis">⇄ Books disagree · ' + nD + '</span>' : '') + (nL ? '<span class="chip lowvol" title="One or more markets are exactly 0/100 or 50/50 on bets and handle. Often a tiny sample; values are shown as read.">low-volume?</span>' : '') + (!g.flags.length && !nL ? '<span class="chip none">No flags</span>' : '') + '</div>';
    var wx = g.sport === 'NFL' && S.wx[(g.teams.away + '@' + g.teams.home).toUpperCase()];
    var st = g.sport === 'NFL' && S.stadiums[g.teams.home];
    var meta = '<div class="meta"><span>' + (g.gameTime ? esc(dayLabel(g.day) + ' · ' + timePT(g.gameTime)) : 'game time ' + badge(null)) + '</span>' + (st ? '<span class="dot"></span><span>' + esc(st.stadium.replace(' (new, opened 2026)', '')) + '</span>' : '') + (wx ? '<span class="wxc ' + (wx.roof || '') + '">' + esc(wx.chip) + '</span>' : '') + '</div>';
    var details = g.flags.length ? '<details class="fd"><summary>Flag details · ' + g.flags.length + '</summary><div class="fl">' + g.flags.map(function (f) { return '<div class="flag ' + f.type + '"><i>' + (f.type === 'sharp' ? 'SHARP vs PUBLIC' : f.type === 'pub' ? 'PUBLIC-HEAVY' : 'BOOKS DISAGREE') + '</i><span>' + esc(f.text) + '</span></div>'; }).join('') + '</div></details>' : '<div class="fd"><summary style="cursor:default">No flags (thresholds: ' + T + ' pts divergence, ' + S.settings.bookDisagreementThreshold + ' pts book gap)</summary></div>';
    return '<article class="game" id="' + g.id + '" style="--i:' + i + '"><div class="gh"><div class="matchup"><div class="mu-teams"><span class="tm">' + logo(g.teams.away, g.sport, 'lgx') + esc(g.teams.away) + '</span><span class="at">@</span><span class="tm">' + logo(g.teams.home, g.sport, 'lgx') + esc(g.teams.home) + '</span></div><span class="sport">' + esc(g.sport) + '</span></div>' + meta + chips + '</div>' +
      '<div class="view-h"><div class="htable"><div class="books">' + bookHead(g, 'Circa') + bookHead(g, 'DraftKings') + '</div>' +
      MARKETS.map(function (m) { return '<div class="mkt"><div class="mkt-h">' + marketLabel(g.sport, m) + '</div><div class="cols">' + colHTML(g, m, 'Circa') + colHTML(g, m, 'DraftKings') + '</div></div>'; }).join('') + '</div></div>' +
      '<div class="view-v"><div class="vlegend"><span><i class="sw-bets"></i>Bets %</span><span><i class="sw-handle"></i>Handle %</span></div>' +
      vBookRow(g, 'Circa') + vBookRow(g, 'DraftKings') + '</div>' + details + '</article>';
  }
  function renderCards() {
    var all = buildGames(); S.all = all;
    renderFilters(all);
    var box = $('cards');
    if (!S.splits.length) {
      $('strip').innerHTML = '';
      box.innerHTML = '<div class="empty"><b>Upload Circa/DraftKings screenshots to populate</b><span class="muted">No betting splits have been loaded yet. Nothing is estimated or filled in.</span></div>';
      return;
    }
    renderStrip(filtered(all, true));
    var list = filtered(all);
    if (!list.length) { box.innerHTML = '<div class="empty"><b>No games match these filters</b></div>'; return; }
    var html = '', lastDay = null, multi = S.day === 'ALL';
    list.forEach(function (g, i) {
      if (multi && g.day !== lastDay) { lastDay = g.day; html += '<div class="dayh">' + esc(dayLabel(g.day)) + (g.day === todayKey() ? ' · today' : '') + ' · ' + list.filter(function (x) { return x.day === g.day; }).length + ' games</div>'; }
      html += cardHTML(g, i);
    });
    box.innerHTML = html;
  }

  /* ---------- weather ---------- */
  var ROOF = { open: ['Open-air', 'open'], dome: ['Dome · indoor', 'indoor'], retractable: ['Retractable roof', 'retract'], canopy: ['Covered canopy', 'canopy'] };
  var COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compass(deg) { return COMPASS[Math.round(deg / 22.5) % 16]; }
  var ROOF_CHIP = { open: 'Open-air', dome: 'Indoor (dome)', retractable: 'Retractable roof', canopy: 'Covered canopy' };
  function wxChip(w, roof) {
    var label = ROOF_CHIP[roof] || '';
    if (!w) return label;
    var wx = Math.round(w.t) + '°F · wind ' + Math.round(w.ws) + ' mph ' + compass(w.wd) + ' · ' + Math.round(w.pp) + '% precip';
    return label ? wx + ' · ' + label : wx;
  }
  function fetchSchedule() {
    return getJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard').then(function (d) { d.__via = 'ESPN direct'; return d; })
      .catch(function () { return getJSON('api/schedule').then(function (d) { d.__via = 'ESPN via /api/schedule serverless proxy'; return d; }); });
  }
  function loadWeather() {
    $('wxMeta').textContent = 'Loading this week’s NFL schedule from ESPN…';
    $('wxList').innerHTML = '';
    var wxState = { fetchedAt: new Date(), errors: 0 };
    return fetchSchedule().then(function (sb) {
      wxState.via = sb.__via;
      var wk = sb.week && sb.week.number, yr = sb.season && sb.season.year;
      var games = (sb.events || []).map(function (e) {
        var c = e.competitions[0], home = c.competitors.filter(function (x) { return x.homeAway === 'home'; })[0], away = c.competitors.filter(function (x) { return x.homeAway === 'away'; })[0];
        return { id: e.id, date: e.date, home: home.team.abbreviation, away: away.team.abbreviation, venue: c.venue && c.venue.fullName, neutral: !!c.neutralSite, state: e.status.type.state };
      }).sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
      if (!games.length) { $('wxMeta').textContent = 'ESPN returned no games for the current week.'; return; }
      var jobs = {};
      games.forEach(function (g) {
        var st = S.stadiums[g.home]; g.st = g.neutral ? null : st;
        if (g.st && g.st.roof !== 'dome' && g.state !== 'post') { var k = g.st.lat + ',' + g.st.lon; if (!jobs[k]) jobs[k] = { lat: g.st.lat, lon: g.st.lon, p: null }; }
      });
      Object.keys(jobs).forEach(function (k) {
        var j = jobs[k];
        j.p = getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + j.lat + '&longitude=' + j.lon + '&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC&forecast_days=8').catch(function (e) { wxState.errors++; return { error: e.message }; });
      });
      return Promise.all(Object.keys(jobs).map(function (k) { return jobs[k].p.then(function (r) { jobs[k].res = r; }); })).then(function () {
        S.wx = {};
        games.forEach(function (g) {
          g.w = null; g.err = null;
          if (!g.st || g.st.roof === 'dome' || g.state === 'post') return;
          var r = jobs[g.st.lat + ',' + g.st.lon].res;
          if (!r || r.error || !r.hourly) { g.err = (r && r.error) || 'no data'; return; }
          var kt = new Date(g.date).getTime(), best = -1, bd = 1e12;
          r.hourly.time.forEach(function (t, i) { var d = Math.abs(Date.parse(t + 'Z') - kt); if (d < bd) { bd = d; best = i; } });
          if (best < 0 || bd > 90 * 60 * 1000) { g.err = 'Kickoff is outside the forecast window'; return; }
          var h = r.hourly;
          g.w = { t: h.temperature_2m[best], pp: h.precipitation_probability[best], ws: h.wind_speed_10m[best], wd: h.wind_direction_10m[best], wg: h.wind_gusts_10m[best], hour: h.time[best] };
        });
        games.forEach(function (g) {
          if (!g.st) return;
          var chip = g.w ? wxChip(g.w, g.st.roof) : (g.st.roof === 'dome' ? ROOF_CHIP.dome : '');
          if (chip) S.wx[(g.away + '@' + g.home).toUpperCase()] = { chip: chip, roof: g.st.roof };
        });
        renderCards();
        var n = Object.keys(jobs).length;
        $('wxMeta').innerHTML = (yr ? yr + ' · ' : '') + (wk ? 'Week ' + wk + ' · ' : '') + games.length + ' games · <b>ESPN</b> schedule (' + esc(wxState.via) + ') · <b>Open-Meteo</b> forecast · updated <b>' + esc(fmtPT(wxState.fetchedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })) + ' PT</b> (live)' + (wxState.errors ? ' · <span class="err">' + wxState.errors + ' of ' + n + ' forecast requests failed</span>' : '');
        renderWx(games);
      });
    }).catch(function (e) {
      $('wxMeta').innerHTML = '<span class="err">Could not load live schedule/weather: ' + esc(e.message) + '. Nothing is estimated — try Refresh.</span>';
    });
  }
  function renderWx(games) {
    var html = '', lastDay = null, open = false;
    games.forEach(function (g, gi) {
      var dk = dayKeyPT(g.date);
      if (dk !== lastDay) { if (open) html += '</div>'; html += '<div class="dayh">' + esc(dayLabel(dk)) + (dk === todayKey() ? ' · today' : '') + '</div><div class="wx-list-grid">'; open = true; lastDay = dk; }
      var ko = timePT(g.date), st = g.st, roof = st ? ROOF[st.roof] : null;
      var top = '<div class="wx-top"><div><div class="mu-teams"><span class="tm">' + logo(g.away, 'NFL', '') + esc(g.away) + '</span><span class="at">@</span><span class="tm">' + logo(g.home, 'NFL', '') + esc(g.home) + '</span></div><div class="muted small" style="margin-top:5px">' + esc(ko) + ' · ' + esc(g.venue || (st && st.stadium) || 'venue unknown') + '</div></div><div style="text-align:right;display:flex;flex-direction:column;gap:5px;align-items:flex-end">';
      top += g.state === 'post' ? '<span class="badge final">Final</span>' : g.state === 'in' ? '<span class="badge open">Live</span>' : '';
      top += roof ? '<span class="badge ' + roof[1] + '">' + roof[0] + '</span>' : (g.neutral ? '<span class="badge">Neutral site</span>' : '');
      top += '</div></div>';
      var body = '';
      if (g.neutral || !st) body = '<div class="wx-note">Neutral-site / unlisted venue (' + esc(g.venue || '?') + ') — no stadium coordinates on file, so no forecast is shown.</div>';
      else if (st.roof === 'dome') body = '<div class="wx-note">Indoor — fixed-roof dome, weather not a factor.</div>';
      else if (g.state === 'post') body = '<div class="wx-note">Game is final — forecast not shown.</div>';
      else if (g.err) body = '<div class="wx-note err">Forecast unavailable: ' + esc(g.err) + '</div>';
      else if (g.w) {
        var w = g.w, windAl = w.ws >= 15 || w.wg >= 25, pAl = w.pp >= 40, tAl = w.t <= 32;
        body = '<div class="wx-grid"><div' + (tAl ? ' class="alert"' : '') + '><span>Temp</span><strong>' + Math.round(w.t) + '°F</strong></div><div' + (windAl ? ' class="alert"' : '') + '><span>Wind mph · from</span><strong>' + Math.round(w.ws) + ' ' + compass(w.wd) + '</strong></div><div' + (w.wg >= 25 ? ' class="alert"' : '') + '><span>Gusts</span><strong>' + Math.round(w.wg) + ' mph</strong></div><div' + (pAl ? ' class="alert"' : '') + '><span>Precip</span><strong>' + Math.round(w.pp) + '%</strong></div></div>';
        var notes = [];
        if (st.roof === 'retractable') notes.push('Retractable roof — if closed, this outdoor forecast does not apply (roof call is made on game day).');
        if (st.roof === 'canopy') notes.push((st.note || 'Roof covers seats') + ' — wind/rain can still affect the field.');
        if (st.note && st.roof === 'open') notes.push(st.note + '.');
        if (windAl || pAl || tAl) notes.push('Highlighted: wind ≥15 mph (or gusts ≥25), precip ≥40%, or temp ≤32°F.');
        notes.push('Forecast hour ' + esc(timePT(new Date(Date.parse(w.hour + 'Z')).toISOString())) + ' (nearest to kickoff).');
        body += '<div class="wx-note">' + notes.join(' ') + '</div>';
      }
      html += '<div class="wx" style="animation-delay:' + Math.min(gi, 8) * 40 + 'ms">' + top + body + '</div>';
    });
    if (open) html += '</div>';
    $('wxList').innerHTML = html;
  }

  /* ---------- stadiums + about ---------- */
  function renderStadiums() {
    var keys = Object.keys(S.stadiums).sort(function (a, b) { return S.stadiums[a].team.localeCompare(S.stadiums[b].team); });
    $('stadiumList').innerHTML = keys.map(function (k) {
      var s = S.stadiums[k], r = ROOF[s.roof];
      return '<div class="stad"><div class="l">' + logo(k, 'NFL', 'lgx') + '<div><b>' + esc(s.team) + '</b><small>' + esc(s.stadium) + ' · ' + esc(s.city) + ' · ' + s.lat.toFixed(4) + ', ' + s.lon.toFixed(4) + (s.note ? ' · ' + esc(s.note) : '') + '</small></div></div><span class="badge ' + r[1] + '">' + r[0] + '</span></div>';
    }).join('');
  }
  function renderAbout() {
    $('aboutBody').innerHTML = '<ul>' +
      '<li><b>Bars:</b> each market shows two bars per book — <b>Bets</b> (ticket count %) and <b>$ Handle</b> (money %). A big difference between the two bars means money and tickets disagree.</li>' +
      '<li><b>Sharp vs public:</b> handle % − bets % for a side ≥ <code>' + S.settings.divergenceThreshold + '</code> pts. The gap is shown as a green pill next to the handle number (purple = bets heavier than money).</li>' +
      '<li><b>Books disagree:</b> Circa vs DraftKings differ by ≥ <code>' + S.settings.bookDisagreementThreshold + '</code> pts in bets % or handle % on a side, or the line differs (highlighted amber; moneyline ≥ <code>' + S.settings.moneylineLineDiff + '</code> cents). Thresholds live in <code>data/splits.json → settings</code>.</li>' +
      '<li><b>?</b> / <b>unreadable</b> badges mean a value was missing or unreadable in the screenshot. Nothing is guessed or filled in; flags use real numbers only.</li>' +
      '<li><b>▲ / ▼</b> next to a number = that value was marked as moved in the screenshot.</li>' +
      '<li><b>Total</b> rows: the top (away) row of the screenshot is the Over and the bottom (home) row is the Under.</li>' +
      '<li><b>uploaded</b> vs <b>captured</b>: the screenshots carry no capture time, so the time shown is when they were uploaded (PT).</li>' +
      '<li>If a book has several uploads for one game, the latest is shown. All times are Pacific (PT).</li>' +
      '<li><b>VSIN</b> boards show as “VSIN · captured [time PT]” — the time the board was read, not a screenshot upload.</li>' +
      '<li><b>low-volume?</b> appears when a market’s bets and handle are both exactly 0/100 or 50/50 (common on early Circa NBA/NHL boards). Values are never changed; those markets are left out of the Biggest divergences strip.</li>' +
      '<li>NHL spread is labeled <b>Puck line</b>. Weather is NFL-only.</li>' +
      '<li>Weather &amp; schedule are fetched live in your browser (ESPN + Open-Meteo). Team logos load from ESPN’s CDN, falling back to a colored abbreviation. This page is private/noindex.</li></ul>';
  }

  /* ---------- tabs / events ---------- */
  function showTab(name) {
    ['splits', 'weather', 'stadiums', 'about'].forEach(function (t) { $(t).hidden = t !== name; });
    document.querySelectorAll('.tab').forEach(function (a) { a.classList.toggle('active', a.dataset.tab === name); });
    if (name === 'weather' && !S.wxStarted) { S.wxStarted = true; loadWeather(); }
    window.scrollTo(0, 0);
  }
  function route() { var h = (location.hash || '#splits').slice(1); if (['splits', 'weather', 'stadiums', 'about'].indexOf(h) < 0) h = 'splits'; showTab(h); }
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-sport]'); if (c) { S.sport = c.dataset.sport; S.game = 'ALL'; renderCards(); return; }
    var go = e.target.closest && e.target.closest('[data-go]');
    if (go) { var el = $(go.dataset.go); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1600); } }
  });
  $('daySel').addEventListener('change', function (e) { S.day = e.target.value; S.game = 'ALL'; renderCards(); });
  $('gameSel').addEventListener('change', function (e) { S.game = e.target.value; renderCards(); });
  $('flagsOnly').addEventListener('click', function () { S.flagsOnly = !S.flagsOnly; renderCards(); });
  $('wxRefresh').addEventListener('click', function () { loadWeather(); });
  window.addEventListener('hashchange', route);
  var lastY = 0;
  window.addEventListener('scroll', function () {
    var y = window.scrollY, fb = $('fbar');
    if (y > 140 && y > lastY + 4) fb.classList.add('compact'); else if (y < lastY - 4 || y < 60) fb.classList.remove('compact');
    lastY = y;
  }, { passive: true });
  setInterval(function () { if (!$('weather').hidden && document.visibilityState === 'visible') loadWeather(); }, 10 * 60 * 1000);

  /* Desktop text-size control: A / A+ / A++. Saved in localStorage; CSS only scales at min-width 760px so mobile stays unchanged. */
  var TS_KEY = 'splits-text-size';
  var LAY_KEY = 'splits-card-layout';
  function syncTsButtons(level) {
    document.querySelectorAll('#tsCtl button').forEach(function (b) {
      var on = b.getAttribute('data-ts') === String(level);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyTs(level, persist) {
    var i = parseInt(level, 10);
    if (i !== 1 && i !== 2) i = 0;
    document.documentElement.setAttribute('data-ts', String(i));
    syncTsButtons(i);
    if (persist !== false) {
      try { localStorage.setItem(TS_KEY, String(i)); } catch (e) {}
    }
  }
  function syncLayButtons(layout) {
    document.querySelectorAll('#layCtl button').forEach(function (b) {
      var on = b.getAttribute('data-lay') === layout;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyLay(layout, persist) {
    var v = layout === 'v' ? 'v' : 'h';
    document.documentElement.setAttribute('data-layout', v);
    syncLayButtons(v);
    if (persist !== false) {
      try { localStorage.setItem(LAY_KEY, v); } catch (e) {}
    }
  }
  (function initTs() {
    var saved = '0';
    try { saved = localStorage.getItem(TS_KEY) || '0'; } catch (e) {}
    applyTs(saved, false);
    var ctl = $('tsCtl');
    if (ctl) ctl.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-ts]');
      if (b) applyTs(b.getAttribute('data-ts'), true);
    });
    var lay = 'h';
    try { lay = localStorage.getItem(LAY_KEY) || 'h'; } catch (e) {}
    applyLay(lay, false);
    var layCtl = $('layCtl');
    if (layCtl) layCtl.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lay]');
      if (b) applyLay(b.getAttribute('data-lay'), true);
    });
  })();

  Promise.all([getJSON('data/splits.json', { cache: 'no-store' }), getJSON('data/stadiums.json')]).then(function (res) {
    var d = res[0]; S.splits = d.records || []; Object.assign(S.settings, d.settings || {}); S.stadiums = res[1].teams;
    S.wxStarted = true; renderCards(); renderStadiums(); renderAbout(); route();
    var ng = S.all.length;
    $('dataStamp').textContent = S.splits.length ? ng + ' games · ' + S.splits.length + ' uploads' : 'no betting data yet';
    loadWeather();
  }).catch(function (e) { $('cards').innerHTML = '<div class="empty err"><b>Failed to load data files</b>' + esc(e.message) + '</div>'; });
})();
