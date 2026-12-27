// 現場の断面図を SVG で描くファイル。G（ゲームの状態）を読むだけで、書き換えない
(function () {
  const svg = document.getElementById('scene');
  const LX = [-150, 0, 150], PX = [-112, -45, 45, 112], M = 8, H = 36, HALF = 180; // M = 地中1mの高さ
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const R = (x, y, w, h, f, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${more}/>`;
  const P = (d, f, more = '') => `<path d="${d}" fill="${f}" ${more}/>`;
  const T = (x, y, s, size, f, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${f}" text-anchor="middle" font-family="Zen Kaku Gothic New,Hiragino Kaku Gothic ProN,Yu Gothic,Meiryo,sans-serif" font-weight="900" ${more}>${s}</text>`;

  // ---- 動かない背景 ----
  function city(seed, base, min, max, color, win) {
    let s = '', x = -1500, k = seed;
    while (x < 1500) {
      const w = 34 + hash(k) * 50, h = min + hash(k + 0.5) * (max - min);
      s += R(x, base - h, w + 1, h + 5, color);
      if (win) for (let y = base - h + 9; y < base - 12; y += 15) for (let wx = x + 7; wx < x + w - 9; wx += 13) if (hash(wx + y) > 0.45) s += R(wx, y, 6, 7, win);
      x += w + (hash(k + 0.2) > 0.75 ? 16 : 0); k++;
    }
    return s;
  }
  const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${P('M-60 14C-84 14-82-12-58-10C-54-36-16-42-4-20C12-36 44-26 42-4C64-6 66 14 48 14Z', '#fff')}${P('M-60 14C-74 14-78 4-72-3C-50 8 10 6 60 1C62 9 56 14 48 14Z', '#dcebea')}</g>`;
  const tree = (x, k, c1, c2) => `<g transform="translate(${x} 0) scale(${k})">${R(-4, -30, 8, 31, '#6b4630')}${P('M-26-30C-38-48-24-62-18-62C-16-84 18-84 20-62C34-58 34-38 24-30Z', c1)}${P('M4-30C18-40 20-58 12-76C20-72 21-66 20-62C34-58 34-38 24-30Z', c2)}</g>`;
  const house = (x, c, roof) => `<g transform="translate(${x} 0)">${R(0, -46, 76, 47, c)}${R(50, -46, 26, 47, '#0001')}${P('M-9-44L18-72H58L85-44Z', roof)}${P('M50-72H58L85-44H62Z', '#0002')}${R(12, -34, 18, 15, '#7fb4c2')}${R(12, -28, 18, 2, '#fff')}${R(44, -30, 16, 31, '#7b4a31')}</g>`;


  const has = (G, id) => G.done.includes(id);
  const SOIL = { 盛土: '#6a4431', 粘土: '#a4603c', 砂: '#dba45f', 礫: '#5d5f70' };
  // 支持層の本当の線。ボーリング3か所と杭4本の深さを通る
  function bearing(G) { return [...G.logs.map((l, i) => [LX[i], l.deep]), ...G.piles.map((p, i) => [PX[i], p.real])].sort((a, b) => a[0] - b[0]).map(([x, d]) => [x, d * M]); }
  function ground(G) {
    const hidden = G.screen === 'log' || (!has(G, 'kiso') && G.phase === 'ground' && !G.title);
    let s = '';
    if (hidden) {
      s += R(-1700, 0, 3400, 900, '#8d5538') + R(-1700, 0, 3400, 14, '#6a4431');
      for (let k = 0; k < 170; k++) { const x = -560 + hash(k + 40) * 1120, y = 26 + hash(k + 41) * 330; s += `<path d="M${x} ${y}q9-5 18 0" stroke="${k % 2 ? '#7a4730' : '#a06545'}" stroke-width="3" fill="none" stroke-linecap="round"/>`; }
      if (!has(G, 'negiri')) for (let m = 5; m <= 25; m += 5) s += `<path d="M-206 ${m * M}H206" stroke="#fff4" stroke-width="1.2" stroke-dasharray="3 6"/>` + T(-211, m * M + 5, m + 'm', 13, '#ffe9d2', 'style="text-anchor:end"');
    } else {
      const b = bearing(G), line = `M-1700 ${b[0][1] + 6}L-260 ${b[0][1]}L` + b.map((p) => p.join(' ')).join('L') + `L260 ${b.at(-1)[1]}L1700 ${b.at(-1)[1] + 6}V900H-1700Z`;
      s += R(-1700, 0, 3400, 900, SOIL.盛土) + R(-1700, 16, 3400, 900, SOIL.粘土) + P('M-1700 92Q-700 100-260 94T260 92T1700 98V900H-1700Z', SOIL.砂) + P(line, SOIL.礫);
      for (let k = 0; k < 90; k++) { const x = -430 + hash(k) * 860, y = 232 + hash(k + 0.3) * 150, r = 4 + hash(k + 0.7) * 8; s += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="${hash(k + 0.9) > 0.5 ? '#74778a' : '#4c4e5e'}"/>`; }
    }
    return s + P('M-1700-5H1700V6H-1700Z', '#77a04c') + P('M-235-6H235V5H-235Z', '#b98d62');
  }
  // 柱状図：左の帯が土の種類、右にのびる棒がN値
  function boring(G, k, active) {
    const g = G.logs[k], x = LX[k];
    let s = R(x - 10, 0, 20, 28 * M + 3, '#22201c');
    g.soil.forEach(([t, n], i) => { s += R(x - 8, i * M, 16, M + 0.4, SOIL[t]); if (active || k < G.logIdx) s += R(x + 12, i * M + 1.2, n * 1.05, M - 2.4, n >= 35 ? '#ffd02e' : '#fff6e0', active ? '' : 'opacity=".55"'); });
    if (active) g.opts.forEach((d, i) => { s += `<path d="M${x - 14} ${d * M}H${x + 70}" stroke="#fff" stroke-width="2.2"/><circle cx="${x - 25 - (i % 2) * 20}" cy="${d * M}" r="11" fill="#d9382a" stroke="#fff" stroke-width="2"/>` + T(x - 25 - (i % 2) * 20, d * M + 5, 'アイウ'[i], 13, '#fff'); });
    if (k < G.logIdx) s += R(x - 14, g.deep * M - 2, 28, 4, '#ffd02e') + R(x - 46, g.deep * M - 9, 32, 17, '#22201c', 'rx="4"') + T(x - 30, g.deep * M + 4, g.deep + 'm', 12.5, '#ffd02e');
    return s + R(x - 13, -26, 26, 20, active ? '#d9382a' : '#22201c', 'rx="5"') + T(x, -11, 'ABC'[k], 14, '#fff');
  }
  function piles(G) {
    let s = '';
    const top = has(G, 'kuitou') ? 40 : has(G, 'negiri') ? 24 : 0;
    G.piles.forEach((p, i) => {
      const x = PX[i], now = G.screen === 'piles' && i === G.pileIdx, d = (p.state === 'done' ? p.now : now ? p.now : 0) * M;
      if (G.screen === 'piles') s += `<path d="M${x - 17} ${p.plan * M}H${x + 17}" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>`;
      if (d && now) {
        s += R(x - 10, 0, 20, d, '#2c1d14') + R(x - 13, -4, 26, 26, '#8b8d92') + R(x - 10, 0, 20, 22, '#2c1d14') + R(x - 1.5, -92, 3, 92 + d - 14, '#d8d5cb') + P(`M${x - 9} ${d - 16}h18v13l-9 4l-9-4z`, '#ffd02e');
        s += P(`M${x + 16}-10h62v-22h-20l-8-16h-34z`, '#2f7f93') + R(x + 24, -42, 18, 14, '#cfe9ee') + R(x + 12, -11, 72, 11, '#3b3b3b', 'rx="5"') + `<path d="M${x + 24}-34L${x + 1}-94L${x - 3}-92" stroke="#ffd02e" stroke-width="5" fill="none"/>`;
      } else if (d) s += R(x - 10, top, 20, d - top, '#d8d5cb') + R(x + 3, top, 7, d - top, '#aeaba2');
      if (!now && G.screen === 'piles') s += T(x, -12, String(i + 1), 15, '#22201c');
      if (d && G.future && p.now < p.real) s += `<path d="M${x} ${d + 3}V${p.real * M}" stroke="#d9382a" stroke-width="4" stroke-dasharray="5 4"/>`;
    });
    return s;
  }
  // 敷地：看板、遣方、山留め、根切りの穴、捨てコン、基礎
  function site(G) {
    let s = '';
    const up = G.floors > 0;
    if (has(G, 'negiri') && !up) s += R(-200, -2, 400, 46, '#6d4531') + R(-200, -2, 400, 8, '#0002') + P('M-200 44h400v4h-400z', '#5a3827');
    if (up) s += R(-200, 6, 400, 38, '#8a5a3f');
    s += piles(G);
    if (has(G, 'sute')) s += R(-194, 40, 388, 5, '#c9c5ba');
    if (has(G, 'kiso')) { s += R(-186, 28, 372, 12, '#bdb8ab') + PX.map((x) => P(`M${x - 24} 40v-14l10-12h28l10 12v14z`, '#cfcabd') + P(`M${x + 6} 14h8l10 12v14h-18z`, '#aaa598')).join('') + R(-186, 4, 372, 11, '#cfcabd') + R(-186, 12, 372, 3, '#a5a094'); }
    if (has(G, 'yamadome') && !up) for (const x of [-206, 199]) s += R(x, -12, 7, 88, '#7b8088') + R(x + 4, -12, 3, 88, '#5b6067');
    if (has(G, 'nawa') && !up) for (const x of [-222, 222]) s += R(x - 14, -22, 4, 24, '#8a5a2f') + R(x + 10, -22, 4, 24, '#8a5a2f') + R(x - 18, -20, 36, 5, '#d8a55a');
    if (has(G, 'nawa') && !has(G, 'negiri')) s += '<path d="M-208-17Q0-12 208-17" stroke="#fff" stroke-width="1.8" fill="none"/>';
    if (has(G, 'kakunin') && !G.future) s += R(-262, -40, 3, 40, '#6b4630') + R(-232, -40, 3, 40, '#6b4630') + R(-268, -56, 44, 32, '#fffdf4', 'stroke="#22201c" stroke-width="1.5"') + R(-264, -51, 36, 5, '#1f4a3c') + [0, 1, 2].map((k) => R(-264, -42 + k * 5, 36, 1.6, '#8b8d92')).join('');
    return s;
  }

    const HAIR = ['#2c2320', '#6b4226', '#c9c5bd', '#3c2f52'], CLOTH = ['#d9382a', '#2f7f93', '#ffd02e', '#6f8f3f', '#b3588a'];
  const person = (x, y, k) => `<g>${R(x - 5, y - 9, 10, 10, CLOTH[Math.floor(hash(k) * 5)], 'rx="3"')}<circle cx="${x}" cy="${y - 13}" r="5" fill="#f2c79c"/>${P(`M${x - 5.5} ${y - 13}a5.5 5.5 0 0 1 11 0q-5-4-11 0`, HAIR[Math.floor(hash(k + 0.4) * 4)])}</g>`;
  // 1つの階。打ち放し → サッシ → タイル の順に姿が変わる
  function storey(i, G) {
    const lived = !!G.future, sash = has(G, 'sash'), tile = has(G, 'tile'), c = tile ? ['#f1e7d2', '#dccfb4'] : ['#bdb9ae', '#a39f94'];
    let s = R(-HALF, -H, HALF * 2, H, c[0]);
    for (let b = 0; b < 6; b++) {
      const x = -HALF + b * 60, k = i * 7 + b, lit = lived && hash(k) > 0.35, home = lived && hash(k + 0.6) > 0.55;
      if (tile && i === 0) for (let y = 0; y < 3; y++) s += R(x, -27 + y * 9, 60, 1, '#0001');
      s += R(x + 11, -30, 38, 24, sash ? '#7a6a55' : '#5d5b55') + R(x + 13, -28, 34, 22, !sash ? '#3f3e3b' : lit ? '#ffe08f' : '#8fc0cc') + (sash ? R(x + 29, -28, 2, 22, '#fff') : '') + (home ? person(x + 38, -6, k) : '')
        + (lived && hash(k + 0.8) > 0.6 ? R(x + 12, -17, 9, 9, CLOTH[k % 5]) + R(x + 22, -17, 6, 8, '#fff') : '')
        + R(x + 5, -14, 50, 11, tile ? '#c9b994' : '#b0aca1') + R(x + 5, -14, 50, 2.5, '#fff', tile ? '' : 'opacity=".5"');
      if (i === 0 && b === 2) s += R(x + 8, -32, 44, 32, sash ? '#5a3a26' : '#4a4843') + (sash ? R(x + 13, -28, 15, 28, '#a9d3dc') + R(x + 32, -28, 15, 28, '#a9d3dc') : '');
      if (!sash && i >= G.floors - 2 && !G.stripped) s += [18, 30, 42].map((q) => R(x + q, -29, 2.2, 23, '#e0ab09')).join('');
      s += R(x - (b ? 3 : 0), -H, b ? 6 : 5, H, c[1]);
    }
    return s + R(HALF - 5, -H, 5, H, c[1]) + R(70, -H, 110, H, '#22201c', 'opacity=".09"') + R(-HALF - 5, -H - 1, HALF * 2 + 10, 5, tile ? '#faf5e8' : '#cfcbc0') + R(-HALF - 5, -H + 4, HALF * 2 + 10, 2, '#0003');
  }
    const crack = (seed, big) => {
    let s = '';
    for (let k = 0; k < (big ? 7 : 3); k++) { const x = -160 + hash(seed + k) * 310, l = hash(seed + k + 0.4) > 0.5 ? 1 : -1; s += `<path d="M${x}-34l${l * 7} 9l${-l * 5} 7l${l * 9} 8l${-l * 2} 8" stroke="#22201c" stroke-width="${big ? 3.6 : 2.2}" fill="none" stroke-linejoin="bevel"/>`; }
    return s;
  };
  const drip = (seed) => { let s = ''; for (let k = 0; k < 5; k++) { const x = -160 + hash(seed + k * 1.7) * 310; s += P(`M${x}-31q6 12 0 24q-6-12 0-24`, '#3d86b8') + `<circle cx="${x}" cy="-3" r="3.4" fill="#3d86b8"/>`; } return s; };
  const stain = (seed) => [0, 1, 2].map((k) => { const x = -160 + hash(seed + k * 2.3) * 300; return P(`M${x}-32h22l-4 9l5 8l-9 11l-10-7l-6-9z`, '#8b7a69') + R(x + 5, -30, 2.4, 20, '#a5411f') + R(x + 12, -30, 2.4, 17, '#a5411f') + R(x + 2, -8, 14, 6, '#a5411f', 'opacity=".35"'); }).join('');
  const fallen = (seed) => [0, 1, 2, 3].map((k) => { const x = -165 + hash(seed + k * 1.9) * 310; return R(x, -34 + (k % 2) * 12, 16, 10, '#8f8a7e'); }).join('');

  // 1階の柱から2階の床まで、作業ごとに姿が変わる
  function frameWork(G) {
    if (G.phase !== 'frame' || G.floors) return '';
    const col = [-172, -115, -58, 0, 58, 115, 172];
    let s = '';
    if (has(G, 'sumi') && !has(G, 'kabekata')) s += col.map((x) => `<path d="M${x - 9}-1h18" stroke="#d9382a" stroke-width="2.4"/>`).join('') + '<path d="M-186 1H186" stroke="#d9382a" stroke-width="1" stroke-dasharray="6 3"/>';
    if (has(G, 'hashira') && !has(G, 'kabekata')) {
      s += col.map((x) => [-6, -2, 2, 6].map((d) => R(x + d - 0.9, -48, 1.8, 48, '#8a3d2a')).join('') + [6, 12, 18, 24, 30].map((y) => R(x - 7.5, -y, 15, 1.5, '#a04b34')).join('')).join('');
      for (const [a, b] of [[-165, -122], [122, 165], [7, 51]]) { for (let x = a; x < b; x += 7) s += R(x, -40, 1, 40, '#a04b34'); for (let y = 6; y < 36; y += 7) s += R(a, -y, b - a, 1, '#a04b34'); }
    }
    if (has(G, 'denkan') && !has(G, 'kabekata')) for (const x of [-145, 28, 143]) s += `<path d="M${x}-46V-14" stroke="#f08a24" stroke-width="3.4"/>` + R(x - 5, -16, 10, 10, '#5d5f70', 'rx="1.5"');
    if (has(G, 'kabekata')) {
      s += col.map((x) => R(x - 12, -34, 24, 34, '#d8a55a') + R(x - 12, -12, 24, 3, '#8a5a2f') + R(x - 12, -26, 24, 3, '#8a5a2f')).join('');
      for (const [a, b] of [[-160, -127], [127, 160], [12, 46]]) s += R(a, -34, b - a, 34, '#e3b671') + R(a, -12, b - a, 3, '#8a5a2f') + R(a, -26, b - a, 3, '#8a5a2f');
      if (!has(G, 'yukakata')) s += col.map((x) => [-6, 0, 6].map((d) => R(x + d - 0.9, -46, 1.8, 12, '#8a3d2a')).join('')).join('');
    }
    if (has(G, 'yukakata')) { for (let x = -178; x <= 178; x += 14) s += R(x, -34, 2.4, 34, '#e0ab09'); s += R(-184, -40, 368, 6, '#d8a55a') + R(-184, -35, 368, 1.6, '#8a5a2f') + R(-188, -50, 5, 16, '#d8a55a') + R(183, -50, 5, 16, '#d8a55a'); }
    if (has(G, 'yukahai')) { s += R(-182, -43, 364, 1.6, '#8a3d2a') + R(-182, -48, 364, 1.6, '#8a3d2a'); for (let x = -180; x < 182; x += 6) s += R(x, -48, 1.2, 6, '#a04b34'); s += col.map((x) => [-6, -2, 2, 6].map((d) => R(x + d - 0.9, -66, 1.8, 26, '#8a3d2a')).join('')).join(''); }
    if (has(G, 'kensa') && G.screen !== 'rebar') s += R(196, -52, 2.5, 52, '#6b4630') + P('M198-52h34l-7 9l7 9h-34z', '#1f7a4d') + T(212, -39, '合格', 11, '#fff');
    return s;
  }
  function building(G, v) {
    let s = '', base = 0;
    for (let i = 0; i < G.floors; i++) {
      const k = v.crushed === i ? 0.22 : 1;
      s += `<g data-storey="${i}" data-base="${base}" transform="translate(0 ${-base}) scale(1 ${k})"><g class="${v.fresh === i ? 'drop' : ''}">${storey(i, G)}`
        + (v.cracks && v.cracks.includes(i) ? crack(i * 13 + 2, v.big) : '') + (v.leak && i === G.floors - 1 ? drip(9) : '') + (v.drain && i === 1 ? drip(31) + R(-60, -5, 120, 4, '#3d86b8') : '') + (v.rust && i === 0 ? stain(5) : '') + (v.tile && i >= 2 ? fallen(i * 3) : '') + '</g></g>';
      base += H * k;
    }
    if (G.floors === Logic.FLOORS) {
      s += `<g data-roof data-base="${base}" transform="translate(0 ${-base})">` + R(-HALF - 7, -8, HALF * 2 + 14, 9, has(G, 'tile') ? '#faf5e8' : '#cfcbc0') + (has(G, 'bousui') ? R(-HALF, -11, HALF * 2, 4, '#3c4a44') : '') + R(90, -32, 54, 25, '#c9c1b0') + R(120, -32, 24, 25, '#0002')
        + (has(G, 'haikan') ? R(-120, -26, 6, 19, '#8b8d92') + R(-90, -26, 6, 19, '#8b8d92') + R(-126, -44, 48, 22, '#8fc0cc', 'rx="5"') : '') + '</g>';
    } else if (G.floors) { s += `<g transform="translate(0 ${-base})">`; for (let x = -174; x <= 176; x += 14) s += R(x, -22 - (Math.round(x / 14) % 2 ? 6 : 0), 2.4, 28, '#8a3d2a'); s += '</g>'; }
    if (G.floors && !has(G, 'ashiba') && !G.future) {
      const t = -base - 24; for (const x of [-208, -190, 186, 204]) s += R(x, t, 3.4, -t, '#8b8d92');
      for (let y = t + 8; y < -4; y += 18) s += R(-209, y, 24, 3, '#b98d62') + R(185, y, 24, 3, '#b98d62') + `<path d="M-206 ${y}l16 18M188 ${y}l16 18" stroke="#8b8d92" stroke-width="1.4"/>`;
    }
    if (v.tile) s += [-150, -90, 20, 80, 140].map((x) => P(`M${x}-2l9-6l7 4l-4 5z`, '#f1e7d2', 'stroke="#8f8a7e"')).join('');
    return `<g id="house" transform="rotate(${v.tilt || 0})">${s}</g>`;
  }
  function crane(G) {
    if (G.future || !(G.phase === 'frame' || G.floors) || has(G, 'ashiba')) return '';
    const top = -(Math.max(G.floors, 1) * H + 92);
    let s = '';
    for (let y = 0; y > top; y -= 18) s += R(232, y - 18, 16, 18, (y / 18) % 2 ? '#fffdf4' : '#d9382a') + `<path d="M232 ${y}L248 ${y - 18}" stroke="#22201c" stroke-width="1.5"/>`;
    for (let x = 0; x < 13; x++) s += R(278 - x * 24 - 24, top - 12, 24, 10, x % 2 ? '#fffdf4' : '#d9382a');
    return s + R(226, top - 20, 28, 26, '#ffd02e') + R(229, top - 15, 11, 11, '#7fb4c2') + R(260, top - 14, 22, 26, '#5d5f70') + `<path d="M240 ${top - 44}L-20 ${top - 12}M240 ${top - 44}L272 ${top - 12}" stroke="#22201c" stroke-width="2" fill="none"/>` + R(238, top - 46, 4, 28, '#22201c')
      + `<g class="bob"><path d="M0 ${top - 2}V${top + 30}" stroke="#22201c" stroke-width="2"/>${P(`M-14 ${top + 30}H14L8 ${top + 48}H-8Z`, '#5d5f70')}</g>`;
  }

  // ---- 組み立て ----
  svg.innerHTML = `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb3c9"/><stop offset=".65" stop-color="#b9dcd4"/><stop offset="1" stop-color="#fbe7bd"/></linearGradient>
    <linearGradient id="gray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b8591"/><stop offset="1" stop-color="#c3cbc6"/></linearGradient>
    <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8674f"/><stop offset=".6" stop-color="#f2a765"/><stop offset="1" stop-color="#ffdf9e"/></linearGradient>
    <pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#ffd02e" opacity=".2"/><rect width="4" height="12" fill="#ffd02e" opacity=".45"/></pattern></defs>
    <rect id="air" x="-1700" y="-1000" width="3400" height="1002" fill="url(#sky)"/>
    <g>${cloud(-250, -255, 1)}${cloud(190, -330, 1.2)}${cloud(470, -230, 0.9)}${cloud(-560, -330, 1.4)}</g>
    <g id="shaker"><g>${city(3, 0, 60, 175, '#a5cdca')}${city(50, 0, 34, 105, '#7fb0b4', '#a5cdca')}</g>
    <g>${house(-352, '#f3e2bd', '#2f6d80')}${house(-470, '#e9d3c0', '#9c4632')}${house(292, '#f6ead2', '#9c4632')}${house(420, '#dfe3d4', '#4b5a68')}${tree(-245, 0.9, '#5f8f45', '#4a7638')}${tree(272, 0.8, '#6d9b4a', '#527f3b')}${tree(-590, 1.1, '#5f8f45', '#4a7638')}</g>
    <g id="earth"></g><g id="works"></g></g><g id="wet"></g>`;
  const $ = (id) => svg.querySelector('#' + id);
  let rainOn = '';
  function rain(on) {
    if (on === rainOn) return; rainOn = on;
    let s = ''; if (on) for (let k = 0; k < 130; k++) { const x = -600 + hash(k) * 1240, y = -480 + hash(k + 0.5) * 420; s += `M${x} ${y}l-6 24`; }
    $('wet').innerHTML = on ? `<g class="rain"><path d="${s}" stroke="#eaf6fa" stroke-width="2.4" opacity=".75"/></g>` : '';
  }

  // カメラ：場面ごとに見る範囲を変える
  let cam = null, camGoal = null, camT = 0;
  function look(G, deep) {
    const n = Math.max(G.floors, 1), low = [-240, -40, 480, 268];
    let v = [-236, -(n * H + 78), 472, n * H + 78 + (deep ? 235 : 100)];
    if (G.title) v = [-240, -365, 480, 440]; else if (G.screen === 'log') v = low; else if (G.screen === 'piles') v = [-240, -100, 480, 330];
    else if (G.phase === 'ground') v = [-272, -90, 512, 190]; else if (G.phase === 'frame' && !G.floors) v = [-250, -170, 540, 225]; else if (!G.future) v = [-250, -(n * H + 150), 536, n * H + 210];
    if (!cam || calm.matches) { cam = camGoal = v; svg.setAttribute('viewBox', v.join(' ')); return; }
    if (v.join() === camGoal.join()) return;
    camGoal = v; const from = cam.slice(), t0 = performance.now(), id = ++camT;
    (function step(t) {
      if (id !== camT) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 800)), e = 1 - Math.pow(1 - k, 3);
      cam = from.map((a, i) => a + (camGoal[i] - a) * e); svg.setAttribute('viewBox', cam.map((c) => c.toFixed(1)).join(' '));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  // opt: {rain, sky, view:{fresh, cracks, leak, drain, rust, tile, tilt, crushed, big, deep}}
  function draw(G, opt = {}) {
    const v = opt.view || {};
    $('air').setAttribute('fill', `url(#${opt.rain ? 'gray' : opt.sky || 'sky'})`);
    $('earth').innerHTML = ground(G);
    let s = '';
    if (G.screen === 'log' || G.screen === 'piles') s += LX.map((_, k) => boring(G, k, G.screen === 'log' && k === G.logIdx)).join('');
    if (G.screen === 'log') { /* 設計の段階なので、敷地はまだ空き地 */ } else s += site(G) + crane(G) + frameWork(G) + building(G, v);
    $('works').innerHTML = s;
    rain(!!opt.rain); look(G, v.deep);
  }

  // ---- 地震：階ごとの「危なさ」に応じて、階をせん断変形させる ----
  function quake(G, step, tilt, done) {
    const house = $('house'), st = [...house.querySelectorAll('[data-storey]')], roof = house.querySelector('[data-roof]'), shaker = $('shaker');
    const dur = calm.matches ? 300 : 3200, t0 = performance.now(), power = calm.matches ? 0 : step.S;
    (function tick(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / dur)), env = Math.sin(Math.PI * Math.min(1, k * 1.15 > 1 ? 1 : k * 1.15)) , s = (t - t0) / 1000;
      const gx = Math.sin(s * 31) * 3.5 * power * env + Math.sin(s * 47) * 2 * power * env;
      shaker.setAttribute('transform', `translate(${gx.toFixed(2)} ${(Math.sin(s * 39) * 1.6 * power * env).toFixed(2)})`);
      let off = 0;
      st.forEach((g, i) => {
        const d = Math.sin(s * 10.5 - i * 0.28) * env * power * Math.min(15, 2.5 + 9 * step.ratios[i]);
        g.setAttribute('transform', `matrix(1 0 ${(-d / H).toFixed(4)} 1 ${off.toFixed(2)} ${-g.dataset.base})`);
        off += d;
      });
      if (roof) roof.setAttribute('transform', `translate(${off.toFixed(2)} ${-roof.dataset.base})`);
      if (k < 1) requestAnimationFrame(tick); else { shaker.removeAttribute('transform'); done(); }
    })(t0);
  }

  window.Scene = { draw, quake };
})();
