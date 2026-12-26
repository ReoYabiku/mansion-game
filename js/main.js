// 画面の流れとボタン。計算は logic.js、絵は scene.js に任せる
{
  const L = Logic, $ = (id) => document.getElementById(id), panel = $('panel'), NAMES = Scene.NAMES;
  const yen = L.yen, SAVE = 'yuremasu-best';
  let G = null, view = {}, busy = 0, picked = null;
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
  const RISK = ['無傷', '小さなひび', '大破', '倒壊'];
  const man = (n) => yen(n).replace('円', '');
  const say = (t) => { $('live').textContent = t; };
  function float(text, good, day) { const b = document.createElement('b'); b.textContent = text; b.className = good ? 'good' : day ? 'day' : ''; b.style.top = $('floats').children.length * 32 + 'px'; $('floats').append(b); setTimeout(() => b.remove(), 1500); }
  // お金と日数の変化を、絵の上に浮かせて見せる
  function change(fn) {
    const a = G.spent, d = G.day, r = fn();
    if (G.spent !== a) float(`${G.spent > a ? '−' : '＋'}${yen(Math.abs(G.spent - a))}`, G.spent < a);
    if (G.day !== d) float(G.day > d ? `${G.day - d}日経過` : `${d - G.day}日短縮`, G.day < d, true);
    hud(); return r;
  }
  function show(html, handlers = {}) {
    panel.inert = false; panel.innerHTML = html; $('board').scrollTop = 0;
    for (const [sel, fn] of Object.entries(handlers)) panel.querySelectorAll(sel).forEach((e) => e.addEventListener('click', () => fn(e)));
  }
  function banner(text, alert) { const b = $('banner'); b.hidden = !text; b.textContent = text || ''; b.className = alert ? 'alert' : ''; }
  // 演出のあいだはボタンを止め、二重押しを防ぐ。途中で新しいゲームに移ったら、前の予約は捨てる
  function later(ms, fn) { const id = ++busy; panel.inert = true; setTimeout(() => { if (id === busy) fn(); }, ms); }

  function hud() {
    const j = L.job(G), left = j.budget - G.spent, d = j.deadline - G.day;
    $('money').textContent = yen(Math.abs(left)); $('moneyName').textContent = left >= 0 ? '予算' : '借金';
    $('days').textContent = d >= 0 ? `あと${d}日` : `${-d}日遅れ`;
    $('moneyBar').style.width = Math.max(0, left / j.budget * 100) + '%'; $('daysBar').style.width = Math.max(0, d / j.deadline * 100) + '%';
    $('money').parentNode.classList.toggle('bad', left < 0); $('days').parentNode.classList.toggle('bad', d < 0);
    const at = { survey: 0, plan: 1, order: 1, drive: 1, frame: 2, water: 3, wire: 3, fitout: 3, check: 3, years: 4, result: 4 }[G.screen];
    [...$('steps').children].forEach((li, i) => { li.className = i === at ? 'now' : i < at ? 'done' : ''; if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  }

  // ---- 画面 ----
  const SCREENS = { title, survey, plan, order, drive, frame, water: () => pipes('water'), wire: () => pipes('wire'), fitout, check, years, result };
  function go(screen) { G.screen = screen; busy++; panel.inert = false; if (screen === 'fitout' || screen === 'wire') $('floats').textContent = ''; document.body.classList.toggle('title', screen === 'title'); document.body.classList.toggle('cut', screen === 'water' || screen === 'wire'); banner(''); if (screen !== 'title') hud(); SCREENS[screen](); }

  function title() {
    view = {};
    Scene.draw(G);
    const b = best();
    show(`<h2>数分で1棟。<br>手を抜いたツケは、完成後に返ってくる。</h2>
      ${gen('現場監督のゲンだ。どの土地に建てる？　地面の下は、掘るまでだれにもわからんぞ。')}
      <div class="opts">${L.JOBS.map((j) => `<button type="button" class="opt job" data-job="${j.id}"><b>${j.name}</b><i>${j.level}</i><strong>${j.client}「${j.wish}」</strong><span>${j.rule}</span>${b[j.id] ? `<span><em>最高評価 ${b[j.id].rank}　${yen(b[j.id].total)}</em></span>` : ''}</button>`).join('')}</div>
      <p class="dim">金額や日数はゲーム用に単純にしています。</p>`,
      { '[data-job]': (e) => { Sound.ok(); start(e.dataset.job); } });
  }
  function start(id) { G = L.newGame(id, (Math.random() * 2 ** 31) | 0); picked = null; view = {}; go('survey'); }

  function survey() {
    const j = L.job(G), n = G.holes.length;
    if (!G.flags.briefed) return brief(j);
    Scene.draw(G, { onDrill: drill, freshHole: G.fresh }); delete G.fresh;
    const msg = n === 0 ? `杭は<b>支持層</b>という硬い地面まで届かせる。黄色い帯が、支持層のありそうな範囲だ。${j.hint}。`
      : n < 3 ? '帯がせまくなったろう。隣どうしの差は、最大でも6mだ。' : n < 6 ? 'だいぶ見えてきた。もう1本掘るか、残りは読みで行くか。' : '全部掘ったのか。まじめだな。';
    show(`<h2>どこを掘って調べる？</h2>${gen(msg)}
      <p class="dim">1本 ${yen(L.RULE.holeCost)}・${L.RULE.holeDays}日。何本でも、掘らなくてもかまいません。</p>
      <div class="six">${[...NAMES].map((c, i) => { const [a, b] = L.band(G, i), d = G.holes.includes(i); return `<button type="button" data-hole="${i}" ${d ? 'disabled' : ''} aria-label="${c}地点を掘る">${c}<small>${d ? a * 3 + 'm' : `${a * 3}〜${b * 3}`}</small></button>`; }).join('')}</div>
      <button type="button" class="go" id="next">${n ? '調査を終える' : '調べずに進む'}</button>`,
      { '[data-hole]': (e) => drill(+e.dataset.hole), '#next': () => { Sound.tap(); go('plan'); } });
  }
  function brief(j) {
    Scene.draw(G);
    show(`<h2>お金のしくみ</h2>${gen(`${j.client}から工事を請け負った。金の流れだけ、先に頭に入れておけ。`)}
      <ul class="tips"><li>もうけは <b>契約金 ＋ 部屋の売上 − 工事費</b>。売上は引き渡しのときに入ります。</li>
      <li>工事に使える予算は <b>${yen(j.budget)}</b>。超えた分は借金になり、<b>5割の利息</b>がつきます。</li>
      <li>工期は <b>${j.deadline}日</b>。1日遅れるごとに ${yen(L.RULE.lateCost)}引かれます。</li>
      <li>完成後に出る修理代（ツケ）も、もうけから引かれます。</li></ul>
      <button type="button" class="go" id="next">現場へ行く</button>`, { '#next': () => { G.flags.briefed = true; Sound.tap(); survey(); } });
  }
  function drill(i) { if (G.screen !== 'survey' || G.holes.includes(i)) return; Sound.drill(); change(() => L.drill(G, i)); G.fresh = i; say(`${NAMES[i]}の支持層は深さ${G.depth[i] * 3}メートル`); survey(); }

  const PLAN = { 5: '小さく手がたい。工期も予算も余裕がある。', 6: 'ちょうどいい大きさ。', 7: '部屋は増えるが、揺れも工期もきつくなる。', 8: '大もうけのチャンス。ただし下の階には、ものすごい力がかかる。' };
  function plan() {
    Scene.draw(G);
    show(`<h2>何階建てにする？</h2>${gen(PLAN[G.floorsPlan], G.floorsPlan >= 7 ? 'worry' : 'ok')}
      <div class="plan" role="group" aria-label="階数">${[5, 6, 7, 8].map((n) => `<button type="button" class="opt" data-n="${n}" aria-pressed="${n === G.floorsPlan}"><b>${n}階</b></button>`).join('')}</div>
      <p>1階ふえるごとに、およそ1,600万円のもうけと 7日の工期が増えます。高いほど、地震で下の階にかかる力も大きくなります。</p>
      <button type="button" class="go" id="next">${G.floorsPlan}階建てに決める</button>`,
      { '[data-n]': (e) => { Sound.tap(); G.floorsPlan = +e.dataset.n; plan(); panel.querySelector(`[data-n="${G.floorsPlan}"]`).focus(); }, '#next': () => { Sound.ok(); G.order = L.defaultOrder(G); go('order'); } });
  }

  function order() {
    Scene.draw(G);
    const sum = G.order.reduce((a, b) => a + b, 0) * L.RULE.segCost;
    show(`<h2>杭の長さを注文する</h2>${gen('長すぎれば余りを切って捨てる。短ければ継ぎ足しで高くつく。さあ、読みどころだ。')}
      <div class="six">${G.order.map((n, i) => { const [a, b] = L.band(G, i); return `<div role="group" aria-label="${NAMES[i]}の杭"><small>${a === b ? '確定' : '予想'}<br>${a === b ? a * 3 : `${a * 3}〜${b * 3}`}m</small><button type="button" data-i="${i}" data-v="-1" aria-label="${NAMES[i]}を3m短く">−</button><b>${n * 3}m</b><button type="button" data-i="${i}" data-v="1" aria-label="${NAMES[i]}を3m長く">＋</button><small>${NAMES[i]}</small></div>`; }).join('')}</div>
      <p class="dim">杭は 3m ごとに ${yen(L.RULE.segCost)}。足りないと、継ぎ足しに ${yen(L.spliceCost(1))}から・${L.RULE.spliceDays}日かかります。</p>
      <button type="button" class="go" id="next">${yen(sum)}で注文して打つ</button>`,
      { '[data-v]': (e) => { const i = +e.dataset.i, v = +e.dataset.v; G.order[i] = Math.max(L.RULE.minDepth, Math.min(L.RULE.maxDepth, G.order[i] + v)); Sound.tap(); const t = $('board').scrollTop; order(); $('board').scrollTop = t; panel.querySelector(`[data-i="${i}"][data-v="${v}"]`).focus(); },
        '#next': () => { G.pileIdx = 0; go('drive'); } });
  }

  function drive() {
    if (G.pileIdx >= 6) return go('frame');
    const i = G.pileIdx;
    if (G.pileEvent.at === i && !G.pileEvent.done) { Scene.draw(G); return ask(G.pileEvent.id, () => { G.pileEvent.done = true; drive(); }); }
    let p = G.piles[i];
    if (!p) { p = change(() => L.drivePile(G)); Sound.pile(); }
    Scene.draw(G); p.seen = true;
    show(`<h2>${NAMES[i]}の杭を打っています</h2>${gen('ドン、ドン、ドン……')}`);
    later(950, () => {
      if (p.short) {
        Sound.bad();
        const c = Math.round(L.settleChance(p.short) * 100);
        say(`${NAMES[i]}の杭が${p.short * 3}メートル足りません`);
        show(`<h2>${NAMES[i]}の杭が ${p.short * 3}m 足りない</h2>${gen('手ごたえがない。支持層に届いてないぞ。……どうする？　報告書には、まだ何も書いてない。', 'worry')}
          <div class="opts"><button type="button" class="opt" id="fix"><b>継ぎ足して届かせる</b><span>${yen(L.spliceCost(p.short))}・${L.RULE.spliceDays}日</span></button>
          <button type="button" class="opt bad" id="skip"><b>「届いた」と書いて進む</b><span>0円。沈む確率 ${c}%、揺れにも弱くなる</span></button></div>`,
          { '#fix': () => { change(() => L.splice(G)); Sound.pile(); next(); }, '#skip': () => { Sound.tap(); next(); } });
      } else {
        Sound.ok();
        const t = p.cut ? `${p.cut * 3}m あまった。切って捨てよう。` : 'ぴったりだ。見事な読み！';
        show(`<h2>${NAMES[i]}：支持層に到達</h2>${gen(t, p.cut ? 'ok' : 'happy')}`); say(t);
        later(p.cut ? 850 : 700, next);
      }
    });
    function next() { G.pileIdx++; Scene.draw(G); later(200, drive); }
  }

  function ask(id, done) {
    const e = L.EVENTS[id];
    show(`<h2>${e.title}</h2>${gen(e.text, 'worry')}<div class="opts">${e.choices.map((c, i) => `<button type="button" class="opt ${c.bad ? 'bad' : ''}" data-c="${i}"><b>${c.label}</b><span>${c.note}</span></button>`).join('')}</div>`,
      { '[data-c]': (b) => {
        const c = e.choices[+b.dataset.c], msg = change(() => c.run(G)); c.bad ? Sound.bad() : Sound.ok();
        show(`<h2>${e.title}</h2>${gen(msg, c.bad ? 'worry' : 'happy')}<button type="button" class="go" id="next">つづける</button>`, { '#next': () => { Sound.tap(); done(); } });
        panel.querySelector('#next').focus();
      } });
  }

  function frame(fresh) {
    const n = G.floors.length, last = G.floors[n - 1], over = G.spent - L.job(G).budget;
    if (n >= G.floorsPlan) { Scene.draw(G, { fresh, rain: fresh && last.rain }); return later(fresh ? 1100 : 0, () => { if (!G.net) L.planRooms(G); go('water'); }); }
    Scene.draw(G, { fresh, rain: fresh && last.rain });
    const e = L.dueEvent(G);
    if (e) return later(fresh ? 900 : 0, () => ask(e.id, () => { e.done = true; frame(); }));
    if (over > 0 && !G.flags.toldOver) return later(fresh ? 900 : 0, () => {
      Sound.bad();
      show(`<h2>予算を使い切った</h2>${gen(`ここからは借金で建てる。もう ${yen(over)}借りてるぞ。`, 'shock')}<p>借りた分には5割の利息がつき、最後のもうけから引かれます。部屋が売れれば黒字にはなれますが、使うほど取り分は減ります。</p><button type="button" class="go" id="next">つづける</button>`,
        { '#next': () => { G.flags.toldOver = true; Sound.tap(); frame(); } });
    });
    if (!G.forecast) L.makeForecast(G);
    const before = n ? G.floors[n - 1].type : null, nameOf = (k) => (k === 'open' && lv === 1 ? '店舗' : L.TYPES[k].name);
    const lv = n + 1, share = n / G.floorsPlan;
    const msg = fresh && last.rain ? ['打っている途中で降ってきた！　コンクリートが薄まっちまう……。', 'shock']
      : n === 0 ? ['地震の力は下の階ほど大きい。1階の店舗は高く売れるが、壁が減るぞ。', 'ok']
      : G.flags.thin ? ['この階は鉄筋が少ない。強さは3割減だ。', 'worry'] : share < 0.5 ? ['まだ上の重さがたっぷり乗る階だ。壁をけちるなよ。', 'ok'] : ['ここまで来れば、力もだいぶ弱まる。窓を広げてもいいころだ。', 'happy'];
    show(`<h2>${lv}階をつくる（全${G.floorsPlan}階）</h2>${gen(msg[0], msg[1])}
      <h3>1. ${lv}階のつくりを選ぶ</h3>
      <div class="types" role="group" aria-label="${lv}階のつくり">${Object.entries(L.TYPES).map(([k, t]) => { const r = L.previewFloor(G, k); return `<button type="button" class="opt" data-t="${k}" aria-pressed="${k === picked}"><b>${nameOf(k)}</b><span>費用 ${man(t.cost)}<br>売値 ${man(L.floorSale(G, k, lv))}${t.days ? `<br>工期 +${t.days}日` : ''}</span><span class="risk r${r}">${RISK[r]}</span></button>`; }).join('')}</div>
      <h3 id="when"></h3>
      <div class="week">${G.forecast.map((p, d) => `<button type="button" data-d="${d}" class="${p >= 60 ? 'wet' : ''}" aria-label="${d ? d + '日待つ' : '今日'}、雨の確率${p}%">${d ? d + '日待つ' : '今日'}${sky(p)}<b>${p}%</b></button>`).join('')}</div>
      <p class="dim">降られると、その階は強さが2割落ち、あとで雨漏りします。無傷・大破などの表示は、震度6強に遭ったときの目安です。${before ? `すぐ下の${n}階は「${n === 1 && before === 'open' ? '店舗' : L.TYPES[before].name}」です。` : ''}</p>`,
      { '[data-t]': (b) => { picked = b.dataset.t; Sound.tap(); ready(); },
        '[data-d]': (b) => { const r = change(() => L.pour(G, picked, +b.dataset.d)); G.forecast = null; picked = null; Sound.pour(); if (r.rain) { Sound.rain(); float('雨に降られた！'); } say(`${r.level}階が完成。${r.rain ? '雨に降られました' : '晴れました'}`); frame(true); } });
    // つくりを選ぶまで、打つ日は押せない。前の階の選択は引き継がない
    function ready() {
      panel.querySelectorAll('[data-t]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === picked));
      panel.querySelectorAll('[data-d]').forEach((x) => { x.disabled = !picked; });
      panel.querySelector('#when').innerHTML = picked ? `2. 打つ日を選んで決定（<b>${nameOf(picked)}・${yen(L.TYPES[picked].cost)}</b>）` : '2. コンクリートを打つ日を選ぶ';
    }
    ready();
  }

  // 水道（water）と配線（wire）。同じ画面を使い回す
  function pipes(k) {
    const water = k === 'water', goal = L.goals(G, k).length, left = L.missing(G, k).length, q = L.inspect(G), n = G.net[k].length;
    Scene.draw(G, { onPipe: lay });
    const bad = water ? [[q.beds.length, '寝室を通る', '夜の音で苦情'], [q.long.length, '横に長い', '詰まりやすい']] : [[q.cross.length, '水の管と並ぶ', '漏電のもと']];
    const text = left === goal || n === 1 ? (water ? '<b>しずく</b>の印がある水まわりへ、水の管をつなげ。寝室を通すと夜うるさい。横に3マス続けると詰まりやすいぞ。' : '今度は電気だ。<b>いなずま</b>の印がある居間へつなげ。水の管と交差するのはいいが、並べて走らせると漏電するぞ。') : null;
    show(`<h2>${water ? '水道の管をつなぐ' : '電気の線をつなぐ'}</h2>
      ${text ? gen(text) : ''}
      <div class="tally"><b>${goal - left} / ${goal}か所</b><span>${n}マス・${yen(L.netCost(G, k))}・${L.netDays(G, k)}日</span></div>
      ${text ? '' : `<div class="warns">${bad.map(([v, a, b]) => `<span class="${v ? 'on' : ''}"><b>${a} ${v}か所</b>${v ? b : '問題なし'}</span>`).join('')}</div>`}
      <p class="dim">部屋を押すと、そこまでつながります。つながった所から指でなぞると、好きな道にできます。</p>
      <div class="tools"><button type="button" class="sub" id="back" ${G.undo[k].length ? '' : 'disabled'}>1つ戻す</button><button type="button" class="sub" id="clear" ${n > 1 ? '' : 'disabled'}>全部消す</button><button type="button" class="sub" id="auto" ${left ? '' : 'disabled'}>まかせる</button></div>
      <button type="button" class="go" id="next" ${left ? 'disabled' : ''}>${left ? `あと${left}か所つなぐ` : water ? 'この管で工事する' : 'この線で工事する'}</button>`,
      { '#back': () => { G.net[k].length = G.undo[k].pop(); Sound.tap(); pipes(k); }, '#clear': () => { G.net[k].length = 1; G.undo[k] = []; Sound.tap(); pipes(k); },
        '#auto': () => { G.undo[k].push(n); L.autoRoute(G, k); Sound.ok(); say('残りを最短でつなぎました'); pipes(k); },
        '#next': () => { change(() => L.install(G, k)); Sound.ok(); go(water ? 'wire' : 'fitout'); } });
    // 押す・なぞるの両方がここに来る。つながったら true
    function lay(how, c, from, first) {
      const len = G.net[k].length;
      if (how === 'trace' && (!L.has(G, k, from) || L.has(G, k, c))) return false;
      const was = L.missing(G, k).length;
      if (how === 'trace' && [1, 6].includes(Math.abs(c - from)) && (Math.abs(c - from) === 6 || Math.floor(c / 6) === Math.floor(from / 6))) G.net[k].push({ c, p: from }); else L.connect(G, k, c);
      if (G.net[k].length === len) return false;
      if (how === 'tap' || first) G.undo[k].push(len);
      if (L.missing(G, k).length < was) Sound.ok(); else Sound.tap();
      pipes(k); return true;
    }
  }

  // 壁をふさぐ前に、設備のツケへ備える
  function fitout() {
    Scene.draw(G);
    const q = L.inspect(G), item = (k, name, note) => `<button type="button" class="opt" role="checkbox" aria-checked="${G.fit[k]}" data-k="${k}"><b>${G.fit[k] ? '✓ ' : ''}${name}（${yen(L.fitCost(G, k))}）</b><span>${note}</span></button>`;
    show(`<h2>壁をふさぐ前に</h2>${gen('壁を閉じたら、管も線も見えなくなる。付けるなら今のうちだ。')}
      <div class="opts">${item('hatch', '点検口を付ける', '古い管が水漏れしても、壁を壊さずに直せる')}
      ${item('power', '電気の容量を多めにする', '真夏にみんながエアコンを使っても落ちない')}
      ${q.beds.length ? item('wrap', `寝室の管${q.beds.length}か所に防音材を巻く`, '夜の排水音を防ぐ') : ''}</div>
      <button type="button" class="go" id="next">壁をふさぐ</button>`,
      { '[data-k]': (b) => { const k = b.dataset.k; G.fit[k] = !G.fit[k]; Sound.tap(); fitout(); panel.querySelector(`[data-k="${k}"]`).focus(); },
        '#next': () => { change(() => L.finishWalls(G)); Sound.pour(); go('check'); } });
  }

  function check() {
    const w = L.rainFloors(G), s = L.shortPiles(G), thin = G.floors.some((f) => f.thin);
    // 選んだ手直しを反映した、震度ごとの被害予想
    const T = JSON.parse(JSON.stringify(G)); L.applyRepairs(T);
    const odds = L.BIG.map((q) => { const w = Math.max(...L.seismic(T, q.S).map((x) => L.grade(x.r))); return `<div><b>${q.name}</b><small>確率 ${q.chance}%</small><span class="risk r${w}">${RISK[w]}</span></div>`; }).join('');
    T.spent += ['leak', 'inject', 'damper'].reduce((a, k) => a + (G.repairs[k] ? L.repairCost(G, k) : 0), 0);
    const b = L.books(T);
    Scene.draw(G);
    const item = (k, name, note) => `<button type="button" class="opt" role="checkbox" aria-checked="${G.repairs[k]}" data-k="${k}"><b>${G.repairs[k] ? '✓ ' : ''}${name}（${yen(L.repairCost(G, k))}）</b><span>${note}</span></button>`;
    show(`<h2>引き渡し前、最後の手直し</h2>${gen(thin ? '直すなら今だ。ただし、減らした鉄筋はもうコンクリートの中。だれにも見えないし、だれにも直せない。' : '直すなら今しかない。引き渡したら、あとは時間が答えを出す。', thin ? 'worry' : 'ok')}
      <h3>12年以内に来る大地震と、いちばん弱い階の予想</h3>
      <div class="odds">${odds}</div>
      <div class="opts">${item('damper', '制震ダンパーを付ける', '揺れを2割おさえる装置。どの階にも効く')}
      ${w ? item('leak', `雨で弱った${w}か所を補修`, '雨漏りを防ぎ、強さもほぼ戻る') : ''}${s ? item('inject', `短い杭${s}本の下を薬で固める`, '沈むのを防ぐ。届いたことにした杭も、これで本当に届く') : ''}</div>
      <div class="debt"><span>いま引き渡した場合のもうけ（手直し代こみ）</span><b class="big">${yen(b.profit)}</b>${b.over ? `<em>借金 ${yen(b.over)}の利息 −${yen(Math.ceil(b.over * L.RULE.interest))}を引いた額</em>` : ''}<span>完成後にツケが来ると、ここから減ります。</span></div>
      <button type="button" class="go" id="next">引き渡す</button>`,
      { '[data-k]': (b) => { const k = b.dataset.k; G.repairs[k] = !G.repairs[k]; Sound.tap(); check(); panel.querySelector(`[data-k="${k}"]`).focus(); },
        '#next': () => { change(() => L.handover(G)); G.step = 0; Sound.ok(); go('years'); } });
  }

  // 完成後の出来事を1つずつ見せる
  const STORY = {
    move: () => ['1年目　入居がはじまる', '住人が引っ越してきた。みんないい顔だ。……さて、ここからが本番だぞ。', 'happy'],
    potgood: () => ['2年目　土器が人気者に', '届け出た土器が、玄関ホールに飾られた。見学の人まで来ている。', 'happy'],
    potbad: () => ['2年目　土器がニュースに', '埋め戻した土器のことを、だれかが話したらしい。朝から電話が鳴りやまない。', 'shock'],
    leak: (s) => ['3年目　雨漏り', `${s.floors.map((i) => i + 1 + '階').join('、')}から「天井がぬれている」と連絡だ。あの雨の日を覚えてるか？`, 'worry'],
    noise: (s) => ['4年目　夜の配管', s.cells.length ? '「夜になると、壁の中でゴボゴボ鳴るんです」……寝室に通した管だな。' : '「流しの水が引かない」と連絡だ。横に長い管が詰まったな。', 'worry'],
    trip: () => ['6年目　真夏の停電', '全員がエアコンをつけた夜、建物じゅうの明かりが落ちた。電気の容量をけちったツケだ。', 'shock'],
    short: () => ['8年目　漏電', '水の管についた水滴が、並んだ電気の線をぬらした。火事にならなかったのが幸いだ。', 'shock'],
    burst: () => ['10年目　水漏れ', G.fit.hatch ? '管が古くなって漏れたが、点検口のふたを開けて1時間で直った。あれを付けておいてよかったな。' : '壁の中で管が割れた。点検口がないから、壁を壊して探すしかない。', G.fit.hatch ? 'happy' : 'worry'],
    settle: () => ['5年目　ビー玉が転がる', '「床に置いたビー玉が、ひとりでに転がるんです」……届いていない杭が、沈みはじめた。', 'shock'],
  };
  function years() {
    const s = G.future[G.step];
    if (!s) return go('result');
    view.leaks = s.kind === 'leak' ? s.floors : null; view.grades = null; view.deep = s.kind === 'settle';
    Object.assign(view, { xray: ['noise', 'trip', 'short', 'burst'].includes(s.kind), dark: s.kind === 'trip', noisy: s.kind === 'noise' ? s.cells : null, clogs: s.clogs || null, spark: s.kind === 'short' ? s.cells : null, burst: s.kind === 'burst' ? s.cells : null });
    if (s.kind === 'settle') view.tilt = s.tilt;
    if (s.kind === 'quake') {
      banner(`${s.year}年目　${s.name}`, true);
      Scene.draw(G, { sky: 'dusk', view });
      show(`<h2>${s.year}年目　${s.name}の地震</h2>${gen('来たぞ、つかまれ！', 'shock')}`);
      Sound.quake(s.S);
      return later(400, () => { const id = busy; Scene.quake(G, s, view.tilt, () => { if (id !== busy) return; view.grades = s.grades; if (s.collapsed >= 0) { view.crushed = s.collapsed; view.tilt = (view.tilt || 0) + 2.5; Sound.crash(); } else if (s.debts.length) Sound.bad(); else Sound.ok(); Scene.draw(G, { sky: 'dusk', view }); told(s); }); });
    }
    banner(`${s.year}年目`);
    Scene.draw(G, { rain: s.kind === 'leak', view });
    if (s.kind === 'leak') Sound.rain(); else if (['settle', 'potbad', 'noise', 'trip', 'short'].includes(s.kind) || (s.kind === 'burst' && !G.fit.hatch)) Sound.bad(); else Sound.ok();
    told(s);
  }
  function told(s) {
    const q = s.kind === 'quake';
    const [h, t, m] = !q ? STORY[s.kind](s) : [`${s.year}年目　${s.name}`, s.collapsed >= 0 ? `${s.collapsed + 1}階がつぶれた……。住人は全員、避難して無事だ。それだけが救いだな。` : s.debts.length ? '立ってはいる。だが、弱いところに出たな。' : 'びくともしない！　これが、ちゃんとつくった建物だ。', s.collapsed >= 0 ? 'shock' : s.debts.length ? 'worry' : 'happy'];
    const tips = [...new Set(s.debts.map((d) => d.tip))];
    for (const c of [s.debts.reduce((a, d) => a + d.cost, 0)]) if (c) float(c > 0 ? `ツケ ${yen(c)}` : `＋${yen(-c)}`, c < 0);
    say(h + '。' + t);
    show(`<h2>${h}</h2>${gen(t, m)}${s.debts.map((d) => `<div class="debt"><b>${d.cause}</b><span>${d.effect}</span><em class="${d.cost < 0 ? 'good' : ''}">${d.cost < 0 ? '＋' + yen(-d.cost) : '修理など ' + yen(d.cost)}</em></div>`).join('')}
      ${tips.map((x) => `<p class="dim">${x}</p>`).join('')}
      <button type="button" class="go" id="next">${G.step + 1 < G.future.length ? '時を進める' : 'ツケの請求書を見る'}</button>`, { '#next': () => { Sound.tap(); G.step++; years(); } });
    panel.querySelector('#next').focus({ preventScroll: true });
  }

  function result() {
    const r = L.settle(G), j = L.job(G), b = best(), old = b[j.id], isBest = !old || r.total > old.total;
    if (isBest && !G.saved) { b[j.id] = { total: r.total, rank: r.rank }; try { localStorage.setItem(SAVE, JSON.stringify(b)); } catch (e) {} }
    G.saved = true;
    Scene.draw(G, { sky: 'dusk', view }); Sound.stamp();
    const line = (k, v, note) => `<dt>${k}${note ? `<small>${note}</small>` : ''}</dt><dd class="${v < 0 ? 'neg' : ''}">${v < 0 ? yen(v) : '＋' + yen(v)}</dd>`;
    // 同じ原因はまとめて1行にする
    const merged = []; r.debts.forEach((d) => { const m = merged.find((x) => x.cause === d.cause && x.effect === d.effect); if (m) { m.cost += d.cost; m.n++; } else merged.push({ ...d, n: 1 }); });
    const advice = r.collapsed ? '下の階に壁を多く。迷ったら制震ダンパー。それだけで結末は変わる。' : r.rank === '不可' ? (r.over ? '借金の利息に食われたな。階数を欲ばらず、予算の中で建てるのが先だ。' : 'これじゃ手元に残らん。いちばん大きい赤字の行を、次は消してみろ。') : r.owed <= 0 ? 'ツケなしとは恐れ入った。次は、もっと攻めた設計でも行けるんじゃないか？' : r.owed >= 40 ? 'もうけたつもりが、あとから全部出ていったな。' : r.total >= 60 ? '守るところは守って、稼ぐところで稼いだ。いい仕事だ。' : '悪くない。どのツケが高かったか、よく見ておけよ。';
    const inn = r.rows.filter((x) => x.v >= 0), out = r.rows.filter((x) => x.v < 0), sum = (a) => a.reduce((t, x) => t + x.v, 0);
    show(`<p class="nick"><small>あなたは</small>${r.title}</p>
      <div class="bill"><span class="stamp ${r.rank.length > 1 ? 'two' : ''}">${r.rank}</span><h2>ツケの請求書</h2>
        <dl><h4>入ったお金</h4>${inn.map((x) => line(x.k, x.v, x.note)).join('')}<h4>出ていったお金</h4>${out.map((x) => line(x.k, x.v, x.note)).join('')}<dt class="sub2">引き渡した時点のもうけ</dt><dd class="sub2 ${sum(r.rows) < 0 ? 'neg' : ''}">${yen(sum(r.rows))}</dd><h4>あとから来たツケ</h4>${merged.length ? merged.map((d) => line(d.cause, -d.cost, d.effect + (d.n > 1 ? `（${d.n}回）` : ''))).join('') : '<dt>ありません</dt><dd>0円</dd>'}
        <dt class="sum">最終のもうけ</dt><dd class="sum ${r.total < 0 ? 'neg' : ''}">${yen(r.total)}</dd></dl></div>
      ${gen(advice, r.collapsed ? 'worry' : r.total >= 35 ? 'happy' : 'ok')}
      ${r.over && r.total >= 0 && !r.collapsed ? `<p class="dim">予算は超えましたが、部屋の売上が工事費と利息を上回ったので黒字です。予算内なら、利息の分だけもうけが増えていました。</p>` : ''}
      ${old && isBest ? '<p>この土地の最高記録です。</p>' : ''}
      <button type="button" class="go" id="again">同じ条件の別の現場に挑む</button><button type="button" class="sub" id="home">土地を選びなおす</button>`,
      { '#again': () => { Sound.ok(); start(j.id); }, '#home': () => { Sound.tap(); home(); } });
  }

  function home() {
    // タイトルの背景に使う見本の1棟
    G = L.newGame('hill', 5); G.depth = [4, 5, 5, 6, 7, 7]; G.floorsPlan = 6; G.future = [];
    G.piles = G.depth.map((d) => ({ len: d, short: 0, cut: 0 })); G.floors = ['open', 'wall', 'std', 'std', 'std', 'open'].map((type) => ({ type, q: 1, why: [] }));
    go('title');
  }

  $('sound').addEventListener('click', () => { const on = Sound.toggle(); label(); if (on) Sound.tap(); });
  const label = () => { $('sound').textContent = Sound.on ? '音 入' : '音 切'; $('sound').setAttribute('aria-pressed', Sound.on); };
  label();
  // 公開ページが更新されても、遊んでいる途中の状態を引き継ぐ
  const hot = window.claude && window.claude.hot;
  const boot = (d) => { if (d && d.G && d.G.screen && d.G.screen !== 'title') { G = d.G; G.fit = G.fit || { hatch: false, wrap: false, power: false }; view = d.view || {}; picked = d.picked || null; go(G.screen); } else home(); };
  if (hot && hot.snapshot) hot.snapshot(() => ({ G, view, picked }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
