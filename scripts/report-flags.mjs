// Prints the biggest sharp-vs-public gaps and Circa-vs-DK gaps from data/splits.json
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(new URL('../data/splits.json', import.meta.url)));
const sharp = [], dis = [], lines = [];
const M = { Spread: ['spread', 'away', 'home'], Total: ['total', 'over', 'under'], Moneyline: ['moneyline', 'away', 'home'] };
const by = {}; d.records.forEach(r => { (by[r.game] ||= { game: r.game })[r.book] = r; });
for (const r of d.records) for (const [lab, [k, s1, s2]] of Object.entries(M)) for (const [s, nm] of [[s1, s1 === 'over' ? 'Over' : r.away], [s2, s2 === 'under' ? 'Under' : r.home]]) {
  const x = r.markets[k][s]; sharp.push({ gap: x.handle - x.bets, txt: `${r.game} · ${r.book} · ${lab} ${nm} ${x.line > 0 && k !== 'total' ? '+' : ''}${x.line}: handle ${x.handle}% vs bets ${x.bets}%` });
}
for (const g of Object.values(by)) { const c = g.Circa, k = g.DraftKings; if (!c || !k) continue;
  for (const [lab, [m, s1, s2]] of Object.entries(M)) for (const s of [s1]) for (const f of ['bets', 'handle']) {
    const a = c.markets[m][s][f], b = k.markets[m][s][f]; dis.push({ gap: Math.abs(a - b), txt: `${g.game} · ${lab} ${s === 'over' ? 'Over' : c[s]} ${f}: Circa ${a}% vs DK ${b}%` });
  }
  for (const [lab, [m, s1]] of Object.entries(M)) { const a = c.markets[m][s1].line, b = k.markets[m][s1].line; if (a !== b) lines.push(`${g.game} ${lab} ${s1 === 'over' ? 'Over' : c[s1]}: Circa ${a} vs DK ${b}`); }
}
const top = (a, n) => a.sort((x, y) => y.gap - x.gap).slice(0, n).map(x => `  ${x.gap > 0 && x.gap === Math.abs(x.gap) ? '+' : ''}${x.gap}  ${x.txt}`).join('\n');
console.log('SHARP (handle − bets) top 12:\n' + top(sharp, 12));
console.log('\nBOOK GAP (Circa vs DK, one side per market) top 12:\n' + top(dis, 12));
console.log('\nsides >=15 sharp: ' + sharp.filter(x => x.gap >= 15).length + ' of ' + sharp.length + '; pct book gaps >=15: ' + dis.filter(x => x.gap >= 15).length + ' of ' + dis.length);
console.log('\nLine differences (' + lines.length + '):\n  ' + lines.join('\n  '));
