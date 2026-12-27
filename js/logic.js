// 工程・基準・検査の中身と計算。画面には触らない。
// 数値の出どころ: 公共建築工事標準仕様書（建築工事編・機械設備工事編）令和7年版、建築基準法・同施行令。
// お金の単位は万円。日数と金額はゲーム用に縮めてある。
(function (root) {
  const START = 5000, DEADLINE = 182, LATE = 100, EARLY = 40, FLOORS = 5;
  const COST = { order: 100, orderDays: 2, fix: 40, falseFix: 60, dig: 20, truck: 20, wait: 0, log: 80, retry: 1, peek: 30 };

  // ---- 段取り。need は「先に終わっているべき作業: 終わっていないと困る理由」 ----
  const TASKS = {
    // 地業まで
    kakunin: { phase: 'ground', name: '確認済証を受け取る', days: 7, need: {}, note: 'kakunin' },
    nawa: { phase: 'ground', name: '縄張り・遣方（やりかた）', days: 2, note: 'nawa', need: { kakunin: '確認済証を受ける前に工事を始めるのは、法律違反です。' } },
    yamadome: { phase: 'ground', name: '山留めの壁をつくる', days: 8, heavy: true, note: 'yamadome', need: { nawa: '建物の位置を地面に出していないので、どこに壁を立てるか決まりません。' } },
    kui: { phase: 'ground', name: '杭をつくる', days: 12, heavy: true, note: 'pile', act: ['piles', 'proc'], need: { nawa: '建物の位置を地面に出していないので、杭の位置が決まりません。' } },
    negiri: { phase: 'ground', name: '根切り（穴を掘る）', days: 8, heavy: true, note: 'yamadome', need: { yamadome: '山留めの壁がないまま深く掘ると、まわりの土が崩れます。', kui: 'この現場の杭は、地面の高さから大きな機械でつくる計画です。先に掘ると機械が乗れません。' } },
    kuitou: { phase: 'ground', name: '杭頭（くいとう）をはつる', days: 3, note: 'kuitou', need: { negiri: '杭の頭は、まだ土の中です。' } },
    sute: { phase: 'ground', name: '捨てコンクリート', days: 2, note: 'sute', need: { negiri: 'まだ穴の底ができていません。', kuitou: '余分な杭の頭が突き出たままで、平らに打てません。' } },
    kiso: { phase: 'ground', name: '基礎の配筋とコンクリート', days: 6, note: 'sute', need: { sute: '土の上では柱や型枠の位置（墨）を描けず、鉄筋も土で汚れます。', kuitou: '杭の頭を整えないと、基礎とつながりません。' } },
    // 場所打ちコンクリート杭（アースドリル工法）1本の手順
    slime: { phase: 'proc', name: '底のスライムを取り除く', days: 0, note: 'slime', need: {} },
    cage: { phase: 'proc', name: '鉄筋かごを入れる', days: 0, note: 'slime', need: { slime: '底に泥（スライム）がたまったままです。杭の先が、泥の上に乗ってしまいます。' } },
    tremie: { phase: 'proc', name: 'トレミー管でコンクリートを打つ', days: 0, note: 'slime', need: { cage: '鉄筋かごが入っていません。', slime: '泥とコンクリートが混ざってしまいます。' } },
    // 1階の柱・壁から2階の床まで
    sumi: { phase: 'frame', name: '墨出し', days: 1, need: {}, note: 'sumi' },
    hashira: { phase: 'frame', name: '柱・壁の配筋', days: 4, note: 'cover', need: { sumi: '柱と壁の位置を示す線（墨）が、床に出ていません。' } },
    denkan: { phase: 'frame', name: '壁に電線管とボックスを入れる', days: 1, note: 'denkan', need: { hashira: '取り付ける相手の鉄筋が、まだありません。' } },
    kabekata: { phase: 'frame', name: '柱・壁の型枠を閉じる', days: 4, note: 'form', need: { hashira: '型枠を閉じると、中の鉄筋を組めません。', denkan: '閉じてしまうと、壁の中に電線管を入れられません。' } },
    yukakata: { phase: 'frame', name: '梁・床の型枠と支柱', days: 4, note: 'form', need: { kabekata: '下で支える柱・壁の型枠が、まだありません。' } },
    yukahai: { phase: 'frame', name: '梁・床の配筋', days: 4, note: 'cover', need: { yukakata: '鉄筋を載せる型枠がありません。' } },
    kensa: { phase: 'frame', name: '配筋検査・中間検査', days: 1, note: 'chukan', act: ['rebar'], need: { yukahai: '2階の床と梁の配筋が終わっていません。検査するものがありません。' } },
    dasetsu: { phase: 'frame', name: 'コンクリートを打ち込む', days: 1, note: 'concrete', act: ['forecast', 'trucks'], need: { kensa: '検査の前に打つと、鉄筋が見えなくなります。中間検査合格証を受ける前に覆うことは、法律でも禁止です。', yukahai: '梁と床の鉄筋がありません。' } },
    // 仕上げから引き渡しまで
    bousui: { phase: 'finish', name: '屋上の防水', days: 6, need: {}, note: 'roof', act: ['roof'] },
    sash: { phase: 'finish', name: 'サッシ（窓枠）の取付け', days: 5, need: {}, note: 'sash' },
    haikan: { phase: 'finish', name: '排水管の配管と満水試験', days: 6, need: {}, note: 'drain', act: ['drain'] },
    tile: { phase: 'finish', name: '外壁のタイル張りと打診', days: 7, note: 'tile', act: ['tiles'], need: { sash: '窓枠が決まらないと、まわりのタイルを納められません。' } },
    ashiba: { phase: 'finish', name: '外部足場の解体', days: 2, note: 'tile', need: { tile: '足場がないと、外壁のタイル張りも打診もできません。もう一度組み直しです。' } },
    dannetsu: { phase: 'finish', name: '外壁の内側に断熱材', days: 3, note: 'sash', need: { sash: '窓枠まわりのすき間を埋めてからでないと、断熱材が途切れて結露します。' } },
    lgs: { phase: 'finish', name: '壁の下地（軽量鉄骨）と配線', days: 5, note: 'board', need: { dannetsu: '下地を立てると、裏側に断熱材を吹き付けられません。' } },
    board: { phase: 'finish', name: 'せっこうボード張り', days: 4, note: 'board', need: { lgs: 'ボードを留める下地と、中の配線がありません。', haikan: '満水試験の前に壁をふさぐと、水漏れを見つけられません。', bousui: '屋上の防水がまだです。雨が入ると、ボードがぬれて使えなくなります。' } },
    cross: { phase: 'finish', name: '壁紙・床の仕上げ', days: 5, note: 'board', need: { board: '壁紙を張る面がありません。' } },
    eisei: { phase: 'finish', name: '便器・流し台の取付けと通水試験', days: 3, note: 'drain', need: { cross: '先に付けると、裏側の床や壁を仕上げられません。', haikan: 'つなぐ排水管がありません。' } },
    kanryo: { phase: 'finish', name: '完了検査を受ける', days: 4, note: 'kanryo', need: { eisei: '工事が終わっていません。完了検査は、工事が完了してから受けます。', ashiba: '足場が残ったままです。工事が終わっていません。' } },
    watashi: { phase: 'finish', name: '建物を引き渡す', days: 1, note: 'kanryo', need: { kanryo: '検査済証がありません。共同住宅は、原則として検査済証を受けるまで使えません。' } },
  };
  const PHASE = {
    ground: { title: '地面の下をつくる', step: 1, intro: '建物は下からつくる。次にやる作業を選べ。順番をまちがえると、やり直しだ。' },
    proc: { title: '杭1本のつくり方', step: 1, intro: '穴が支持層に届いた。ここからは時間との勝負だ。次に何をする？' },
    frame: { title: '1階の柱から2階の床まで', step: 2, intro: '鉄筋を組み、型枠で囲い、コンクリートを流す。この繰り返しで上へのびていく。' },
    finish: { title: '仕上げから引き渡しまで', step: 3, intro: 'ここからは、離れた場所の作業を2つ同時に進められる。待ち時間を減らすのが監督の腕だ。' },
  };
  const tasksOf = (phase) => Object.keys(TASKS).filter((k) => TASKS[k].phase === phase);
  const left = (G, phase) => tasksOf(phase).filter((k) => !G.done.includes(k));

  // 選んだ作業を進められるか調べる。だめなら理由を返す
  function plan(G, picks) {
    for (const k of picks) for (const n in TASKS[k].need) if (!G.done.includes(n)) return { ok: false, bad: k, miss: n, why: TASKS[k].need[n], both: picks.includes(n) };
    if (picks.length > 1 && picks.every((k) => TASKS[k].heavy)) return { ok: false, clash: true, why: 'どちらも大きな機械を使います。せまい敷地では、ぶつかって危険です。' };
    return { ok: true, days: Math.max(...picks.map((k) => TASKS[k].days)) };
  }
  function carry(G, picks) {
    const r = plan(G, picks);
    picks.forEach((k) => learn(G, TASKS[k].note));
    if (!r.ok) {
      G.money -= COST.order; G.day += COST.orderDays;
      mark(G, false, 'order', { q: r.clash ? '同時に進める作業の組合せ' : `「${TASKS[r.bad].name}」の順番`, a: r.why, note: r.clash ? 'network' : TASKS[r.bad].note });
      return r;
    }
    G.day += r.days; G.done.push(...picks);
    if (TASKS[picks[0]].phase !== 'proc') picks.forEach((k) => G.queue.push(...(TASKS[k].act || [])));
    picks.forEach(() => mark(G, true, 'order'));
    if (picks.length > 1) learn(G, 'network');
    return r;
  }

  // ---- 乱数・記録 ----
  function rnd(G) {
    G.seed = (G.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(G.seed ^ (G.seed >>> 15), 1 | G.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const int = (G, a, b) => a + Math.floor(rnd(G) * (b - a + 1));
  const pick = (G, a) => a[int(G, 0, a.length - 1)];
  const shuffle = (G, a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = int(G, 0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const learn = (G, id) => { if (id && !G.notes.includes(id)) G.notes.push(id); };
  function mark(G, ok, kind, miss) { G.score[ok ? 'ok' : 'ng']++; if (!ok && miss) G.review.push(Object.assign({ kind }, miss)); }

  function newGame(mode, seed) {
    const G = { v: 2, mode, seed: seed | 0, screen: 'log', phase: 'ground', money: START, day: 0, done: [], queue: [], floors: 0, notes: [], review: [], score: { ok: 0, ng: 0 }, faults: [], retried: {}, batch: null, future: null, step: 0 };
    makeGround(G);
    return G;
  }

  // ---- 地盤：3本のボーリング柱状図 ----
  // soil[m] = 深さ m〜m+1 の [土の種類, N値]。硬い層が途中に薄く入ることがある（支持層ではない）
  function makeGround(G) {
    const base = int(G, 18, 21), lean = pick(G, [-1, 1]) * int(G, 1, 2);
    const deep = [base - lean, base, base + lean * (rnd(G) < 0.5 ? 1 : 2)];
    const trap = int(G, 9, 10), trapAt = int(G, 0, 2);
    G.logs = deep.map((d, k) => {
      const thin = k === trapAt || rnd(G) < 0.35 ? trap + int(G, 0, 1) : 0, soil = [];
      for (let m = 0; m < 28; m++) {
        if (m >= d) soil.push(['礫', 50]);
        else if (thin && (m === thin || m === thin + 1)) soil.push(['礫', int(G, 44, 50)]);
        else if (m <= 2) soil.push(['盛土', int(G, 2, 5)]);
        else if (m < 12) soil.push(['粘土', int(G, 1, 5)]);
        else soil.push(['砂', Math.min(34, int(G, 9, 15) + Math.floor((m - 12) * 1.6))]);
      }
      const other = shuffle(G, [thin || int(G, 5, 7), 13]);
      return { deep: d, thin, soil, opts: [d, ...other].sort((a, b) => a - b) };
    });
    G.logIdx = 0;
    // 杭4本。ボーリングの間は推定なので、実際の支持層は図面より深いことがある
    const at = (x) => (x <= 1 ? deep[0] + (deep[1] - deep[0]) * x : deep[1] + (deep[2] - deep[1]) * (x - 1));
    const off = shuffle(G, [0, pick(G, [1, 2]), pick(G, [2, 3]), pick(G, [0, 1])]);
    G.piles = [0.25, 0.7, 1.3, 1.75].map((x, i) => { const p = Math.round(at(x)); return { plan: p, real: p + off[i], now: p, state: 'wait' }; });
    G.pileIdx = 0;
  }
  function answerLog(G, m) {
    const g = G.logs[G.logIdx], ok = m === g.deep;
    learn(G, 'nvalue');
    if (!ok) G.money -= COST.log;
    mark(G, ok, 'log', { q: `柱状図${'ABC'[G.logIdx]}の支持層`, a: `${m}mではなく${g.deep}m。${m === g.thin ? '途中の硬い層は薄く、その下がまた軟らかくなっています。' : 'N値がまだ小さい層です。'}`, note: 'nvalue' });
    return ok;
  }
  // 杭の穴を1m掘り進める／ここが支持層だと判断する
  const pileSoil = (p) => (p.now >= p.real ? ['礫', '柱状図の支持層と同じ礫。機械が重くうなる'] : ['砂', '礫が出ない。まだ軽く掘れる']);
  function dig(G) { const p = G.piles[G.pileIdx]; p.now++; G.money -= COST.dig; }
  function stopPile(G) {
    const p = G.piles[G.pileIdx], ok = p.now === p.real;
    p.state = 'done'; learn(G, 'pile');
    if (p.now < p.real) G.faults.push({ kind: 'settle', at: G.pileIdx, size: p.real - p.now, cause: `${G.pileIdx + 1}番の杭が支持層に${p.real - p.now}m届いていなかった`, effect: '建物が傾く', cost: 500 + 250 * (p.real - p.now), note: 'pile' });
    mark(G, ok, 'pile', { q: `${G.pileIdx + 1}番の杭の支持層`, a: p.now < p.real ? `図面の深さでも、礫が出ていなければ届いていません。あと${p.real - p.now}m必要でした。` : `${p.now - p.real}m掘りすぎです。届いたことを確かめたら、止めます。`, note: 'pile' });
    G.pileIdx++;
    return ok;
  }

  // ---- 検査票をつくる。item = {art, title, facts[], ok, why, fault} ----
  const F = (kind, cause, effect, cost, note) => ({ kind, cause, effect, cost, note });
  const COVER = [
    { place: '1階の柱（屋内）', min: 30 }, { place: '2階の梁（屋内）', min: 30 }, { place: '2階の床（屋内・仕上げあり）', min: 20 }, { place: '外階段の柱（屋外・仕上げなし）', min: 40 },
  ];
  function coverItem(G, bad, c) {
    const v = bad ? c.min - int(G, 4, 9) : c.min + int(G, 1, 7);
    return { art: 'cover', v, min: c.min, title: c.place, facts: [['かぶり厚さ', `${v}mm`]], ok: !bad, note: 'cover', why: `${c.place}の最小かぶり厚さは${c.min}mm。測った値は${v}mmです。`, fault: F('rust', `${c.place}のかぶりが${v}mmしかなかった`, '鉄筋がさびてコンクリートがはがれる', 450, 'cover') };
  }
  function weldItem(G, bad) {
    const d = pick(G, [22, 25, 29]), need = d * 1.4, v = bad ? Math.floor(need) - int(G, 2, 5) : Math.ceil(need) + int(G, 0, 3);
    return { art: 'weld', d, v, title: '柱の主筋・ガス圧接の継手', facts: [['鉄筋の径', `${d}mm`], ['ふくらみの直径', `${v}mm`]], ok: !bad, note: 'weld', why: `ふくらみは径の1.4倍以上。${d}×1.4＝${need.toFixed(1)}mm に対して${v}mmです。`, fault: F('quake', `圧接のふくらみが${v}mmしかなかった`, '地震で柱の鉄筋が切れる', 600, 'weld') };
  }
  function shiftItem(G, bad) {
    const d = 25, v = bad ? int(G, 7, 9) : int(G, 1, 5);
    return { art: 'shift', d, v, title: '梁の主筋・ガス圧接の継手', facts: [['鉄筋の径', `${d}mm`], ['中心のずれ', `${v}mm`]], ok: !bad, note: 'weld', why: `中心のずれは径の1/5以下。${d}÷5＝5mm に対して${v}mmです。`, fault: F('quake', `圧接した鉄筋の中心が${v}mmずれていた`, '地震で梁の鉄筋が切れる', 600, 'weld') };
  }
  function lapItem(G, bad) {
    const d = bad ? 35 : pick(G, [13, 16]);
    return { art: 'lap', d, title: bad ? '1階の柱の主筋・継手' : '壁の鉄筋・継手', facts: [['鉄筋の径', `D${d}`], ['つなぎ方', '重ね継手']], ok: !bad, note: 'weld', why: bad ? 'D35以上の太い鉄筋には、原則として重ね継手を使いません。圧接などでつなぎます。' : `D${d}の細い鉄筋なら、重ね継手を使えます。`, fault: F('quake', 'D35の太い鉄筋を重ねただけでつないだ', '地震で柱の継手が壊れる', 700, 'weld') };
  }
  function footItem(G, bad) {
    const v = bad ? int(G, 40, 52) : int(G, 62, 70), all = v + 50;
    return { art: 'foot', v, title: '基礎の底の鉄筋（写真で確認）', facts: [['土から鉄筋まで', `${all}mm`], ['うち捨てコンクリート', '50mm']], ok: !bad, note: 'cover', why: `基礎のかぶりは60mm以上。捨てコンクリートは含めないので、${all}−50＝${v}mmです。`, fault: F('rust', `基礎のかぶりに捨てコンクリートを数えていた（実際は${v}mm）`, '基礎の鉄筋がさびる', 500, 'cover') };
  }
  function truckItem(G, bad, n, hot) {
    const temp = hot ? int(G, 28, 33) : int(G, 14, 23), max = hot ? 90 : 120;
    let slump = 18 + int(G, -4, 4) * 0.5, air = +(4.5 + int(G, -12, 12) / 10).toFixed(1), cl = +(0.05 + rnd(G) * 0.2).toFixed(2), min = int(G, max - 55, max - 6), why = '', cause = '', kind = 'crack', effect = 'ひび割れと強度不足';
    if (bad === 'slump') { const up = rnd(G) < 0.7; slump = up ? pick(G, [21, 21.5, 22]) : pick(G, [14, 14.5, 15]); why = `スランプは18±2.5cm。${slump}cmは範囲の外です。`; cause = `スランプ${slump}cmの生コンを受け入れた`; if (!up) effect = 'すき間（じゃんか）と強度不足'; }
    if (bad === 'air') { air = pick(G, [6.4, 6.8, 7.1]); why = `空気量は4.5±1.5%。${air}%は多すぎます。`; cause = `空気量${air}%の生コンを受け入れた`; }
    if (bad === 'cl') { cl = pick(G, [0.34, 0.38, 0.42]); why = `塩化物量は0.30kg/m³以下。${cl}は多すぎます。`; cause = `塩化物量${cl}の生コンを受け入れた`; kind = 'rust'; effect = '塩分で鉄筋がさびる'; }
    if (bad === 'time') { min = max + int(G, 8, 28); why = `外気温${temp}℃なら${max}分以内。${min}分では間に合いません。`; cause = `練り混ぜから${min}分たった生コンを打った`; effect = '固まりはじめて一体にならない'; }
    const t0 = 540 + n * 35, hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    if (!bad) why = 'すべて基準の中です。';
    return { art: 'truck', n: n + 1, slump, title: `生コン車 ${n + 1}台目`, facts: [['練り混ぜた時刻', hm(t0)], ['打ち終わる見込み', hm(t0 + min)], ['外気温', `${temp}℃`], ['スランプ', `${slump}cm`], ['空気量', `${air}%`], ['塩化物量', `${cl}kg/m³`]], ok: !bad, note: bad === 'time' || hot ? 'time' : 'concrete', why, fault: F(kind, cause, effect, 450, bad === 'time' ? 'time' : 'concrete') };
  }
  function roofItem(G, bad, type) {
    if (type === 'way') return { art: 'roof', v: 110, wrong: bad, title: 'ルーフィングの重ねの向き', facts: [['水が流れる向き', '左から右'], ['上になっているシート', bad ? '水下（右）側' : '水上（左）側']], ok: !bad, note: 'roof', why: '水下側のシートを下に敷き、水上側を上に重ねます。逆だと、継ぎ目に水が入ります。', fault: F('leak', '屋上シートの重ねが逆向きだった', '継ぎ目から雨漏り', 550, 'roof') };
    if (type === 'corner') return { art: 'corner', bad, title: '立上りの入隅（いりずみ）', facts: [['下地の増張り', bad ? 'なし' : '幅300mm']], ok: !bad, note: 'roof', why: '力が集まる入隅は、幅300mm以上のシートを先に増張りします。', fault: F('leak', '屋上のすみに増張りがなかった', 'すみが切れて雨漏り', 550, 'roof') };
    const v = bad ? int(G, 6, 8) * 10 + 5 : int(G, 10, 12) * 10;
    return { art: 'roof', v, title: 'ルーフィングの重ね幅', facts: [['重ね幅', `${v}mm`]], ok: !bad, note: 'roof', why: `アスファルトルーフィングの重ねは、幅方向も長手方向も100mm以上。${v}mmです。`, fault: F('leak', `屋上シートの重ねが${v}mmしかなかった`, '継ぎ目から雨漏り', 550, 'roof') };
  }
  function drainItem(G, bad, type) {
    if (type === 'test') { const v = bad ? pick(G, [10, 15, 20]) : pick(G, [30, 35, 40]); return { art: 'test', v, title: '排水管の満水試験', facts: [['水を張っていた時間', `${v}分`], ['水漏れ', 'なし']], ok: !bad, note: 'drain', why: `満水試験は最低30分、水位を保ちます。${v}分です。`, fault: F('drain', `満水試験を${v}分で切り上げた`, '壁の中で水漏れ', 500, 'drain') }; }
    const [d, r] = pick(G, [[50, 50], [75, 100], [100, 100]]), len = pick(G, [2, 3, 4]), need = len * 1000 / r, v = bad ? Math.round(need * pick(G, [0.4, 0.5, 0.6])) : Math.round(need * pick(G, [1, 1.2, 1.3]));
    return { art: 'drain', v, need, title: `床下の排水管（呼び径${d}）`, facts: [['横の長さ', `${len}m`], ['両端の高さの差', `${v}mm`]], ok: v >= need, note: 'drain', why: `呼び径${d}の勾配は1/${r}以上。${len * 1000}÷${r}＝${need}mm 必要で、実際は${v}mmです。`, fault: F('drain', `呼び径${d}の排水管の傾きが足りなかった`, '排水が流れず詰まる', 400, 'drain') };
  }
  const BATCH = {
    rebar: { title: '配筋検査', step: 2, yes: '合格', no: '手直し', notes: ['cover', 'weld'], fix: '手直し1か所 40万円', intro: 'コンクリートを打てば、二度と見えなくなる。図面と基準に照らして1つずつ見ろ。' },
    trucks: { title: '生コンの受入検査', step: 2, yes: '受け入れる', no: '返す', notes: ['concrete', 'time'], fix: '1台返すと 20万円', intro: '伝票と試験の値を見て、使える生コンか判断しろ。時刻は引き算だ。' },
    hot: { title: '真夏の受入検査（4階）', step: 2, yes: '受け入れる', no: '返す', notes: ['time', 'concrete'], fix: '1台返すと 20万円', intro: '今日は暑いぞ。生コンが固まるのも早い。時間の基準が、涼しい日とは違う。' },
    roof: { title: '屋上防水の検査', step: 3, yes: '合格', no: '手直し', notes: ['roof'], fix: '手直し1か所 40万円', intro: '水は、いちばん弱い継ぎ目から入る。' },
    drain: { title: '排水管の検査', step: 3, yes: '合格', no: '手直し', notes: ['drain'], fix: '手直し1か所 40万円', intro: '壁と床でふさぐ前に、傾きと水漏れを確かめるぞ。' },
  };
  function makeBatch(G, k) {
    let items;
    if (k === 'rebar') {
      const c = shuffle(G, COVER), b = shuffle(G, [true, true, false, false, rnd(G) < 0.4]);
      items = shuffle(G, [coverItem(G, b[0], c[0]), coverItem(G, !b[0] && b[1], c[1]), footItem(G, b[2]), weldItem(G, b[3]), pick(G, [shiftItem, lapItem])(G, b[4] || (!b[2] && !b[3]))]);
    } else if (k === 'trucks') items = shuffle(G, [null, pick(G, ['slump', 'time']), pick(G, ['air', 'cl']), null]).map((b, n) => truckItem(G, b, n, false));
    else if (k === 'hot') items = shuffle(G, [null, 'time', pick(G, ['slump', null])]).map((b, n) => truckItem(G, b, n, true));
    else if (k === 'roof') { const b = shuffle(G, [true, false, rnd(G) < 0.4]); items = shuffle(G, [roofItem(G, b[0]), roofItem(G, b[1], 'way'), roofItem(G, b[2], 'corner')]); }
    else { const b = shuffle(G, [true, false, rnd(G) < 0.4]); items = shuffle(G, [drainItem(G, b[0]), drainItem(G, b[1]), drainItem(G, b[2], 'test')]); }
    BATCH[k].notes.forEach((n) => learn(G, n));
    G.batch = { k, items, i: 0, ans: [], round: 1 };
  }
  const judge = (G, pass) => { G.batch.ans[G.batch.i] = pass; G.batch.i++; };
  const missed = (G) => G.batch.items.filter((x, i) => !x.ok && G.batch.ans[i]).length;
  // 見習いは、見落としがあると1日かけて見直せる（1回だけ）
  function closeBatch(G) {
    const B = G.batch, truck = B.k === 'trucks' || B.k === 'hot', bad = [];
    let fixed = 0;
    B.items.forEach((x, i) => {
      const pass = B.ans[i], right = pass === x.ok;
      if (!pass) { G.money -= truck ? COST.truck : x.ok ? COST.falseFix : COST.fix; fixed++; }
      if (pass && !x.ok) G.faults.push(Object.assign({ floor: B.k === 'hot' ? 3 : B.k === 'roof' ? FLOORS - 1 : B.k === 'drain' ? 1 : 0 }, x.fault));
      if (!right) bad.push(x);
      mark(G, right, B.k, { q: x.title, a: x.why + (x.ok ? ' 合格でした。' : ''), note: x.note, over: x.ok });
    });
    if (fixed && !truck) G.day += 1;
    G.batch = null;
    return { fixed, wrongReject: bad.filter((x) => x.ok) };
  }

  // ---- 打込みの日 ----
  function makeForecast(G) { G.forecast = [pick(G, [60, 70, 80]), pick(G, [40, 60, 70]), pick(G, [10, 20, 40]), pick(G, [10, 20])]; if (rnd(G) < 0.35) G.forecast[0] = 20; }
  function pourOn(G, wait) {
    const p = G.forecast[wait], rain = rnd(G) * 100 < p; G.day += wait; learn(G, 'rain');
    mark(G, p < 50, 'rain', { q: `雨の確率${p}%の日の打込み`, a: '品質に影響する雨が予想され、適切な養生ができないときは、打込みを行いません。', note: 'rain' });
    // 晴れの見込みで降られたときは、用意したシートの養生で防げる（正しい判断は罰しない）
    if (rain && p >= 50) G.faults.push(Object.assign({ floor: 0 }, F('crack', '雨の中でコンクリートを打った', '水が混ざって弱くなり、ひび割れる', 500, 'rain')));
    G.forecast = null; return rain ? (p >= 50 ? 'bad' : 'safe') : '';
  }

  // ---- 型枠を外す。設計基準強度 Fc=24 ----
  const FC = 24;
  function makeStrip(G) {
    const s = pick(G, [[7.5, 3], [16, 6], [21.5, 9]]);
    G.strip = { strength: s[0], age: s[1], pick: [] }; learn(G, 'form');
  }
  const STRIP = [
    { id: 'side', name: '柱・壁・梁の横のせき板', ok: (s) => s >= 5, rule: '5N/mm²以上' },
    { id: 'slab', name: '床の下の支柱', ok: (s) => s >= FC * 0.85, rule: 'Fcの85%以上（20.4）' },
    { id: 'beam', name: '梁の下の支柱', ok: (s) => s >= FC, rule: 'Fcの100%以上（24）' },
  ];
  function doStrip(G) {
    const s = G.strip; const res = STRIP.map((x) => ({ x, off: s.pick.includes(x.id), can: x.ok(s.strength) }));
    res.forEach(({ x, off, can }) => {
      mark(G, off === can, 'strip', { q: `${x.name}を${off ? '外す' : '残す'}`, a: `必要な強さは${x.rule}。供試体は${s.strength}N/mm²なので、${can ? '外せました' : 'まだ外せません'}。`, note: 'form' });
      if (off && !can) G.faults.push(Object.assign({ floor: 0 }, F('crack', `強さが足りないうちに${x.name}を外した`, x.id === 'beam' ? '梁がたわんでひび割れる' : '床がたわんでひび割れる', 550, 'form')));
      if (!off && can) G.day += 1;
    });
    G.day += 4;
    return res;
  }

  // ---- タイルの打診 ----
  const TILE = { w: 7, h: 4 };
  function makeTiles(G) { G.tiles = { bad: shuffle(G, Array.from({ length: TILE.w * TILE.h }, (_, i) => i)).slice(0, int(G, 3, 5)), heard: [], mark: [] }; learn(G, 'tile'); }
  function closeTiles(G) {
    const t = G.tiles, miss = t.bad.filter((x) => !t.mark.includes(x)).length, over = t.mark.filter((x) => !t.bad.includes(x)).length, all = t.heard.length === TILE.w * TILE.h;
    G.money -= t.mark.length * 15;
    if (miss) G.faults.push(F('tile', `タイルの浮き${miss}枚を見逃した`, '外壁からタイルが落ちる', 300 + 150 * miss, 'tile'));
    mark(G, !miss && !over, 'tiles', { q: 'タイルの打診', a: miss ? `浮きを${miss}枚見逃しました。${all ? '' : 'たたいていないタイルが残っていました。'}` : `浮いていないタイルを${over}枚張り直しました。`, note: 'tile' });
    return { miss, over, all };
  }

  // ---- 完成後 ----
  function handover(G) {
    const by = (k) => G.faults.filter((f) => f.kind === k), fut = [{ kind: 'move', year: 1, debts: [] }];
    const add = (kind, year, extra) => { const d = by(kind); if (d.length) fut.push(Object.assign({ kind, year, debts: d }, extra)); };
    add('leak', 3); add('drain', 4);
    const s = by('settle'); if (s.length) { const t = s.reduce((a, f) => a + (f.at - 1.5) * f.size, 0); add('settle', 5, { tilt: Math.max(-3.2, Math.min(3.2, t * 0.55)) || 0.7 }); }
    add('crack', 7); add('tile', 9); add('rust', 10);
    // 地震は必ず来る。鉄筋の継手と、弱いコンクリートがここで効く
    const q = by('quake'), weak = by('crack').length, sum = q.length * 1.2 + weak * 0.6 + (s.length ? 0.6 : 0);
    const debts = q.slice(); if (weak >= 2 || (weak && q.length)) debts.push(F('quake', '弱ったコンクリートが揺れに耐えられなかった', '柱と壁が大きくひび割れる', 500, 'concrete'));
    const crushed = sum >= 4; if (crushed) debts.push(F('quake', '1階に弱点が重なっていた', '1階がつぶれる', 3000, 'cover'));
    fut.push({ kind: 'quake', year: 12, name: '震度6強', debts, power: Math.min(1, 0.35 + sum * 0.18), grade: crushed ? 3 : sum >= 1.8 ? 2 : sum > 0 ? 1 : 0 });
    G.future = fut;
  }
  function settle(G) {
    const late = Math.max(0, G.day - DEADLINE), early = Math.max(0, DEADLINE - G.day), debts = G.future.flatMap((f) => f.debts), owed = debts.reduce((a, d) => a + d.cost, 0);
    const rows = [{ k: 'はじめのもうけ見込み', v: START }, { k: '工事中の手直し・やり直しなど', v: G.money - START }];
    if (late) rows.push({ k: `工期の遅れ ${late}日`, v: -late * LATE });
    if (early) rows.push({ k: `工期の短縮 ${early}日`, v: early * EARLY });
    const total = rows.reduce((a, r) => a + r.v, 0) - owed, all = G.score.ok + G.score.ng, rate = Math.round(G.score.ok / all * 100), crushed = G.future.at(-1).grade === 3;
    const rank = crushed ? '不可' : total >= 4500 ? '優' : total >= 3400 ? '良' : total >= 1500 ? '可' : '不可';
    return { rows, debts, owed, total, rate, rank, crushed, late, early };
  }
  const yen = (n) => { const v = Math.abs(Math.round(n)), o = Math.floor(v / 10000), m = v % 10000; return (n < 0 ? '−' : '') + (o ? `${o}億` : '') + (m || !o ? m.toLocaleString('ja-JP') + '万' : '') + '円'; };

  // ---- 現場ノート。from は出どころ ----
  const SPEC = '公共建築工事標準仕様書（令和7年版）';
  const NOTES = {
    nvalue: { t: '標準貫入試験とN値', b: '63.5kgのおもりを76cmの高さから落とし、試験用の筒を地面に30cm打ち込むのに必要な回数がN値です。大きいほど硬い地盤です。重い建物を支える「支持層」は、硬さだけでなく、厚く続いているかも見ます。調べるのは設計の段階です。', r: ['N値＝30cm打ち込む回数', '硬い層が薄いときは要注意'], from: '大田区「地盤資料の見方」（JIS A 1219）' },
    kakunin: { t: '建築確認', b: '建物の計画が法律に合っているか、工事の前に確認を受けます。確認済証を受け取るまで、工事を始められません。', from: '建築基準法 第6条' },
    nawa: { t: '縄張り・遣方', b: '縄張りは、敷地に縄を張って建物の位置を示すこと。遣方は、建物のすみに杭と板を設けて、正確な位置と水平の基準を示すことです。高さの基準になる点をベンチマークといいます。', from: `${SPEC} 2章2節` },
    yamadome: { t: '山留めと根切り', b: '地面を掘ることを根切り、まわりの土が崩れないように支える壁を山留めといいます。根切りの底は、地盤を乱さないように掘ります。', from: `${SPEC} 3章` },
    pile: { t: '杭と支持層の確認', b: '杭は硬い支持層まで届いて、はじめて建物を支えます。ボーリングの間の深さは推定なので、すべての杭で、出てきた土を見て支持層に届いたことを確認します。', r: ['全部の杭で支持層を確認する', '図面の深さより、出てきた土'], from: `${SPEC} 4.5.5` },
    slime: { t: '場所打ちコンクリート杭', b: '穴を掘り、底にたまった泥（スライム）を取り除き、鉄筋かごを入れ、トレミー管でコンクリートを底から打ち上げます。打込み中は、トレミー管の先をコンクリートの中に2m以上入れておきます。', from: `${SPEC} 4.5.5` },
    kuitou: { t: '杭頭の処理', b: '杭の上のほうは泥が混ざって弱いので、余分に高く打っておき、14日ほどたってから平らにはつり取ります。', from: `${SPEC} 4.5.7` },
    sute: { t: '捨てコンクリート', b: '根切りの底に薄く打つコンクリートです。建物を支えるためではなく、基礎の位置の線を描き、鉄筋や型枠を正しく置くための平らな面をつくります。厚さは、特に指定がなければ50mmです。', from: `${SPEC} 4.6.4` },
    sumi: { t: '墨出し', b: '柱や壁の位置、高さの基準を、床や壁に線で描く作業です。すべての工事が、この線を頼りに進みます。', from: '一般的な施工手順' },
    cover: { t: 'かぶり厚さ', b: '鉄筋の表面から、コンクリートの表面までの最短の距離です。コンクリートが鉄筋をさびと火から守ります。足りないと鉄筋がさびてふくらみ、コンクリートを割ります。', r: ['床・耐力壁以外の壁（屋内・仕上げあり）20mm', '柱・梁・耐力壁（屋内）30mm', '柱・梁（屋外・仕上げなし）40mm', '基礎 60mm（捨てコンは含めない）'], from: `建築基準法施行令 第79条、${SPEC} 表5.3.6` },
    weld: { t: '鉄筋の継手', b: '鉄筋をつなぐ部分を継手といいます。太い柱の鉄筋は、端を熱して押し付けるガス圧接などでつなぎます。圧接の見た目の検査は、すべての箇所で行います。', r: ['ふくらみの直径 径の1.4倍以上', '中心のずれ 径の1/5以下', 'D35以上は、原則 重ね継手にしない'], from: `${SPEC} 5.3.4・5.4.4` },
    denkan: { t: 'コンクリートに埋める電線管', b: '壁や床の中を通る電線の管は、コンクリートを打つ前に入れておきます。壁では、鉄筋が終わってから型枠を閉じるまでの間が出番です。', from: '日本建設業連合会の設備施工資料' },
    form: { t: '型枠と支柱の存置期間', b: 'コンクリートに直接ふれる板がせき板、下から支えるのが支柱です。十分な強さになるまで外せません。床や梁の下は、重さを受けるので長く残します。強さは、同じコンクリートでつくった供試体で確かめます。支柱は、あわせて構造計算で安全を確かめます。', r: ['柱・壁・梁側のせき板 5N/mm²以上', '床下の支柱 Fcの85%以上（または12N/mm²以上）', '梁下の支柱 Fc以上'], from: `${SPEC} 6.8.4` },
    chukan: { t: '中間検査', b: '3階建て以上の共同住宅は、2階の床と梁の配筋が終わったら、中間検査を受けます。合格証を受けるまで、その鉄筋をコンクリートで覆うことはできません。', from: '建築基準法 第7条の3、同施行令 第11条・第12条' },
    concrete: { t: '生コンの受入検査', b: 'スランプは、コンクリートのやわらかさです。型から抜いて、何cm下がったかを測ります。水を足すとやわらかくなりますが、弱くなるので禁止です。', r: ['スランプ 18cmなら ±2.5cm', '空気量 4.5% ±1.5%', '塩化物量 0.30kg/m³以下'], from: `${SPEC} 6.5節` },
    time: { t: '練り混ぜから打ち終わるまで', b: '生コンは、練り混ぜた時から固まりはじめます。暑い日ほど早いので、制限時間も短くなります。', r: ['外気温25℃以下 120分以内', '25℃を超える 90分以内'], from: `${SPEC} 6.6.2` },
    rain: { t: '雨の日の打込み', b: '品質に悪い影響が出そうな雨が予想されるときは、適切な養生をします。それができないなら、打込みは行いません。', from: `${SPEC} 6.6.3` },
    roof: { t: '屋上の防水', b: 'アスファルトルーフィングというシートを重ねて張ります。水が流れていく低い側（水下）を先に張り、高い側を上に重ねます。', r: ['重ね幅 100mm以上', '水下側のシートを下にする', '入隅は幅300mm以上を増張り'], from: `${SPEC} 9.2節` },
    sash: { t: 'サッシと断熱', b: '窓枠を取り付けて、まわりのすき間をモルタルで埋めます。そのあと外壁の内側に断熱材を施工します。断熱が途切れた所は結露します。', from: '一般的な施工手順' },
    drain: { t: '排水管の勾配と試験', b: '排水は、重力だけで流れます。細い管ほど、急な傾きが必要です。壁や床でふさぐ前に満水試験を、便器などを付けたあとに通水試験をします。', r: ['呼び径65以下 1/50以上', '呼び径75・100 1/100以上', '満水試験 30分以上'], from: `${SPEC}（機械設備工事編）2章` },
    tile: { t: 'タイルの打診', b: '張り終えたタイルを棒でたたき、音で浮きを見つけます。浮いた所は、軽く高い音がします。外壁は全面をたたくので、足場を外す前に行います。', r: ['屋外は全面をたたく', '「カラ」と高い音は浮き'], from: `${SPEC} 11.1.7` },
    board: { t: '内装の順番', b: '下地の軽量鉄骨を立て、中に配線を通し、せっこうボードを張り、壁紙や床を仕上げます。奥から手前へ、かくれる物から先に進めます。', from: '一般的な施工手順' },
    kanryo: { t: '完了検査と検査済証', b: '工事が完了したら、4日以内に完了検査を申請します。合格すると検査済証が出ます。共同住宅などは、原則としてそれまで使えません。', from: '建築基準法 第7条・第7条の6' },
    network: { t: '工程と並行作業', b: '同時に進められる作業を重ねると、工期が縮みます。全体の長さを決めている一続きの作業をクリティカルパスといい、そこが遅れると全体が遅れます。', from: '建築士試験でも「ネットワーク工程表」として出題' },
  };

  root.Logic = { START, DEADLINE, FLOORS, LATE, COST, TASKS, PHASE, BATCH, STRIP, FC, TILE, NOTES, tasksOf, left, plan, carry, rnd, shuffle, learn, newGame, answerLog, pileSoil, dig, stopPile, makeBatch, judge, missed, closeBatch, makeForecast, pourOn, makeStrip, doStrip, makeTiles, closeTiles, handover, settle, yen };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
