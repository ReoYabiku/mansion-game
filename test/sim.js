// 作戦ごとに自動で遊ばせて、問題の正しさとバランスを確かめる: node test/sim.js
const L = require('../js/logic.js'), assert = require('assert');
// 段取りの正しい順。pair = 同時に進める組
const SEQ = { ground: [['kakunin'], ['nawa'], ['yamadome'], ['kui'], ['negiri'], ['kuitou'], ['sute'], ['kiso']], proc: [['slime'], ['cage'], ['tremie']], frame: [['sumi'], ['hashira'], ['denkan'], ['kabekata'], ['yukakata'], ['yukahai'], ['kensa'], ['dasetsu']],
  finish: [['bousui', 'sash'], ['haikan', 'tile'], ['dannetsu', 'ashiba'], ['lgs'], ['board'], ['cross'], ['eisei'], ['kanryo'], ['watashi']] };
function play(seed, s) {
  const G = L.newGame(s.mode || 'pro', seed), r = () => Math.random();
  while (G.logIdx < 3) { const g = G.logs[G.logIdx]; assert(new Set(g.opts).size === 3 && g.opts.includes(g.deep)); g.soil.forEach(([, n], i) => { if (i >= g.deep) assert(n === 50); }); L.answerLog(G, r() < s.skill ? g.deep : g.opts.find((x) => x !== g.deep)); G.logIdx++; }
  const batch = (k) => { L.makeBatch(G, k); const bad = G.batch.items.filter((x) => !x.ok).length; assert(bad >= 1 && bad < G.batch.items.length, k + ' 不合格の数 ' + bad); while (G.batch.i < G.batch.items.length) { const x = G.batch.items[G.batch.i]; L.judge(G, s.blind ? true : r() < s.skill ? x.ok : !x.ok); } L.closeBatch(G); };
  const act = { piles() { while (G.pileIdx < 4) { const p = G.piles[G.pileIdx]; if (!s.blind && r() < s.skill) while (p.now < p.real) L.dig(G); L.stopPile(G); } }, proc() { run('proc'); }, rebar() { batch('rebar'); }, trucks() { batch('trucks'); G.floors = 1; }, roof() { batch('roof'); }, drain() { batch('drain'); },
    forecast() { L.makeForecast(G); L.pourOn(G, s.blind ? 0 : G.forecast.findIndex((x) => x < 50)); }, tiles() { L.makeTiles(G); G.tiles.heard = [...Array(28).keys()]; G.tiles.mark = s.blind ? [] : r() < s.skill ? G.tiles.bad.slice() : G.tiles.bad.slice(1); L.closeTiles(G); } };
  const run = (ph) => { for (const p of SEQ[ph]) { const list = s.single ? p.map((x) => [x]) : [p]; for (const q of list) { if (r() > s.skill) { const w = L.left(G, ph).find((k) => !L.plan(G, [k]).ok); if (w) L.carry(G, [w]); } const x = L.carry(G, q); assert(x.ok, q + ' ' + x.why); while (G.queue.length) act[G.queue.shift()](); } } assert(!L.left(G, ph).length); };
  run('ground'); run('frame');
  L.makeStrip(G); G.strip.pick = L.STRIP.filter((x) => (s.blind ? true : r() < s.skill ? x.ok(G.strip.strength) : !x.ok(G.strip.strength))).map((x) => x.id); L.doStrip(G);
  G.day += 56; batch('hot'); G.floors = 5; run('finish'); L.handover(G);
  G.notes.concat(G.review.map((x) => x.note), G.faults.map((f) => f.note)).forEach((n) => assert(L.NOTES[n], n));
  return [L.settle(G), G];
}
module.exports = { play, SEQ };
if (require.main === module) for (const [name, s] of Object.entries({ 満点: { skill: 1 }, 満点_並行なし: { skill: 1, single: 1 }, 九割正解: { skill: 0.9 }, 八割正解: { skill: 0.8 }, 六割正解: { skill: 0.6 }, 当てずっぽう: { skill: 0.5 }, 全部通す: { skill: 1, blind: 1 } })) {
  const t = [], rk = {}; let d = 0, rate = 0, N = 3000; for (let k = 0; k < N; k++) { const [r, G] = play(k * 7919 + 3, s); t.push(r.total); rk[r.rank] = (rk[r.rank] || 0) + 1; d += G.day; rate += r.rate; } t.sort((a, b) => a - b);
  console.log(name.padEnd(8, '　'), '平均', (t.reduce((a, b) => a + b) / N).toFixed(0), '10%/90%', t[N / 10], t[N * 0.9], '日', (d / N).toFixed(0), '正答率', (rate / N).toFixed(0), ['優', '良', '可', '不可'].map((x) => x + Math.round((rk[x] || 0) / N * 100)).join(' '));
}
