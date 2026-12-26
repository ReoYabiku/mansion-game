// 現場の断面図を SVG で描くファイル。G（ゲームの状態）を読むだけで、書き換えない
(function () {
  const svg = document.getElementById('scene');
  const X = [-150, -90, -30, 30, 90, 150], SEG = 24, H = 36, HALF = 180, NAMES = 'ABCDEF';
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

  const strataY = (i, j, d) => (j === 0 ? 16 : j === 1 ? 16 + (d * SEG - 16) * 0.55 : d * SEG); // 表土・粘土・砂の境目
  function soilPath(depth, j) {
    const pts = depth.map((d, i) => [X[i], strataY(i, j, d)]);
    const a = pts[0], b = pts[pts.length - 1];
    let s = `M-1700 ${a[1] + 14}L-260 ${a[1] + 8}`;
    const all = [[-260, a[1] + 8], ...pts, [260, b[1] + 8]];
    for (let i = 1; i < all.length; i++) { const p = all[i - 1], q = all[i], m = (p[0] + q[0]) / 2; s += `C${m} ${p[1]} ${m} ${q[1]} ${q[0]} ${q[1]}`; }
    return s + `L1700 ${b[1] + 14}V900H-1700Z`;
  }
  const SOIL = ['#6a4431', '#b0663f', '#dba45f', '#5d5f70'];

  function pebbles(depth) {
    let s = '';
    for (let k = 0; k < 90; k++) {
      const x = -430 + hash(k) * 860, i = Math.max(0, Math.min(5, Math.round((x + 150) / 60))), y = depth[i] * SEG + 22 + hash(k + 0.3) * 150, r = 4 + hash(k + 0.7) * 8;
      s += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="${hash(k + 0.9) > 0.5 ? '#74778a' : '#4c4e5e'}"/>`;
    }
    return s;
  }

  function core(G, i, fresh) {
    const d = G.depth[i], x = X[i] - 15;
    return `<g class="${fresh ? 'dig' : ''}">${R(x - 3, 0, 36, d * SEG + 27, '#2c1d14')}`
      + R(x, 0, 30, 16, SOIL[0]) + R(x, 16, 30, strataY(i, 1, d) - 16, SOIL[1]) + R(x, strataY(i, 1, d), 30, d * SEG - strataY(i, 1, d), SOIL[2])
      + R(x, d * SEG, 30, 24, SOIL[3]) + R(x, 0, 7, d * SEG + 24, '#fff2')
      + R(x - 7, d * SEG - 2, 44, 4, '#ffd02e') + `</g>`
      + `<g>${R(X[i] - 23, d * SEG + 5, 46, 20, '#22201c', 'rx="4"')}${T(X[i], d * SEG + 20, d * 3 + 'm', 15, '#ffd02e')}</g>`;
  }
  const rig = (x) => `<g transform="translate(${x} 0)">${P('M-16 0L-3-58H3L16 0H11L0-46L-11 0Z', '#d9382a')}${R(-2, -66, 4, 68, '#3b3b3b')}${R(-12, -14, 24, 9, '#ffd02e')}${R(-8, -30, 16, 4, '#a5281d')}</g>`;

  function ground(G) {
    const show = G.screen !== 'survey' && G.screen !== 'plan' && G.screen !== 'order' && G.screen !== 'drive';
    let s = '';
    if (show) s += R(-1700, 0, 3400, 900, SOIL[0]) + P(soilPath(G.depth, 0), SOIL[1]) + P(soilPath(G.depth, 1), SOIL[2]) + P(soilPath(G.depth, 2), SOIL[3]) + pebbles(G.depth);
    else {
      s += R(-1700, 0, 3400, 900, '#8d5538') + R(-1700, 0, 3400, 16, SOIL[0]);
      for (let k = 0; k < 170; k++) { const x = -560 + hash(k + 40) * 1120, y = 30 + hash(k + 41) * 330; s += `<path d="M${x} ${y}q9-5 18 0" stroke="${k % 2 ? '#7a4730' : '#a06545'}" stroke-width="3" fill="none" stroke-linecap="round"/>`; }
      for (let m = 6; m <= 30; m += 6) s += `<path d="M-206 ${m * 8}H206" stroke="#fff4" stroke-width="1.2" stroke-dasharray="3 6"/>` + T(-212, m * 8 + 5, m + 'm', 14, '#ffe9d2', 'style="text-anchor:end"');
    }
    s += P('M-1700-5H1700V6H-1700Z', '#77a04c') + P('M-215-6H215V5H-215Z', '#b98d62');
    return s;
  }

  function bandShape(G) {
    const b = X.map((_, i) => Logic.band(G, i)), top = b.map((v, i) => `${X[i]} ${v[0] * SEG}`), bot = b.map((v, i) => `${X[i]} ${v[1] * SEG}`).reverse();
    return `<path d="M${top.join('L')}L${bot.join('L')}Z" fill="url(#hatch)" stroke="#ffd02e" stroke-width="2.5" stroke-dasharray="7 5" stroke-linejoin="round"/>`;
  }

  function piles(G) {
    let s = '';
    const ordering = G.screen === 'order';
    if (ordering) G.order.forEach((n, i) => { s += R(X[i] - 7, 0, 14, n * SEG, '#fffdf4', 'opacity=".55"') + R(X[i] - 7, 0, 14, n * SEG, 'none', 'stroke="#fff" stroke-width="2"'); });
    G.piles.forEach((p, i) => {
      if (!p) return;
      const d = G.depth[i] * SEG, now = G.screen === 'drive' && i === G.pileIdx, len = Math.min(p.len * SEG, d);
      if (G.screen === 'drive') s += core(G, i, false);
      s += `<g ${now && !p.spliced && !p.seen ? `class="drive" style="--up:${-len - 10}px"` : ''}>`
        + R(X[i] - 8, now ? -p.cut * SEG : 0, 16, len + (now ? p.cut * SEG : 0), '#d8d5cb') + R(X[i] + 2, now ? -p.cut * SEG : 0, 6, len + (now ? p.cut * SEG : 0), '#aeaba2')
        + (p.spliced ? R(X[i] - 11, len - p.spliced * SEG - 4, 22, 8, '#d9382a') : '') + '</g>';
      if (p.short && !p.injected) s += `<path d="M${X[i]} ${len + 3}V${d - 2}" stroke="${p.settled ? '#d9382a' : '#ffb3a3'}" stroke-width="4" stroke-dasharray="5 4"/>`;
      if (p.injected) s += `<ellipse cx="${X[i]}" cy="${len + p.injected * SEG / 2}" rx="20" ry="${p.injected * SEG / 2 + 4}" fill="#e8e4d6"/>`;
      if (now && p.cut) s += `<path d="M${X[i] - 18}-2H${X[i] + 18}" stroke="#d9382a" stroke-width="4"/>`;
    });
    return s;
  }

  // ---- 建物。各階は独立したグループなので、揺れに合わせて階ごとに変形できる ----
  const HAIR = ['#2c2320', '#6b4226', '#c9c5bd', '#3c2f52'], CLOTH = ['#d9382a', '#2f7f93', '#ffd02e', '#6f8f3f', '#b3588a'];
  const person = (x, y, k) => `<g>${R(x - 5, y - 9, 10, 10, CLOTH[Math.floor(hash(k) * 5)], 'rx="3"')}<circle cx="${x}" cy="${y - 13}" r="5" fill="#f2c79c"/>${P(`M${x - 5.5} ${y - 13}a5.5 5.5 0 0 1 11 0q-5-4-11 0`, HAIR[Math.floor(hash(k + 0.4) * 4)])}</g>`;
  function storey(f, i, lived) {
    const c = f.type === 'wall' ? ['#c4694b', '#a9553b'] : f.type === 'std' ? ['#f1e7d2', '#dccfb4'] : ['#e4ded0', '#c9c1b0'];
    let s = R(-HALF, -H, HALF * 2, H, f.type === 'open' ? '#35586a' : c[0]);
    for (let b = 0; b < 6; b++) {
      const x = -HALF + b * 60, k = i * 7 + b, lit = lived && hash(k) > 0.35, home = lived && hash(k + 0.6) > 0.55;
      if (f.type === 'open' && i === 0) {
        s += R(x + 4, -26, 52, 26, lived ? '#ffe39a' : '#7fa9b5') + (b % 3 === 1 ? R(x + 20, -22, 20, 22, '#5a3a26') : R(x + 10, -9, 40, 9, '#b98d62')) + (home ? person(x + 46, 0, k) : '');
        for (let a = 0; a < 5; a++) s += R(x + 3 + a * 11, -34, 11, 9, a % 2 ? '#fff' : '#d9382a');
      } else if (f.type === 'open') {
        s += R(x + 3, -30, 54, 27, lit ? '#ffe39a' : '#a9d3dc') + P(`M${x + 12}-30h12l-18 27h-3v-14z`, '#fff6') + R(x + 29, -30, 2, 27, '#fff') + (home ? person(x + 16, -3, k) : '') + R(x + 2, -11, 56, 2, '#fff');
      } else if (f.type === 'std') {
        s += R(x + 11, -30, 38, 24, '#7a6a55') + R(x + 13, -28, 34, 22, lit ? '#ffe08f' : '#8fc0cc') + R(x + 29, -28, 2, 22, '#fff') + (home ? person(x + 38, -6, k) : '')
          + (lived && hash(k + 0.8) > 0.6 ? R(x + 12, -17, 9, 9, CLOTH[k % 5]) + R(x + 22, -17, 6, 8, '#fff') : '')
          + R(x + 5, -14, 50, 11, '#c9b994') + R(x + 5, -14, 50, 2.5, '#fff');
        if (i === 0 && b === 2) s += R(x + 8, -32, 44, 29, '#5a3a26') + R(x + 13, -28, 15, 25, '#a9d3dc') + R(x + 32, -28, 15, 25, '#a9d3dc');
      } else {
        for (let y = 0; y < 3; y++) s += R(x, -H + 9 + y * 9, 60, 1, '#0002');
        s += R(x + 22, -27, 17, 18, '#fff') + R(x + 24, -25, 13, 14, lit ? '#ffe08f' : '#6fa3b0') + (home ? `<circle cx="${x + 30}" cy="-15" r="4.5" fill="#f2c79c"/>` : '');
      }
      s += R(x - (b ? 3 : 0), -H, b ? 6 : 5, H, c[1]);
    }
    s += R(HALF - 5, -H, 5, H, c[1]) + R(70, -H, 110, H, '#22201c', 'opacity=".09"') + R(-HALF - 5, -H - 1, HALF * 2 + 10, 5, '#faf5e8') + R(-HALF - 5, -H + 4, HALF * 2 + 10, 2, '#0003');
    return s;
  }
  const crack = (seed, big) => {
    let s = '';
    for (let k = 0; k < (big ? 7 : 3); k++) { const x = -160 + hash(seed + k) * 310, l = hash(seed + k + 0.4) > 0.5 ? 1 : -1; s += `<path d="M${x}-34l${l * 7} 9l${-l * 5} 7l${l * 9} 8l${-l * 2} 8" stroke="#22201c" stroke-width="${big ? 3.6 : 2.2}" fill="none" stroke-linejoin="bevel"/>`; }
    return s;
  };
  const drip = (seed) => { let s = ''; for (let k = 0; k < 5; k++) { const x = -160 + hash(seed + k * 1.7) * 310; s += P(`M${x}-31q6 12 0 24q-6-12 0-24`, '#3d86b8') + `<circle cx="${x}" cy="-3" r="3.4" fill="#3d86b8"/>`; } return s; };

  function building(G, view) {
    const lived = !!G.future, st = view || {};
    let s = '', base = 0;
    G.floors.forEach((f, i) => {
      const crushed = st.crushed === i, k = crushed ? 0.22 : 1, newest = G.screen === 'frame' && i === G.floors.length - 1 && st.fresh;
      s += `<g data-storey="${i}" data-base="${base}" data-k="${k}" transform="translate(0 ${-base}) scale(1 ${k})"><g class="${newest ? 'drop' : ''}">${storey(f, i, lived)}`
        + (st.grades && st.grades[i] ? crack(i * 13 + 2, st.grades[i] >= 2) : '') + (st.leaks && st.leaks.includes(i) ? drip(i * 9 + 1) : '')
        + (f.rain && !lived ? P(`M-172-6q18-12 40-2t48-1v8h-88z`, '#4b7f9c', 'opacity=".6"') : '')
        + '</g></g>';
      base += H * k;
    });
    const n = G.floors.length;
    if (n && (lived || n >= G.floorsPlan)) s += `<g data-roof data-base="${base}" transform="translate(0 ${-base})">${R(-HALF - 7, -8, HALF * 2 + 14, 9, '#faf5e8')}${R(90, -32, 54, 25, '#c9c1b0')}${R(120, -32, 24, 25, '#0002')}${R(-120, -26, 6, 19, '#8b8d92')}${R(-90, -26, 6, 19, '#8b8d92')}${R(-126, -44, 48, 22, '#8fc0cc', 'rx="5"')}</g>`;
    else if (n || G.screen === 'frame') { // 工事中のてっぺん：鉄筋とシート
      s += `<g transform="translate(0 ${-base})">`;
      for (let x = -174; x <= 176; x += 14) s += R(x, -24 - (Math.round(x / 14) % 2 ? 6 : 0), 2.6, 30, '#8a3d2a');
      s += `<path d="M-176-12H178M-176-19H178" stroke="#a04b34" stroke-width="2"/></g>`;
    }
    if (!lived && G.screen === 'frame') {
      const t = -base - 26;
      s += R(-196, t, 5, -t, '#8b8d92') + R(191, t, 5, -t, '#8b8d92');
      for (let y = t + 8; y < -6; y += 18) s += R(-203, y, 14, 3, '#b98d62') + R(189, y, 14, 3, '#b98d62');
    }
    const tilt = st.tilt || 0;
    return `<g id="house" transform="rotate(${tilt})">${s}</g>`;
  }

  // ---- 壁を外した断面。水道と配線の工程と、設備のツケの場面で使う ----
  const CX = (c) => -HALF + 30 + (c % 6) * 60, CY = (c) => -(Math.floor(c / 6) * H + H / 2);
  const ROOM_NAME = { bed: '寝室', wet: '水まわり', live: '居間', shop: '店' };
  const ROOM = {
    bed: (x, y) => R(x, y, 60, H, '#b9c8e6') + R(x + 8, y + 5, 14, 12, '#3f4f7d') + `<circle cx="${x + 17}" cy="${y + 9}" r="2.6" fill="#ffe9a8"/>` + R(x + 22, y + 21, 33, 10, '#7a4b8c', 'rx="3"') + R(x + 45, y + 17, 9, 7, '#fff', 'rx="2"') + R(x + 53, y + 13, 4, 19, '#6b4226'),
    wet: (x, y) => R(x, y, 60, H, '#e4f3f1') + `<path d="M${x} ${y + 12}h60M${x} ${y + 23}h60M${x + 15} ${y}v36M${x + 30} ${y}v36M${x + 45} ${y}v36" stroke="#c0dedb" stroke-width="1"/>` + P(`M${x + 5} ${y + 20}h28v5q0 7-7 7h-14q-7 0-7-7z`, '#fff', 'stroke="#8fb5b3" stroke-width="1.5"') + P(`M${x + 44} ${y + 20}h12q0 7-5 8v4h-5z`, '#fff', 'stroke="#8fb5b3" stroke-width="1.5"') + R(x + 51, y + 11, 6, 10, '#fff', 'stroke="#8fb5b3" stroke-width="1.5"'),
    live: (x, y) => R(x, y, 60, H, '#f7dda6') + P(`M${x + 6} ${y + 32}v-13q0-3 4-3h22q4 0 4 3v13z`, '#c4694b') + R(x + 9, y + 24, 24, 8, '#dd8a6a', 'rx="2"') + R(x + 49, y + 13, 2, 19, '#6b4226') + P(`M${x + 44} ${y + 14}l3-8h6l3 8z`, '#fff8dc'),
    shop: (x, y) => R(x, y, 60, H, '#f4c9a3') + R(x + 5, y + 15, 50, 3, '#8a5a2f') + R(x + 5, y + 27, 50, 5, '#8a5a2f') + [0, 1, 2, 3, 4].map((k) => R(x + 8 + k * 10, y + 8, 6, 7, CLOTH[k]) + R(x + 8 + k * 10, y + 20, 6, 7, CLOTH[(k + 2) % 5])).join(''),
  };
  function interior(G, opt) {
    const v = opt.view || {}, step = G.screen, n = G.floors.length;
    let s = '';
    G.rooms.forEach((r, c) => { s += ROOM[r](CX(c) - 30, CY(c) - H / 2); });
    for (let i = 0; i <= n; i++) s += R(-HALF - 6, -i * H - 2.5, HALF * 2 + 12, 5, '#8f8a7e');
    s += R(-HALF - 6, -n * H, 7, n * H, '#8f8a7e') + R(HALF - 1, -n * H, 7, n * H, '#8f8a7e') + R(-2, -n * H, 4, n * H, '#a5a094');
    const D = { water: [-6, 5], wire: [9, -7] };
    const line = (k) => {
      const [dx, dy] = D[k];
      const d = G.net[k].map((x) => (x.p < 0 ? `M${CX(x.c) + dx} 34V${CY(x.c) + dy}` : `M${CX(x.p) + dx} ${CY(x.p) + dy}L${CX(x.c) + dx} ${CY(x.c) + dy}`)).join('');
      return k === 'water' ? `<path d="${d}" stroke="#123f63" stroke-width="9" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#46a5e0" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#bfe4fa" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
        : `<path d="${d}" stroke="#22201c" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="#ffd02e" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    if (v.dark) s += R(-HALF, -n * H, HALF * 2, n * H, '#101426', 'opacity=".68"');
    s += `<g ${step === 'wire' ? 'opacity=".6"' : ''}>${line('water')}</g>` + (step === 'water' ? '' : line('wire'));
    const q = Logic.inspect(G), tag = (c, t, col, dx = 0) => R(CX(c) - 13 + dx, CY(c) - 17, 26, 15, col, 'rx="4" stroke="#fff" stroke-width="1.5"') + T(CX(c) + dx, CY(c) - 5, t, 11.5, '#fff');
    if (step === 'water') { q.beds.forEach((c) => { s += tag(c, '音', '#d9382a', 14); }); q.long.forEach((c) => { s += tag(c, '横', '#b35a00', -14); }); }
    if (step === 'wire') q.cross.forEach((c) => { s += tag(c, '危', '#d9382a', -12); });
    if (step === 'fitout' && G.fit.wrap) q.beds.forEach((c) => { s += R(CX(c) - 13, CY(c) - 4, 14, 18, '#e9e2cf', 'rx="4" stroke="#8f8a7e" stroke-width="1.5"'); });
    if (step === 'fitout' && G.fit.hatch) G.net.water.forEach((x) => { s += R(CX(x.c) - 14, CY(x.c) - 3, 16, 16, 'none', 'stroke="#fff" stroke-width="2.5" stroke-dasharray="3 2"'); });
    if (step === 'water' || step === 'wire') Logic.goals(G, step).forEach((c) => {
      const ok = Logic.has(G, step, c), x = CX(c) + (step === 'water' ? 19 : -19), y = CY(c) - 6;
      s += `<circle cx="${x}" cy="${y}" r="8.5" fill="${ok ? '#1f7a4d' : '#fff'}" stroke="${ok ? '#fff' : '#d9382a'}" stroke-width="2.4"/>`
        + (ok ? `<path d="M${x - 4} ${y}l3 3.4l5-6" stroke="#fff" stroke-width="2.4" fill="none"/>` : step === 'water' ? P(`M${x} ${y - 5.5}q8 9.5 0 10.5q-8-1 0-10.5`, '#2f86c9') : P(`M${x + 1.5} ${y - 6}l-5 7h3.4l-1.4 5l5-7h-3.4z`, '#d79a00'));
    });
    (v.noisy || []).forEach((c) => { s += T(CX(c) + 13, CY(c) - 3, 'ゴボッ', 12, '#d9382a', 'stroke="#fff" stroke-width="3" paint-order="stroke"') + person(CX(c) + 16, CY(c) + 15, c); });
    (v.clogs || []).forEach((c) => { s += P(`M${CX(c) - 18} ${CY(c) + 14}q12-12 28 0z`, '#6d5a3a') + T(CX(c), CY(c) - 6, '詰まり', 12, '#d9382a', 'stroke="#fff" stroke-width="3" paint-order="stroke"'); });
    (v.burst || []).forEach((c) => { const x = CX(c) - 6, y = CY(c) + 5; s += P(`M${x} ${y}q-24-20-26 11q10-14 26-11q22-24 30 11q-12-16-30-11`, '#46a5e0', 'stroke="#123f63" stroke-width="1.5"') + P(`M${x - 24} ${CY(c) + 15}q28-9 60 0v2h-60z`, '#46a5e0'); });
    (v.spark || []).forEach((c) => { const x = CX(c), y = CY(c); s += P(`M${x} ${y - 20}l5 12l13-5l-7 12l11 8l-14 0l-3 12l-7-11l-13 5l6-12l-11-8l14-1z`, '#ffd02e', 'stroke="#d9382a" stroke-width="2.5" stroke-linejoin="round"'); });
    if (step === 'water' || step === 'wire') G.rooms.forEach((r, c) => { s += `<rect class="cell" data-cell="${c}" x="${CX(c) - 30}" y="${CY(c) - H / 2}" width="60" height="${H}" fill="transparent" tabindex="0" role="button" aria-label="${Math.floor(c / 6) + 1}階の左から${c % 6 + 1}番目、${ROOM_NAME[r]}${Logic.has(G, step, c) ? '、つながっている' : ''}"/>`; });
    return `<g transform="rotate(${v.tilt || 0})">${s}</g>`;
  }

  function crane(G) {
    if (G.screen !== 'frame' && G.screen !== 'check') return '';
    const top = -(G.floors.length * H + 104);
    let s = '';
    for (let y = 0; y > top; y -= 18) s += R(222, y - 18, 16, 18, (y / 18) % 2 ? '#fffdf4' : '#d9382a') + `<path d="M222 ${y}L238 ${y - 18}" stroke="#22201c" stroke-width="1.5"/>`;
    for (let x = 0; x < 13; x++) s += R(268 - x * 24 - 24, top - 12, 24, 10, x % 2 ? '#fffdf4' : '#d9382a');
    s += R(216, top - 20, 28, 26, '#ffd02e') + R(219, top - 15, 11, 11, '#7fb4c2') + R(250, top - 14, 22, 26, '#5d5f70') + `<path d="M230 ${top - 44}L-30 ${top - 12}M230 ${top - 44}L262 ${top - 12}" stroke="#22201c" stroke-width="2" fill="none"/>` + R(228, top - 46, 4, 28, '#22201c');
    s += `<g class="bob"><path d="M-10 ${top - 2}V${top + 34}" stroke="#22201c" stroke-width="2"/>${P(`M-24 ${top + 34}H4L-2 ${top + 54}H-18Z`, '#5d5f70')}</g>`;
    return s;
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
    const n = Math.max(G.floors.length, 2), cut = [-196, -(n * H + 12), 392, n * H + 54];
    const low = [-238, -92, 476, 372];
    const v = { title: [-240, -400, 480, 480], survey: low, plan: low, order: low, drive: [-238, -122, 476, 402],
      frame: [-246, -(n * H + 160), 530, n * H + 196], water: cut, wire: cut, fitout: cut, check: [-246, -(n * H + 160), 530, n * H + 230] }[G.screen] || [-236, -(n * H + 84), 472, n * H + 84 + (deep ? 285 : 130)];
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

  // opt: {fresh, freshHole, rain, sky, view:{grades,leaks,tilt,crushed}, onDrill}
  function draw(G, opt = {}) {
    $('air').setAttribute('fill', `url(#${opt.rain ? 'gray' : opt.sky || 'sky'})`);
    $('earth').innerHTML = ground(G);
    let s = '';
    if (['survey', 'plan', 'order'].includes(G.screen)) {
      s += bandShape(G);
      G.holes.forEach((i) => { s += core(G, i, i === opt.freshHole); });
      s += piles(G);
      X.forEach((x, i) => {
        const done = G.holes.includes(i);
        if (G.screen === 'survey' && !done) s += `<g class="hot" data-spot="${i}">${R(x - 29, -80, 58, 330, 'transparent')}<circle class="ring" cx="${x}" cy="-32" r="20" fill="#d9382a" stroke="#22201c" stroke-width="2.5"/>${P(`M${x - 7}-12h14l-7 11z`, '#22201c')}${T(x, -25, NAMES[i], 20, '#fff')}</g>`;
        else s += (done && G.screen === 'survey' ? rig(x) : '') + (G.screen === 'survey' ? '' : T(x, -14, NAMES[i], 18, '#22201c'));
      });
    } else {
      s += piles(G);
      if (G.screen === 'drive') X.forEach((x, i) => { if (i > G.pileIdx) s += T(x, -14, NAMES[i], 18, '#22201c'); });
      else s += R(-HALF - 12, 0, HALF * 2 + 24, 13, '#cfcabd') + R(-HALF - 12, 9, HALF * 2 + 24, 4, '#a5a094') + crane(G) + (['water', 'wire', 'fitout'].includes(G.screen) || (opt.view && opt.view.xray) ? interior(G, opt) : building(G, Object.assign({ fresh: opt.fresh }, opt.view)));
    }
    $('works').innerHTML = s;
    if (opt.onDrill) $('works').querySelectorAll('[data-spot]').forEach((e) => e.addEventListener('click', () => opt.onDrill(+e.dataset.spot)));
    onPipe = opt.onPipe || null;
    rain(!!opt.rain);
    look(G, opt.view && opt.view.deep);
  }

  // 管を引く操作。押すとそのマスまで、つながった所からなぞるとその道どおりにのびる
  let onPipe = null, trace = null;
  const cellAt = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY), c = t && t.closest && t.closest('[data-cell]'); return c ? +c.dataset.cell : -1; };
  svg.addEventListener('pointerdown', (e) => { if (!onPipe || trace) return; const c = cellAt(e); if (c < 0) return; trace = { id: e.pointerId, start: c, last: c, moved: false }; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', (e) => {
    if (!onPipe || !trace || e.pointerId !== trace.id) return;
    const c = cellAt(e); if (c < 0 || c === trace.last) return;
    if (onPipe('trace', c, trace.last, !trace.moved)) trace.moved = true;
    trace.last = c;
  });
  svg.addEventListener('pointerup', (e) => { if (trace && onPipe && e.pointerId === trace.id && !trace.moved && cellAt(e) === trace.start) onPipe('tap', trace.start); trace = null; });
  svg.addEventListener('pointercancel', () => { trace = null; });
  svg.addEventListener('keydown', (e) => {
    const t = e.target.closest('[data-cell]'); if (!t || !onPipe) return;
    const c = +t.dataset.cell, to = { ArrowUp: c + 6, ArrowDown: c - 6, ArrowLeft: c % 6 ? c - 1 : c, ArrowRight: c % 6 < 5 ? c + 1 : c }[e.key];
    if (to !== undefined) { e.preventDefault(); const x = svg.querySelector(`[data-cell="${to}"]`); if (x) x.focus(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPipe('tap', c); const x = svg.querySelector(`[data-cell="${c}"]`); if (x) x.focus(); }
  });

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

  window.Scene = { draw, quake, NAMES };
})();
