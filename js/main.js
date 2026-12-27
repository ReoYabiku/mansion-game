// 画面の流れとボタン。工程と基準は logic.js、絵は scene.js と art.js に任せる
{
  const L = Logic, $ = (id) => document.getElementById(id), panel = $('panel'), yen = L.yen, SAVE = 'yuremasu-kantoku';
  let G = null, view = {}, busy = 0, picks = [];
  const best = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch (e) { return {}; } };

  // ---- 部品 ----
  function face(mood) {
    const mouth = { ok: 'M24 47q7 5 14 0', worry: 'M25 49q6-5 12 0', shock: 'M28 45h6v6h-6z', happy: 'M23 45q8 10 16 0z' }[mood];
    return `<svg viewBox="0 0 62 62" aria-hidden="true"><path d="M8 62q2-12 23-12t23 12z" fill="#2f7f93"/><path d="M24 62l7-9 7 9z" fill="#fff"/><path d="M14 28h34v11q0 15-17 15T14 39z" fill="#eebf93"/><path d="M39 28h9v11q0 13-13 15q6-8 4-26" fill="#d9a173"/>
      <path d="M8 28q0-22 23-22t23 22z" fill="#ffd02e"/><path d="M36 7q18 3 18 21H43q1-13-7-21" fill="#e0ab09"/><rect x="28" y="4" width="6" height="22" rx="3" fill="#fff3b8"/><rect x="5" y="26" width="52" height="5" rx="2.5" fill="#e0ab09"/><rect x="28" y="15" width="6" height="7" fill="#1f7a4d"/>
      <circle cx="24" cy="37" r="2.4" fill="#22201c"/><circle cx="38" cy="37" r="2.4" fill="#22201c"/>${mood === 'worry' || mood === 'shock' ? '<path d="M19 34l7-2M43 34l-7-2" stroke="#22201c" stroke-width="2"/><path d="M50 34q4 6 0 8q-4-2 0-8" fill="#6fc0dc"/>' : ''}
      <path d="M22 44q4-4 9-1q5-3 9 1" stroke="#4a3426" stroke-width="3" fill="none" stroke-linecap="round"/><path d="${mouth}" fill="${mood === 'happy' || mood === 'shock' ? '#7d2b20' : 'none'}" stroke="#7d2b20" stroke-width="2"/></svg>`;
  }
  const gen = (text, mood = 'ok') => `<div class="gen">${face(mood)}<p>${text}</p></div>`;
  const sky = (p) => `<svg viewBox="0 0 32 28" aria-hidden="true">${p <= 20 ? '<circle cx="16" cy="14" r="8" fill="#f39a1f"/><path d="M16 1v3M16 24v3M3 14h3M26 14h3M7 5l2 2M23 21l2 2M25 5l-2 2M9 21l-2 2" stroke="#f39a1f" stroke-width="2.4" stroke-linecap="round"/>'
    : `${p === 40 ? '<circle cx="21" cy="9" r="6" fill="#f39a1f"/>' : ''}<path d="M7 20a5 5 0 0 1 0-10a7 7 0 0 1 13-2a6 6 0 0 1 5 12z" fill="${p >= 60 ? '#7d8b93' : '#aab6bb'}"/>${p >= 60 ? '<path d="M10 22l-1 4M16 22l-1 4M22 22l-1 4" stroke="#1b5fa8" stroke-width="2.4" stroke-linecap="round"/>' : ''}`}</svg>`;
  const say = (t) => { $('live').textContent = t; };
  function float(text, cls) { const b = document.createElement('b'); b.textContent = text; b.className = cls || ''; b.style.top = $('floats').children.length * 32 + 'px'; $('floats').append(b); setTimeout(() => b.remove(), 1500); }
  function change(fn) {
    const a = G.money, d = G.day, r = fn();
    if (G.money !== a) float(`${G.money < a ? '−' : '＋'}${yen(Math.abs(G.money - a))}`, G.money > a ? 'good' : '');
    if (G.day !== d) float(`${G.day - d}日`, 'day');
    hud(); return r;
  }
  function show(html, handlers = {}) {
    panel.inert = false; panel.innerHTML = html; $('board').scrollTop = 0;
    for (const [sel, fn] of Object.entries(handlers)) panel.querySelectorAll(sel).forEach((e) => e.addEventListener('click', () => fn(e)));
  }
  function banner(text, alert) { const b = $('banner'); b.hidden = !text; b.textContent = text || ''; b.className = alert ? 'alert' : ''; }
  function later(ms, fn) { const id = ++busy; panel.inert = true; setTimeout(() => { if (id === busy) fn(); }, ms); }
  const next = (label) => `<button type="button" class="go" id="next">${label}</button>`;
  // 知らせを1つ見せて、押したら次へ
  function tell(title, text, mood, then, extra = '', label = 'つづける') { show(`<h2>${title}</h2>${gen(text, mood)}${extra}${next(label)}`, { '#next': () => { Sound.tap(); then(); } }); panel.querySelector('#next').focus({ preventScroll: true }); }

  function hud() {
    const d = L.DEADLINE - G.day;
    $('money').textContent = yen(G.money).replace('円', ''); $('days').textContent = d >= 0 ? `あと${d}日` : `${-d}日遅れ`;
    $('moneyBar').style.width = Math.max(0, G.money / L.START * 100) + '%'; $('daysBar').style.width = Math.max(0, d / L.DEADLINE * 100) + '%';
    $('money').parentNode.classList.toggle('bad', G.money < 1500); $('days').parentNode.classList.toggle('bad', d < 0);
    const at = G.future ? 3 : { ground: 0, frame: 1, up: 1, finish: 2 }[G.phase];
    [...$('steps').children].forEach((li, i) => { li.className = i === at ? 'now' : i < at ? 'done' : ''; if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  }

  // ---- 現場ノート（基準と用語） ----
  const noteCard = (id) => { const n = L.NOTES[id]; return `<article><h3>${n.t}</h3><p>${n.b}</p>${n.r ? `<ul>${n.r.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}<small>出どころ：${n.from}</small></article>`; };
  function openNote(ids, title) {
    $('noteBody').innerHTML = `<h2>${title}</h2>` + (ids.length ? ids.map(noteCard).join('') : '<p>まだ何も書かれていません。工事を進めると、用語と基準が増えていきます。</p>');
    $('note').showModal(); $('note').scrollTop = 0;
  }

  // ---- 流れ ----
  const SCREENS = { title, log, order: () => order(G.phase), proc: () => order('proc'), piles, rebar: () => batch('rebar'), trucks: () => batch('trucks'), hot: () => batch('hot'), roof: () => batch('roof'), drain: () => batch('drain'), forecast, strip, upper, tiles, years, result };
  const WORK = ['rebar', 'trucks', 'hot', 'roof', 'drain', 'tiles', 'order', 'proc', 'result'];
  function go(screen) {
    G.screen = screen; busy++; panel.inert = false; banner('');
    document.body.classList.toggle('title', screen === 'title'); document.body.classList.toggle('work', WORK.includes(screen));
    if (screen !== 'title') hud();
    SCREENS[screen]();
  }
  function advance() {
    if (G.queue.length) return go(G.queue.shift());
    if (G.phase !== 'up' && L.left(G, G.phase).length) return go('order');
    if (G.phase === 'ground') { G.phase = 'frame'; return go('order'); }
    if (G.phase === 'frame') { G.phase = 'up'; return go('strip'); }
    if (G.phase === 'up') { if (G.floors < L.FLOORS) return go('upper'); G.phase = 'finish'; return go('order'); }
    L.handover(G); G.step = 0; go('years');
  }

  function title() {
    view = {}; Scene.draw(G);
    const b = best(), rec = (m) => (b[m] ? `<span><em>最高評価 ${b[m].rank}　${yen(b[m].total)}・正答率${b[m].rate}%</em></span>` : '');
    show(`<h2>現場監督になって、<br>5階建てマンションを建てる。</h2>
      ${gen('監督のゲンだ。今日からお前が現場を仕切れ。順番は本物、基準も本物。見逃した不具合は、完成したあとに返ってくるぞ。')}
      <div class="opts"><button type="button" class="opt job" data-m="novice"><b>見習い</b><i>はじめての人向け</i><strong>基準を見ながら検査する</strong><span>見落としたときに1回だけ見直せます。</span>${rec('novice')}</button>
      <button type="button" class="opt job" data-m="pro"><b>一人前</b><i>おさらい向け</i><strong>基準を思い出して検査する</strong><span>基準を見るたびに ${yen(L.COST.peek)}かかります。見直しはできません。</span>${rec('pro')}</button></div>
      <p class="dim">鉄筋コンクリート造の共同住宅を建てる工程です。順番や基準の数値は、国の仕様書と建築基準法にもとづいています。金額と日数はゲーム用に縮めています。</p>`,
      { '[data-m]': (e) => { Sound.ok(); start(e.dataset.m); } });
  }
  function start(mode) { G = L.newGame(mode, (Math.random() * 2 ** 31) | 0); view = {}; picks = []; go('log'); }

  // 着工前：柱状図を読む
  function log(msg) {
    if (G.logIdx > 2) return go('order');
    Scene.draw(G);
    const g = G.logs[G.logIdx], n = 'ABC'[G.logIdx];
    show(`<h2>着工前　柱状図${n}を読む</h2>
      ${gen(msg || (G.logIdx ? '次の図だ。棒の長さだけでなく、硬い層が<b>下まで続いているか</b>も見ろ。' : '設計のときに、専門の業者が地面を3か所調べてある。<b>右にのびる棒がN値</b>、つまり地面の硬さだ。建物を支えられる層は、どこから始まる？'))}
      <div class="opts row3">${g.opts.map((d, i) => `<button type="button" class="opt" data-d="${d}"><b>${'アイウ'[i]}</b><span>${d}mから下</span></button>`).join('')}</div>
      <p class="dim">N値は、63.5kgのおもりを76cmの高さから落として、筒を30cm打ち込むのに必要な回数です。大きいほど硬い地盤です。</p>`,
      { '[data-d]': (b) => {
        const d = +b.dataset.d, thin = d === g.thin, ok = change(() => L.answerLog(G, d)); ok ? Sound.ok() : Sound.bad(); G.logIdx++;
        const t = ok ? `そうだ。支持層は深さ${g.deep}m から。硬い礫の層が、下まで厚く続いている。` : `ちがう。支持層は深さ${g.deep}m だ。${thin ? `${d}mの硬い層は薄い。すぐ下がまた軟らかいから、杭を乗せると突き抜けるおそれがある。` : 'そこはまだN値が小さい。重い建物は支えられん。'}`;
        say(t); Scene.draw(G); tell(`柱状図${n}`, t, ok ? 'happy' : 'worry', () => (G.logIdx > 2 ? advance() : log()));
      } });
  }

  // 段取り：次の作業を選ぶ
  function order(phase, msg, mood) {
    const p = L.PHASE[phase], left = L.shuffle({ seed: G.done.length * 97 + 11 }, L.left(G, phase)), max = phase === 'proc' ? 1 : 2, done = L.tasksOf(phase).length - left.length;
    picks = picks.filter((k) => left.includes(k));
    Scene.draw(G, { view });
    show(`<h2>${p.title}</h2>${gen(msg || p.intro, mood)}
      <h3>次に進める作業を選ぶ（${max > 1 ? '2つまで同時に' : '1つ'}）　${done} / ${done + left.length}</h3>
      <div class="tasks">${left.map((k) => `<button type="button" class="opt" data-k="${k}" aria-pressed="false"><b>${L.TASKS[k].name}</b>${L.TASKS[k].days ? `<span>${L.TASKS[k].days}日</span>` : ''}</button>`).join('')}</div>
      ${next('')}<p class="dim">順番をまちがえると、やり直しで ${yen(L.COST.order)}・${L.COST.orderDays}日。</p>`,
      { '[data-k]': (b) => { const k = b.dataset.k; if (picks.includes(k)) picks = picks.filter((x) => x !== k); else { picks.push(k); if (picks.length > max) picks.shift(); } Sound.tap(); ready(); }, '#next': carry });
    ready();
    function ready() {
      panel.querySelectorAll('[data-k]').forEach((x) => x.setAttribute('aria-pressed', picks.includes(x.dataset.k)));
      const n = panel.querySelector('#next'); n.disabled = !picks.length;
      n.textContent = !picks.length ? '作業を選んでください' : picks.length > 1 ? `2つ同時に進める（${Math.max(...picks.map((k) => L.TASKS[k].days))}日）` : 'この作業を進める';
    }
    function carry() {
      const list = picks.slice(), r = change(() => L.carry(G, list)); picks = [];
      if (!r.ok) {
        Sound.bad(); const h = r.clash ? 'その組合せは危ない' : `「${L.TASKS[r.bad].name}」は、まだ早い`, t = r.why + (r.both ? '　この2つは同時にはできません。' : '');
        say(h + '。' + t); return tell(h, t, 'shock', () => order(phase), `<div class="debt"><span>やり直しと手待ち</span><em>${yen(L.COST.order)}・${L.COST.orderDays}日</em></div>`, '段取りを組み直す');
      }
      Sound.pile(); const names = list.map((k) => L.TASKS[k].name).join('」と「'), learnt = L.NOTES[L.TASKS[list[0]].note];
      say(`「${names}」が終わりました`); Scene.draw(G, { view });
      if (phase !== 'proc' && G.queue.length) return advance();
      if (!L.left(G, phase).length) return tell(phase === 'finish' ? '引き渡し' : `${p.title}：完了`, { ground: '基礎ができた。山留めの外側を埋め戻せば、もう地面の下は見えない。ここからが、目に見える工事だ。', proc: '泥を取り、かごを入れ、底からコンクリートを打ち上げた。これが場所打ちコンクリート杭だ。', frame: '1階の柱・壁と、2階の床まで一体でできた。', finish: '検査済証を受け取り、鍵を渡した。よくやった。……さて、ここからは建物が答えを出す。' }[phase], 'happy', advance);
      order(phase, `<b>${names.replace('」と「', '、')}</b>が終わった。<br><b>${learnt.t}</b>：${learnt.b.split('。')[0]}。`, 'happy');
    }
  }

  // 杭：出てきた土を見て、支持層かどうか判断する
  function piles(msg, mood) {
    if (G.pileIdx > 3) return tell('4本とも掘り終えた', '見えない所ほど、記録が大事だ。杭ごとに深さと土を写真で残しておけ。', 'ok', advance);
    const p = G.piles[G.pileIdx], [soil, sign] = L.pileSoil(p), deeper = p.now - p.plan;
    Scene.draw(G);
    show(`<h2>${G.pileIdx + 1}番の杭　支持層に届いた？</h2>
      ${gen(msg || (G.pileIdx ? '次の杭だ。となりと同じ深さとは限らんぞ。' : '白い点線が図面の深さ。ただし、ボーリングの間は<b>推定</b>だ。機械が上げてきた土を見て判断しろ。'), mood)}
      <div class="soil"><i class="${soil === '礫' ? 'gravel' : 'sand'}"></i><div><b>上がってきた土：${soil}</b><span>${sign}</span></div></div>
      <div class="tally"><b>いま ${p.now}m</b><span>図面 ${p.plan}m${deeper > 0 ? `（${deeper}m超過）` : ''}</span></div>
      <div class="two2"><button type="button" class="opt" id="dig"><b>もう1m掘る</b><span>${yen(L.COST.dig)}</span></button><button type="button" class="opt" id="stop"><b>支持層と判断</b><span>掘削を終える</span></button></div>`,
      { '#dig': () => { change(() => L.dig(G)); Sound.drill(); piles('もう1m掘った。土はどうだ？'); },
        '#stop': () => { const short = p.real - p.now; L.stopPile(G); short > 0 ? Sound.tap() : Sound.ok(); say(`${p.now}メートルで止めました`); piles(short > 0 ? `${p.now}mで記録した。${G.mode === 'novice' ? '……今の土、柱状図の支持層と同じだったか？' : ''}次へ行くぞ。` : short < 0 ? '届いてから掘りすぎだ。だが、足りないよりはいい。次へ行くぞ。' : '礫だ。ちゃんと届いている。次へ行くぞ。', short > 0 && G.mode === 'novice' ? 'worry' : 'ok'); } });
  }

  // 検査：1枚ずつ見て、合格か手直しかを決める
  function batch(k, msg) {
    const D = L.BATCH[k];
    if (!G.batch) L.makeBatch(G, k);
    const B = G.batch, x = B.items[B.i], truck = k === 'trucks' || k === 'hot';
    Scene.draw(G, { view });
    if (!x) return closing();
    const rules = D.notes.flatMap((n) => L.NOTES[n].r), open = G.mode === 'novice' || B.peek;
    show(`<h2>${D.title}　${B.i + 1} / ${B.items.length}</h2>${B.i && !msg ? '' : gen(msg || D.intro)}
      <div class="slip">${Art(x)}<h4>${x.title}</h4><dl class="${x.facts.length > 4 ? 'many' : ''}">${x.facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
      ${open ? `<ul class="rules" aria-label="基準">${rules.map((r) => `<li>${r}</li>`).join('')}</ul>` : `<button type="button" class="sub" id="peek">基準を見る（${yen(L.COST.peek)}）</button>`}
      <div class="stamps"><button type="button" class="yes" id="yes">${D.yes}</button><button type="button" class="no" id="no">${D.no}</button></div>
      <p class="dim">${D.fix}。${truck ? '' : '手直しがあると、まとめて1日かかります。'}</p>`,
      { '#yes': () => stamp(true), '#no': () => stamp(false), '#peek': () => { change(() => { G.money -= L.COST.peek; }); B.peek = true; Sound.tap(); batch(k); } });
    function stamp(ok) { Sound.stamp(0); L.judge(G, ok); batch(k); }
    function closing() {
      const miss = L.missed(G);
      if (miss && G.mode === 'novice' && B.round === 1) return tell('待て、見落としがある', `使ってはいけないものを、${miss}つ通しているぞ。1日かけて見直すか？`, 'worry', () => { change(() => { G.day += L.COST.retry; }); B.round = 2; B.i = 0; B.ans = []; batch(k, '落ち着いて、数字を1つずつ基準とくらべろ。'); }, `<button type="button" class="sub" id="leave">このまま進める</button>`, 'もう一度見直す（1日）') || panel.querySelector('#leave').addEventListener('click', () => { Sound.tap(); done(); });
      done();
    }
    function done() {
      const r = change(() => L.closeBatch(G));
      if (k === 'trucks') { G.floors = 1; Sound.pour(); } if (k === 'hot') { G.floors = 4; Sound.pour(); }
      Scene.draw(G, { view: k === 'trucks' ? { fresh: 0 } : k === 'hot' ? { fresh: 3 } : view });
      const over = r.wrongReject.length, t = over ? `${truck ? '返した' : '手直しさせた'}うち${over}つは、基準の中だった。きびしすぎても、金と時間がむだになる。` : r.fixed ? `${r.fixed}つ${truck ? '返した' : '直させた'}。相手はいやな顔をしたが、それが監督の仕事だ。` : 'すべて通した。記録に判を押すぞ。';
      const why = r.wrongReject.map((y) => `<div class="debt"><b>${y.title}</b><span>${y.why}</span></div>`).join('');
      tell(`${D.title}：終わり`, t + (k === 'rebar' ? '　中間検査の合格証も出た。これでコンクリートを打てる。' : k === 'trucks' ? '　柱と壁から梁へ、最後に床へ。コンクリートを打ち終えた。' : ''), over ? 'worry' : 'ok', advance, why);
    }
  }

  function forecast() {
    if (!G.forecast) L.makeForecast(G);
    Scene.draw(G);
    show(`<h2>いつコンクリートを打つ？</h2>${gen('打込みの日は、天気で決める。雨が混ざると、コンクリートは弱くなる。待てば工期は減る。さあ、どうする？')}
      <div class="week">${G.forecast.map((p, d) => `<button type="button" data-d="${d}" class="${p >= 60 ? 'wet' : ''}" aria-label="${d ? d + '日待つ' : '今日'}、雨の確率${p}%">${d ? d + '日待つ' : '今日'}${sky(p)}<b>${p}%</b></button>`).join('')}</div>
      <p class="dim">品質に影響する雨が予想され、適切な養生ができないときは、打込みを行わないのが基準です。</p>`,
      { '[data-d]': (b) => { const rain = change(() => L.pourOn(G, +b.dataset.d)); if (rain) { const bad = rain === 'bad'; Sound.rain(); Scene.draw(G, { rain: true }); tell('打込みの途中で雨', bad ? '降ってきた！　この雨は、シートで覆いきれない……。水が入ったぞ。残りの生コンも来る。受入検査だ。' : 'ぱらついたが、用意しておいたシートで養生できた。品質に問題なし。さあ、生コンの受入検査だ。', bad ? 'shock' : 'happy', advance); } else { Sound.ok(); tell('いい天気だ', '降らずにすみそうだ。生コン車が来るぞ。受入検査の準備をしろ。', 'happy', advance); } } });
  }

  function strip() {
    if (!G.strip) L.makeStrip(G);
    const s = G.strip; Scene.draw(G);
    show(`<h2>型枠と支柱、どれを外す？</h2>${gen(`打ってから${s.age}日。同じコンクリートでつくった供試体をつぶしてみたら、<b>${s.strength}N/mm²</b>だった。設計基準強度Fcは24だ。`)}
      <div class="opts">${L.STRIP.map((x) => `<button type="button" class="opt" role="checkbox" aria-checked="${s.pick.includes(x.id)}" data-k="${x.id}"><b>${s.pick.includes(x.id) ? '✓ ' : ''}${x.name}を外す</b><span>${G.mode === 'novice' || s.peek ? `必要な強さ ${x.rule}` : '早く外せば、上の階へ使い回せる'}</span></button>`).join('')}</div>
      ${G.mode === 'novice' || s.peek ? '' : `<button type="button" class="sub" id="peek">基準を見る（${yen(L.COST.peek)}）</button>`}
      <p class="dim">外せるものを残すと、1つにつき1日の遅れ。早く外しすぎると、床や梁がたわみます。支柱は、構造計算での安全確認もすんでいるものとします。</p>${next('これで進める')}`,
      { '[data-k]': (b) => { const k = b.dataset.k; s.pick = s.pick.includes(k) ? s.pick.filter((x) => x !== k) : [...s.pick, k]; Sound.tap(); strip(); panel.querySelector(`[data-k="${k}"]`).focus(); }, '#peek': () => { change(() => { G.money -= L.COST.peek; }); s.peek = true; strip(); },
        '#next': () => { const r = change(() => L.doStrip(G)), early = r.filter((x) => x.off && !x.can), late = r.filter((x) => !x.off && x.can); G.stripped = r[1].off; early.length ? Sound.bad() : Sound.ok(); Scene.draw(G);
          tell('養生が終わった', early.length ? `……${early[0].x.name}を外したとき、みしっと音がしたな。まだ早かったんじゃないか？` : late.length ? '安全だが、慎重すぎたな。外せるものを外せば、上の階で使い回せた。' : '外せるものだけを外した。完璧だ。', early.length ? 'shock' : late.length ? 'ok' : 'happy', advance); } });
  }

  // 2階から上は同じ手順のくり返し。4階だけ、真夏の受入検査が入る
  function upper() {
    const to = G.floors < 3 ? 3 : 5;
    Scene.draw(G);
    show(`<h2>${to === 3 ? '2階、3階とのびていく' : '5階まで打ち終える'}</h2>${gen(to === 3 ? '墨出し、配筋、型枠、検査、打込み。1階でやったことを、階の数だけくり返す。' : 'いちばん上まで来た。骨組みができ上がることを、上棟というんだ。', 'happy')}`);
    (function up() {
      if (G.floors >= to) return later(700, () => { G.stripped = true; Scene.draw(G); if (to === 3) go('hot'); else tell('上棟', '骨組みは終わりだ。次は、雨と風を防ぎ、人が住めるようにするぞ。', 'happy', advance); });
      later(650, () => { G.floors++; change(() => { G.day += to === 3 ? 14 : 28; }); Sound.pour(); Scene.draw(G, { view: { fresh: G.floors - 1 } }); up(); });
    })();
  }

  // タイルの打診：たたいて音を聞く
  let mode = 'hit';
  function tiles() {
    if (!G.tiles) { L.makeTiles(G); mode = 'hit'; }
    const t = G.tiles, all = L.TILE.w * L.TILE.h;
    Scene.draw(G, { view });
    show(`<h2>タイルをたたいて調べる</h2>${gen('棒でなでるようにたたけ。<b>「コツ」</b>は良し。軽く高い<b>「カラ」</b>は、裏が浮いている。')}
      <div class="mode" role="group" aria-label="道具"><button type="button" data-m="hit" aria-pressed="${mode === 'hit'}">たたく</button><button type="button" data-m="mark" aria-pressed="${mode === 'mark'}">浮きに印をつける</button></div>
      <div class="wall" id="wall">${Array.from({ length: all }, (_, i) => `<button type="button" data-t="${i}" class="${t.heard.includes(i) ? 'heard' : ''} ${t.mark.includes(i) ? 'mark' : ''}" aria-label="タイル${i + 1}${t.mark.includes(i) ? '、印あり' : ''}"></button>`).join('')}</div>
      <div class="tally"><b id="count"></b><span id="marks"></span></div>${next('打診を終える')}`,
      { '[data-m]': (b) => { mode = b.dataset.m; Sound.tap(); panel.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
        '#next': () => { const r = change(() => L.closeTiles(G)); r.miss ? Sound.tap() : Sound.ok(); G.tiles = null; tell('打診の終わり', r.miss && G.mode === 'novice' ? '印をつけた所は張り直した。……全部たたいたか？　聞き逃しがなければいいが。' : `印をつけた所を張り直した。${r.over ? 'ただ、浮いていないタイルまではがしたな。' : ''}`, r.over || (r.miss && G.mode === 'novice') ? 'worry' : 'ok', advance); } });
    const count = () => { $('count').textContent = `${t.heard.length} / ${all}枚`; $('marks').textContent = `印 ${t.mark.length}枚（1枚の張り直し ${yen(15)}）`; }, wall = $('wall');
    count();
    function touch(i) {
      const e = wall.children[i], bad = t.bad.includes(i);
      if (mode === 'mark') { t.mark = t.mark.includes(i) ? t.mark.filter((x) => x !== i) : [...t.mark, i]; e.classList.toggle('mark'); Sound.tap(); return count(); }
      if (!t.heard.includes(i)) t.heard.push(i);
      Sound.tile(bad); e.textContent = bad ? 'カラ' : 'コツ'; e.classList.add('heard', 'ring'); clearTimeout(e.t); e.t = setTimeout(() => { e.textContent = ''; e.classList.remove('ring'); }, 700); count();
    }
    // 指やマウスでなぞって、続けてたたける
    let last = -1, on = false; const at = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY); return x && x.dataset && x.dataset.t !== undefined ? +x.dataset.t : -1; };
    wall.addEventListener('pointerdown', (e) => { const i = at(e); if (i < 0) return; on = true; last = i; wall.setPointerCapture(e.pointerId); touch(i); });
    wall.addEventListener('pointermove', (e) => { if (!on || mode === 'mark') return; const i = at(e); if (i >= 0 && i !== last) { last = i; touch(i); } });
    for (const n of ['pointerup', 'pointercancel']) wall.addEventListener(n, () => { on = false; });
    wall.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.t) { e.preventDefault(); touch(+e.target.dataset.t); } });
  }

  // ---- 完成後の12年 ----
  const STORY = {
    move: ['1年目　入居がはじまる', '住人が引っ越してきた。みんないい顔だ。ここから12年、見逃しがなければ何も起きない。', 'happy'],
    leak: ['3年目　雨漏り', '5階の住人から「天井がぬれている」と連絡だ。屋上の防水を調べたら、原因が出てきた。', 'worry'],
    drain: ['4年目　流れない排水', '「流し台の水が引かない」。床をはがして、排水管を確かめることになった。', 'worry'],
    settle: ['5年目　ビー玉が転がる', '「床に置いたビー玉が、ひとりでに転がるんです」……杭の記録を、もう一度見直すぞ。', 'shock'],
    crack: ['7年目　ひび割れ', '壁と床にひびが広がっている。コンクリートそのものが、弱かったようだ。', 'worry'],
    tile: ['9年目　落ちたタイル', '朝、外壁のタイルが歩道に落ちていた。だれもいなかったのが、せめてもの救いだ。', 'shock'],
    rust: ['10年目　さびた鉄筋', 'コンクリートがはがれて、茶色くさびた鉄筋が見えている。さびた鉄筋はふくらんで、まわりを割るんだ。', 'worry'],
  };
  function years() {
    const s = G.future[G.step]; if (!s) return go('result');
    const n = L.FLOORS, list = (k) => G.faults.filter((f) => f.kind === k).map((f) => f.floor || 0);
    Object.assign(view, { fresh: undefined, leak: s.kind === 'leak', drain: s.kind === 'drain', rust: s.kind === 'rust', tile: s.kind === 'tile', cracks: s.kind === 'crack' ? list('crack') : null, deep: s.kind === 'settle', big: false });
    if (s.kind === 'settle') view.tilt = s.tilt;
    if (s.kind === 'quake') {
      banner(`${s.year}年目　${s.name}`, true); Scene.draw(G, { sky: 'dusk', view });
      show(`<h2>${s.year}年目　${s.name}の地震</h2>${gen('来たぞ、つかまれ！', 'shock')}`); Sound.quake(0.9);
      const ratios = Array.from({ length: n }, (_, i) => s.power * 1.25 * (1 - i * 0.1));
      return later(400, () => { const id = busy; Scene.quake(G, { S: 1, ratios }, view.tilt, () => {
        if (id !== busy) return;
        if (s.grade) { view.cracks = [0, 1, 2].slice(0, s.grade + 1); view.big = s.grade > 1; } if (s.grade === 3) { view.crushed = 0; view.tilt = (view.tilt || 0) + 2.5; Sound.crash(); } else s.grade ? Sound.bad() : Sound.ok();
        Scene.draw(G, { sky: 'dusk', view });
        told(s, [`${s.year}年目　${s.name}`, ['びくともしない。基準を守るというのは、こういう日のためだ。', '立ってはいる。だが、弱い所に傷が出たな。', '大きく壊れた。住人は無事だが、しばらく住めない。見えない所の手抜きが、ここで出た。', '1階がつぶれた……。住人は避難して無事だった。それだけが救いだ。'][s.grade], ['happy', 'worry', 'shock', 'shock'][s.grade]]);
      }); });
    }
    banner(`${s.year}年目`); Scene.draw(G, { rain: s.kind === 'leak', view });
    if (s.kind === 'leak') Sound.rain(); else if (s.debts.length) Sound.bad(); else Sound.ok();
    told(s, STORY[s.kind]);
  }
  function told(s, [h, t, m]) {
    const sum = s.debts.reduce((a, d) => a + d.cost, 0); if (sum) float(`ツケ ${yen(sum)}`);
    say(h + '。' + t);
    show(`<h2>${h}</h2>${gen(t, m)}${s.debts.map((d) => `<div class="debt"><b>${d.cause}</b><span>${d.effect}</span><em>${yen(d.cost)}</em></div>`).join('')}${next(G.step + 1 < G.future.length ? '時を進める' : '成績を見る')}`, { '#next': () => { Sound.tap(); G.step++; years(); } });
    panel.querySelector('#next').focus({ preventScroll: true });
  }

  function result() {
    const r = L.settle(G), b = best(), old = b[G.mode], isBest = !old || r.total > old.total;
    if (isBest && !G.saved) { b[G.mode] = { total: r.total, rank: r.rank, rate: r.rate }; try { localStorage.setItem(SAVE, JSON.stringify(b)); } catch (e) {} } G.saved = true;
    Scene.draw(G, { sky: 'dusk', view }); Sound.stamp(0.7);
    const line = (k, v, n) => `<dt>${k}${n ? `<small>${n}</small>` : ''}</dt><dd class="${v < 0 ? 'neg' : ''}">${v > 0 ? '＋' : ''}${yen(v)}</dd>`;
    const text = r.crushed ? '1つの見逃しでは、建物は倒れない。いくつも重なったときに倒れるんだ。' : !G.review.length ? '全問正解だ。もう教えることはない。次は試験の本を開いてみろ。' : r.owed === 0 ? '完成後のツケはゼロ。住人が12年、何も知らずに暮らせた。それが監督のいちばんの仕事だ。' : r.owed > 2000 ? 'もうけたつもりが、あとから全部出ていったな。下の復習を読んで、もう一度やってみろ。' : 'いい線だ。まちがえた所だけ、下で確かめておけ。';
    // 同じ基準のまちがいは1つにまとめて復習する
    const groups = []; G.review.forEach((x) => { const g = groups.find((y) => y.note === x.note); g ? g.list.push(x) : groups.push({ note: x.note, list: [x] }); });
    show(`<div class="score"><div><small>判断の正答率</small><b>${r.rate}%</b><span>${G.score.ok + G.score.ng}問中 ${G.score.ok}問</span></div><span class="stamp ${r.rank.length > 1 ? 'two' : ''}">${r.rank}</span></div>
      ${gen(text, r.crushed || r.owed > 2000 ? 'worry' : 'happy')}
      <div class="bill"><h2>精算書</h2><dl>${r.rows.map((x) => line(x.k, x.v)).join('')}<h4>完成後のツケ</h4>${r.debts.length ? r.debts.map((d) => line(d.cause, -d.cost, d.effect)).join('') : '<dt>ありません</dt><dd>0円</dd>'}<dt class="sum">最終のもうけ</dt><dd class="sum ${r.total < 0 ? 'neg' : ''}">${yen(r.total)}</dd></dl></div>
      ${groups.length ? `<h2>復習：まちがえた所</h2><div class="review">${groups.map((g) => `<details><summary>${L.NOTES[g.note].t}<i>${g.list.length}</i></summary>${g.list.map((x) => `<p><b>${x.q}</b><br>${x.a}</p>`).join('')}${noteCard(g.note)}</details>`).join('')}</div>` : ''}
      ${isBest && old ? '<p>自己最高記録です。</p>' : ''}
      ${`<button type="button" class="go" id="again">もう一度建てる</button>`}<button type="button" class="sub" id="all">覚えた用語を全部見る（${G.notes.length}）</button><button type="button" class="sub" id="home">はじめの画面へ</button>`,
      { '#again': () => { Sound.ok(); start(G.mode); }, '#home': () => { Sound.tap(); home(); }, '#all': () => openNote(G.notes, '現場ノート') });
  }

  function home() { // タイトルの背景に使う、完成した見本の1棟
    G = L.newGame('novice', 5); G.title = true; G.done = Object.keys(L.TASKS); G.floors = L.FLOORS; G.phase = 'finish'; G.future = []; G.piles.forEach((p) => { p.state = 'done'; p.now = p.real; }); go('title');
  }
  const label = () => { $('sound').textContent = Sound.on ? '音 入' : '音 切'; $('sound').setAttribute('aria-pressed', Sound.on); };
  $('sound').addEventListener('click', () => { if (Sound.toggle()) Sound.tap(); label(); });
  $('noteBtn').addEventListener('click', () => { Sound.tap(); // 一人前では、いま検査している基準だけは伏せておく
    const now = G.mode !== 'pro' ? [] : G.batch && !G.batch.peek ? L.BATCH[G.batch.k].notes : G.screen === 'strip' && !G.strip.peek ? ['form'] : [];
    openNote(G.notes.filter((n) => !now.includes(n)).reverse(), '現場ノート'); });
  $('noteClose').addEventListener('click', () => $('note').close());
  $('note').addEventListener('click', (e) => { if (e.target === $('note')) $('note').close(); });
  label();
  // 公開ページが更新されても、遊んでいる途中の状態を引き継ぐ（作り直す前の古い状態は使わない）
  const hot = window.claude && window.claude.hot;
  const boot = (d) => { if (d && d.G && d.G.v === 2 && !d.G.title) { G = d.G; view = d.view || {}; if (G.screen === 'upper' && G.floors >= 3 && G.floors < 5) G.floors = Math.max(G.floors, 4); go(G.screen); } else home(); };
  if (hot && hot.snapshot) hot.snapshot(() => ({ G, view }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
