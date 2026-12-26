// ゲームの計算だけを担当するファイル（画面には触らない）
// お金の単位は「1 = 100万円」、深さの単位は「1段 = 3m」
(function (root) {
  const RULE = {
    spots: 6, minDepth: 2, maxDepth: 10, maxStep: 2,
    holeCost: 3, holeDays: 1,
    segCost: 3, pileDays: 2,
    spliceBase: 4, spliceDays: 3,
    settleChance: [0, 0.45, 0.75, 0.95],
    floorDays: 6, rainQuality: 0.8, leakCost: 5, leakFix: 3,
    injectCost: 7, damperCost: 14, damperEffect: 0.8,
    lateCost: 3, interest: 0.5,
    minor: 0.8, major: 1.05, collapse: 1.5,
    minorCost: 3, majorCost: 14, collapseCost: 250,
  };

  // 12年目に来る大地震の候補
  const BIG = [{ name: '震度6弱', S: 0.8, chance: 30 }, { name: '震度6強', S: 1, chance: 50 }, { name: '震度7', S: 1.2, chance: 20 }];

  const TYPES = {
    wall: { name: '壁多め', cost: 18, sale: 27, days: 1, cap: 1.5, weight: 1.1, view: 1 },
    std: { name: '標準', cost: 14, sale: 30, days: 0, cap: 1.0, weight: 1.0, view: 1 },
    open: { name: '大開口', cost: 15, sale: 35, days: 0, cap: 0.7, weight: 0.9, view: 2 },
  };

  const JOBS = [
    { id: 'paddy', name: '元・水田の平地', client: '地主のトメさん', wish: '孫の代まで残る家にして',
      rule: '最後の大地震で無傷なら、お礼 2,000万円', hint: '支持層は深め。となりとの差は小さそう',
      budget: 262, deadline: 66, land: 2, fee: 85, typical: 43, level: 'はじめての人向け' },
    { id: 'hill', name: '丘の造成地', client: '画家のカケルさん', wish: 'とにかく眺めがほしい',
      rule: '大開口の階は、売値がさらに 400万円アップ', hint: '片側へ向かって、どんどん深くなる',
      budget: 230, deadline: 66, land: 0, fee: 60, typical: 35, level: 'ふつう' },
    { id: 'delta', name: '川沿いの三角州', client: '商店会長のゴロウさん', wish: '祭りの日までに間に合わせて',
      rule: '工期より早く終わると、1日につき 200万円', hint: '昔の川が埋まっている。深さはでこぼこ',
      budget: 235, deadline: 68, land: 0, fee: 60, typical: 34, level: 'むずかしい' },
  ];
  const job = (G) => JOBS.find((j) => j.id === G.job);

  // 種つき乱数。状態を G に持つので、同じ種なら同じ現場になる
  function rnd(G) {
    G.seed = (G.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(G.seed ^ (G.seed >>> 15), 1 | G.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const pick = (G, a) => a[Math.floor(rnd(G) * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function makeDepths(G) {
    const n = RULE.spots, lim = (v) => clamp(v, RULE.minDepth, RULE.maxDepth);
    let d;
    if (G.job === 'paddy') {
      d = [pick(G, [6, 7, 8])];
      while (d.length < n) d.push(lim(d[d.length - 1] + pick(G, [-1, 0, 0, 1, 1])));
    } else if (G.job === 'hill') {
      d = [pick(G, [2, 3])];
      while (d.length < n) d.push(lim(d[d.length - 1] + pick(G, [0, 1, 1, 2, 2])));
    } else {
      d = [pick(G, [4, 5, 6, 7])];
      while (d.length < n) d.push(lim(d[d.length - 1] + pick(G, [-2, -2, -1, 1, 2, 2])));
    }
    if (rnd(G) < 0.5) d.reverse();
    return d;
  }

  const FRAME_EVENTS = ['rebar', 'noise', 'form', 'helper'];

  function newGame(jobId, seed) {
    const G = { job: jobId, seed: seed | 0, screen: 'survey', spent: 0, day: 0, holes: [], floorsPlan: 6,
      order: null, piles: [], pileIdx: 0, floors: [], events: [], event: null, flags: {}, forecast: null,
      repairs: { leak: false, damper: false, inject: false }, future: null, step: 0 };
    G.depth = makeDepths(G);
    G.pileEvent = { at: 1 + Math.floor(rnd(G) * 4), id: pick(G, ['pot', 'rock']), done: false };
    const a = FRAME_EVENTS.slice();
    const e1 = a.splice(Math.floor(rnd(G) * a.length), 1)[0], e2 = pick(G, a);
    G.events = [{ after: 1, id: e1 }, { after: 3, id: e2 }];
    return G;
  }

  // ---- 地盤調査 ----
  function drill(G, i) {
    if (G.holes.includes(i)) return false;
    G.holes.push(i); G.spent += RULE.holeCost; G.day += RULE.holeDays;
    return true;
  }
  // 調べた場所から「ここは何段〜何段のはず」を絞り込む
  function band(G, i) {
    let lo = RULE.minDepth, hi = RULE.maxDepth;
    for (const k of G.holes) {
      lo = Math.max(lo, G.depth[k] - RULE.maxStep * Math.abs(i - k));
      hi = Math.min(hi, G.depth[k] + RULE.maxStep * Math.abs(i - k));
    }
    return [lo, hi];
  }
  const defaultOrder = (G) => G.depth.map((_, i) => { const [a, b] = band(G, i); return Math.round((a + b) / 2); });

  // ---- 杭 ----
  function drivePile(G) {
    const i = G.pileIdx, len = G.order[i], d = G.depth[i];
    G.spent += len * RULE.segCost; G.day += RULE.pileDays;
    const p = { len, short: Math.max(0, d - len), cut: Math.max(0, len - d), spliced: 0 };
    G.piles[i] = p;
    return p;
  }
  const spliceCost = (short) => RULE.spliceBase + short * RULE.segCost;
  function splice(G) {
    const p = G.piles[G.pileIdx];
    G.spent += spliceCost(p.short); G.day += RULE.spliceDays;
    p.spliced = p.short; p.len += p.short; p.short = 0;
  }
  const settleChance = (short) => RULE.settleChance[Math.min(3, short)];
  const settleCost = (short) => 7 + 6 * short;

  // ---- 骨組み ----
  function makeForecast(G) {
    const base = pick(G, [0, 1, 2]);
    G.forecast = Array.from({ length: 5 }, (_, k) => {
      const v = pick(G, base === 0 ? [10, 20, 40] : base === 1 ? [20, 40, 60] : [40, 60, 80, 80]);
      return k >= 2 ? pick(G, [10, 10, 20, 40, 60]) : v;
    });
  }
  const floorSale = (G, type, level) => TYPES[type].sale + job(G).land + TYPES[type].view * (level - 1)
    + (type === 'open' && level === 1 ? 6 : 0) + (type === 'open' && G.job === 'hill' ? 4 : 0);
  function pour(G, type, wait) {
    const t = TYPES[type], level = G.floors.length + 1;
    G.spent += t.cost; G.day += RULE.floorDays + t.days + wait;
    const rain = rnd(G) * 100 < G.forecast[wait];
    const f = { type, q: rain ? RULE.rainQuality : 1, rain, why: rain ? ['雨の日に打った'] : [] };
    if (G.flags.thin) { f.q *= 0.7; f.why.push('鉄筋を減らした'); f.thin = true; G.flags.thin = false; }
    G.floors.push(f);
    return { rain, level };
  }

  // 各階の「揺れの力 ÷ 耐える力」。1 を超えるほど危ない
  function seismic(G, S, floorsIn) {
    const fl = (floorsIn || G.floors).slice();
    const n = Math.max(G.floorsPlan, fl.length);
    while (fl.length < n) fl.push({ type: 'std', q: 1 });
    const w = fl.map((f) => TYPES[f.type].weight), total = w.reduce((a, b) => a + b, 0);
    const cap = fl.map((f) => TYPES[f.type].cap * f.q);
    const avgDepth = G.depth.reduce((a, b) => a + b, 0) / G.depth.length;
    const short = G.piles.reduce((a, p) => a + (p ? p.short : 0), 0);
    let amp = 1 + 0.02 * (avgDepth - 5) + 0.05 * short + (G.flags.shifted ? 0.06 : 0);
    if (G.repairs.damper) amp *= RULE.damperEffect;
    const height = Math.pow(n / 6, 1);
    return fl.map((f, i) => {
      const share = w.slice(i).reduce((a, b) => a + b, 0) / total;
      const above = cap.slice(i + 1);
      const mean = above.length ? above.reduce((a, b) => a + b, 0) / above.length : 0;
      const soft = share > 0.4 && cap[i] < 0.75 * mean ? 1.2 : 1;
      return { r: (S * amp * height * share * soft) / ((0.4 + 0.6 * share) * cap[i]), soft: soft > 1 };
    });
  }
  const grade = (r) => (r >= RULE.collapse ? 3 : r >= RULE.major ? 2 : r >= RULE.minor ? 1 : 0);
  const previewFloor = (G, type) => {
    const i = G.floors.length;
    return grade(seismic(G, 1, G.floors.concat({ type, q: G.flags.thin ? 0.7 : 1 }))[i].r);
  };

  // ---- 現場の出来事 ----
  const EVENTS = {
    pot: { title: '土の中から土器が出た', text: '縄文っぽい模様です。届け出ると調査が入ります。', choices: [
      { label: '届け出る', note: '調査で 6日止まる', run: (G) => { G.day += 6; G.flags.pot = 'report'; return '調査員が大喜び。どうやら貴重な品らしい。'; } },
      { label: 'そっと埋め戻す', note: 'バレる確率 60%', bad: true, run: (G) => { G.flags.pot = 'hide'; return '何も見なかったことにしました。'; } }] },
    rock: { title: '杭の下に大きな岩', text: 'このままでは杭が入りません。', choices: [
      { label: '岩を砕く', note: '400万円・2日', run: (G) => { G.spent += 4; G.day += 2; return '岩は粉々。まっすぐ杭が入ります。'; } },
      { label: '杭を横にずらす', note: '0円・揺れに少し弱くなる', bad: true, run: (G) => { G.flags.shifted = true; return '柱の真下から少しずれました。'; } }] },
    rebar: { title: '鉄筋が足りない', text: '次の階の鉄筋が、注文の7割しか届いていません。', choices: [
      { label: '割増で取り寄せる', note: '500万円', run: (G) => { G.spent += 5; return '夜通し走ってくれた運転手に感謝。'; } },
      { label: '届くまで待つ', note: '5日', run: (G) => { G.day += 5; return '現場は静かな5日間。'; } },
      { label: 'あるだけで組む', note: '次の階の強さが3割減', bad: true, run: (G) => { G.flags.thin = true; return 'コンクリートを流せば、もう見えません。'; } }] },
    noise: { title: 'ご近所から苦情', text: '「朝から音がうるさい」と怒っています。', choices: [
      { label: '作業時間を短くする', note: '4日のびる', run: (G) => { G.day += 4; return '「わかってくれればいいのよ」'; } },
      { label: '菓子折りを持っていく', note: '200万円ぶんの対策つき', run: (G) => { G.spent += 2; G.day += 1; return '防音シートも張って、丸くおさまりました。'; } },
      { label: '聞こえないふり', note: '50%で工事が9日止まる', bad: true, run: (G) => { if (rnd(G) < 0.5) { G.day += 9; return '役所から連絡が。工事は9日止まりました。'; } return '何も起きませんでした。今回は。'; } }] },
    form: { title: '型枠、もう外しちゃう？', text: '職人が次の現場へ急ぎたがっています。今の階はまだ固まりきっていません。', choices: [
      { label: '固まるまで待つ', note: '予定どおり', run: () => 'コンクリートは、待つのも仕事です。' },
      { label: '早めに外す', note: '4日短縮・今の階の強さが2割減', bad: true, run: (G) => { G.day -= 4; const f = G.floors[G.floors.length - 1]; f.q *= 0.8; f.why.push('型枠を早く外した'); return '早い。早いけれど、少しへこんだような。'; } }] },
    helper: { title: '腕のいい応援が空いている', text: '別の現場の鉄筋チームが、今だけ手伝えるそうです。', choices: [
      { label: '応援を頼む', note: '500万円で 5日短縮', run: (G) => { G.spent += 5; G.day -= 5; return '仕事が速い。昼休みも短い。'; } },
      { label: '今の人数で続ける', note: '変化なし', run: () => 'いつもの顔ぶれで進めます。' }] },
  };
  const dueEvent = (G) => { const e = G.events.find((x) => !x.done && x.after === G.floors.length); return e || null; };

  // ---- 引き渡し前の手直し ----
  const shortPiles = (G) => G.piles.filter((p) => p.short > 0).length;
  const rainFloors = (G) => G.floors.filter((f) => f.rain).length;
  const repairCost = (G, k) => (k === 'leak' ? rainFloors(G) * RULE.leakFix : k === 'inject' ? shortPiles(G) * RULE.injectCost : RULE.damperCost);

  function applyRepairs(G) {
    if (G.repairs.leak) G.floors.forEach((f) => { if (f.rain) { f.fixed = true; f.q = Math.min(1, f.q / RULE.rainQuality * 0.95); } });
    if (G.repairs.inject) G.piles.forEach((p) => { if (p.short) { p.injected = p.short; p.short = 0; } });
  }

  // ---- 完成後の年月。ここで過去の判断が返ってくる ----
  function handover(G) {
    for (const k of ['leak', 'inject', 'damper']) if (G.repairs[k]) G.spent += repairCost(G, k);
    applyRepairs(G);
    G.future = [{ kind: 'move', year: 1, debts: [] }];

    if (G.flags.pot === 'report') G.future.push({ kind: 'potgood', year: 2, debts: [{ cause: '土器を届け出た', effect: '1階に展示して人気に', cost: -8, tip: '工事中に遺跡が見つかったら、届け出が法律で決められています。' }] });
    if (G.flags.pot === 'hide' && rnd(G) < 0.6) G.future.push({ kind: 'potbad', year: 2, debts: [{ cause: '土器を埋め戻した', effect: 'ニュースになり信用を失う', cost: 16, tip: '工事中に遺跡が見つかったら、届け出が法律で決められています。' }] });

    const leaks = [];
    G.floors.forEach((f, i) => { if (f.rain && !f.fixed) { leaks.push(i); } });
    if (leaks.length) G.future.push({ kind: 'leak', year: 3, floors: leaks, debts: leaks.map((i) => ({ cause: `${i + 1}階を雨の日に打った`, effect: 'ひび割れから雨漏り', cost: RULE.leakCost, tip: '生コンに雨水が混ざると、薄まって弱くなり、ひびも入りやすくなります。' })) });

    const settled = [];
    G.piles.forEach((p, i) => { if (p.short && rnd(G) < settleChance(p.short)) { p.settled = p.short; settled.push(i); } });
    if (settled.length) {
      const tilt = settled.reduce((a, i) => a + (i - 2.5) * G.piles[i].settled, 0);
      G.future.push({ kind: 'settle', year: 5, piles: settled, tilt: clamp(tilt * 0.45, -3.5, 3.5) || 0.6,
        debts: settled.map((i) => ({ cause: `${'ABCDEF'[i]}の杭が ${G.piles[i].settled * 3}m 足りなかった`, effect: '建物が沈んで傾く', cost: settleCost(G.piles[i].settled), tip: '一部だけ沈むことを「不同沈下」といいます。杭は硬い支持層まで届いて初めて効きます。' })) });
    }

    const quakes = [{ year: 7, S: 0.55, name: '震度5強' }];
    let u = rnd(G) * 100;
    const big = BIG.find((b) => (u -= b.chance) < 0) || BIG[1];
    quakes.push({ year: 12, S: big.S, name: big.name });
    for (const q of quakes) {
      const res = seismic(G, q.S), g = res.map((x) => grade(x.r));
      const worst = res.reduce((b, x, i) => (x.r > res[b].r ? i : b), 0);
      const collapsed = g[worst] === 3 ? worst : -1;
      const debts = [];
      g.forEach((v, i) => {
        if (!v || (collapsed >= 0 && i !== collapsed)) return;
        const f = G.floors[i], t = f.type;
        const why = f.why.filter((s) => !(f.fixed && s === '雨の日に打った')).slice();
        if (t === 'open') why.unshift(i === 0 ? '1階を店舗にして壁を減らした' : '大開口で壁を減らした');
        else if (res[i].soft) why.unshift('上の階より弱かった');
        else if (!why.length) why.push(i < G.floors.length / 2 ? '上の重さを支える階だった' : '揺れが壁の力を上回った');
        debts.push({ cause: `${i + 1}階：${why.join('・')}`, effect: ['', '壁にひび割れ', '柱が大きく壊れる', '階ごと押しつぶされる'][v === 3 && i !== collapsed ? 2 : v],
          cost: v === 3 ? RULE.collapseCost : v === 2 ? RULE.majorCost : RULE.minorCost,
          tip: t === 'open' && i === 0 ? '1階に壁が少ない造りを「ピロティ」といい、阪神・淡路大震災で多くの被害が出ました。'
            : res[i].soft ? '1つの階だけ弱いと、揺れがそこに集中します。' : '地震の力は下の階ほど大きくなります。下に壁、上に窓が基本です。' });
      });
      G.future.push({ kind: 'quake', year: q.year, name: q.name, S: q.S, ratios: res.map((x) => x.r), grades: g, collapsed, debts });
      if (collapsed >= 0) break;
    }
  }

  // ---- 精算 ----
  // 引き渡した時点のお金の出入り。完成後のツケはまだ入っていない
  function books(G) {
    const j = job(G);
    const sale = G.floors.reduce((a, f, i) => a + floorSale(G, f.type, i + 1), 0);
    const over = Math.max(0, G.spent - j.budget), interest = Math.ceil(over * RULE.interest);
    const late = Math.max(0, G.day - j.deadline), early = Math.max(0, j.deadline - G.day);
    // 地盤が深い現場に当たっただけで損をしないよう、必要だった杭の長さは契約金で精算する
    const fee = j.fee + (G.depth.reduce((a, b) => a + b, 0) - j.typical) * RULE.segCost;
    const rows = [{ k: '施主からの契約金', v: fee, note: '必要だった杭の長さで精算' }, { k: `部屋の売上（${G.floors.length}階分）`, v: sale }, { k: '工事費', v: -G.spent }];
    if (interest) rows.push({ k: '借金の利息', v: -interest, note: `予算を ${yen(over)}オーバー。その5割` });
    if (late) rows.push({ k: `工期の遅れ ${late}日`, v: -late * RULE.lateCost });
    if (early) { const v = G.job === 'delta' ? early * 2 : Math.floor(early / 2); if (v) rows.push({ k: `早い引き渡し ${early}日`, v }); }
    return { rows, over, late, profit: rows.reduce((a, r) => a + r.v, 0) };
  }
  function settle(G) {
    const last = G.future[G.future.length - 1], { rows, over, late } = books(G);
    const intact = last.kind === 'quake' && last.year === 12 && last.debts.length === 0;
    if (G.job === 'paddy' && intact) rows.push({ k: 'トメさんのお礼', v: 20 });
    const debts = G.future.flatMap((s) => s.debts);
    const owed = debts.reduce((a, d) => a + d.cost, 0);
    const total = rows.reduce((a, r) => a + r.v, 0) - owed;
    const collapsed = last.kind === 'quake' && last.collapsed >= 0;
    const rank = collapsed ? '不可' : total >= 60 ? '優' : total >= 35 ? '良' : total >= 5 ? '可' : '不可';
    return { rows, over, debts, owed, total, rank, intact, collapsed, title: nickname(G, { total, collapsed, owed, intact, late }) };
  }
  function nickname(G, r) {
    const short = G.piles.some((p) => p.short), thin = G.floors.some((f) => f.thin);
    if (r.collapsed) return '砂上の楼閣職人';
    if (r.intact && r.owed <= 0) return '百年残す棟梁';
    if (r.owed <= 3 && (short || thin)) return '強運の綱渡り師';
    if (r.owed >= 40) return 'ツケの総合商社';
    if (r.late >= 12) return 'のんびり名人';
    if (r.total >= 60) return 'そろばん棟梁';
    if (G.holes.length === 0) return '勘だけが頼りの親方';
    if (G.holes.length >= 5) return '穴掘り博士';
    return '町の頼れる工務店';
  }

  const yen = (n) => {
    const v = Math.abs(Math.round(n)) * 100, o = Math.floor(v / 10000), m = v % 10000;
    return (n < 0 ? '−' : '') + (o ? `${o}億` : '') + (m || !o ? `${m.toLocaleString('ja-JP')}万` : '') + '円';
  };

  root.Logic = { RULE, BIG, TYPES, JOBS, EVENTS, job, rnd, newGame, drill, band, defaultOrder, drivePile, splice, spliceCost, settleChance, settleCost,
    makeForecast, floorSale, pour, seismic, grade, previewFloor, dueEvent, shortPiles, rainFloors, repairCost, applyRepairs, handover, books, settle, yen };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
