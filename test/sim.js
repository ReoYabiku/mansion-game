// 作戦ごとに自動で何千回も遊ばせて、バランスを確かめる: node test/sim.js
const L = require('../js/logic.js');
const S = {
  慎重: { holes: [0, 2, 3, 5], n: 6, q: 1, splice: 1, good: 1, type: (i, n) => (i < 2 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 20, fix: 1, damper: 0 },
  慎重ダンパー: { holes: [1, 4], n: 6, q: 1, splice: 1, good: 1, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 20, fix: 1, damper: 1 },
  バランス: { holes: [1, 4], n: 6, q: .7, splice: 1, good: 1, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  全部標準: { holes: [1, 4], n: 6, q: .6, splice: 1, good: 1, type: () => 'std', rain: 40, fix: 0, damper: 0 },
  全穴調査: { holes: [0, 1, 2, 3, 4, 5], n: 6, q: .5, splice: 1, good: 1, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  調査なし: { holes: [], n: 6, q: .7, splice: 1, good: 1, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  設備まかせ: { holes: [1, 4], n: 6, q: .7, splice: 1, good: 1, care: 0, fit: { hatch: 0, wrap: 0, power: 0 }, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  まかせ全部盛り: { holes: [1, 4], n: 6, q: .7, splice: 1, good: 1, care: 0, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  八階建て: { holes: [1, 4], n: 8, q: .7, splice: 1, good: 1, type: (i, n) => (i < 2 ? 'wall' : i >= n - 3 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  八階ダンパー: { holes: [1, 4], n: 8, q: .7, splice: 1, good: 1, type: (i, n) => (i < 2 ? 'wall' : i >= n - 3 ? 'open' : 'std'), rain: 40, fix: 1, damper: 1 },
  五階: { holes: [1, 4], n: 5, q: .7, splice: 1, good: 1, type: (i, n) => (i < 1 ? 'wall' : i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 0 },
  手抜き: { holes: [], n: 6, q: .4, splice: 0, good: 0, type: () => 'std', rain: 100, fix: 0, damper: 0 },
  強欲: { holes: [], n: 8, q: .4, splice: 0, good: 0, type: () => 'open', rain: 100, fix: 0, damper: 0 },
  一階店舗: { holes: [1, 4], n: 6, q: .7, splice: 1, good: 1, type: (i, n) => (i === 0 || i >= n - 2 ? 'open' : 'std'), rain: 40, fix: 1, damper: 1 },
};
function play(jobId, seed, s) {
  const G = L.newGame(jobId, seed);
  s.holes.forEach((i) => L.drill(G, i));
  G.floorsPlan = s.n;
  G.order = G.depth.map((_, i) => { const [a, b] = L.band(G, i); return Math.round(a + (b - a) * s.q); });
  const ev = (id) => { const c = L.EVENTS[id].choices; (s.good ? c[0] : c.find((x) => x.bad) || c[0]).run(G); };
  for (; G.pileIdx < 6; G.pileIdx++) {
    if (G.pileEvent.at === G.pileIdx) ev(G.pileEvent.id);
    const p = L.drivePile(G); if (p.short && s.splice) L.splice(G);
  }
  while (G.floors.length < s.n) {
    const e = L.dueEvent(G); if (e) { e.done = true; ev(e.id); }
    L.makeForecast(G);
    let d = G.forecast.findIndex((x) => x <= s.rain); if (d < 0) d = G.forecast.indexOf(Math.min(...G.forecast));
    L.pour(G, s.type(G.floors.length, s.n), d);
  }
  // 水道と配線：care が大きいほど、寝室や重なりを避けて遠回りする
  L.planRooms(G);
  for (const k of ['water', 'wire']) { L.autoRoute(G, k, s.care ?? (s.good ? 2 : 0)); L.install(G, k); }
  G.fit = s.fit || { hatch: !!s.good, wrap: !!s.good, power: !!s.good }; L.finishWalls(G);
  G.repairs = { leak: !!s.fix && L.rainFloors(G) > 0, damper: !!s.damper, inject: false };
  L.handover(G);
  return [L.settle(G), G];
}
module.exports = { play, S };
if (require.main === module) for (const j of L.JOBS) {
  console.log('\n' + j.name);
  for (const [name, s] of Object.entries(S)) {
    const N = 3000, t = [], rk = {}; let col = 0, day = 0, sp = 0;
    for (let k = 0; k < N; k++) { const [r, G] = play(j.id, k * 7919 + 13, s); t.push(r.total); rk[r.rank] = (rk[r.rank] || 0) + 1; col += r.collapsed; day += G.day; sp += G.spent; if (!Number.isFinite(r.total)) throw Error('NaN'); }
    t.sort((a, b) => a - b);
    console.log(name.padEnd(7, '　'), '平均', (t.reduce((a, b) => a + b) / N).toFixed(0).padStart(4), ' 10%/90%', t[N / 10], t[N * .9], ' 倒壊', (col / N * 100).toFixed(0) + '%', ' 日', (day / N).toFixed(0), ' 費用', (sp / N).toFixed(0), ['優', '良', '可', '不可'].map((x) => x + Math.round((rk[x] || 0) / N * 100)).join(' '));
  }
}
