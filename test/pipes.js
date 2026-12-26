// 水道・配線の操作（押す・なぞる・戻す・キーボード・指）を確かめる: node test/pipes.js
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch();
  await Promise.all([[1100, 720, false], [375, 740, true]].map(async ([width, height, touch]) => {
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), errs = [];
    p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.claude = { hot: { snapshot(f) { window.state = f; }, ready(f) { addEventListener('load', () => {
      const L = Logic, G = L.newGame('hill', 77); G.flags.briefed = true; G.events = []; G.order = G.depth.slice();
      for (; G.pileIdx < 6; G.pileIdx++) L.drivePile(G);
      ['wall', 'std', 'std', 'std', 'open', 'open'].forEach((t) => { G.forecast = [0]; L.pour(G, t, 0); });
      L.planRooms(G); G.net.water = [{ c: 1, p: -1 }]; G.net.wire = [{ c: 4, p: -1 }]; G.screen = 'water'; f({ G, view: {} }); }); } } }; });
    await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(1000);
    const net = (k = 'water') => p.evaluate((k) => state().G.net[k], k), at = async (c) => { return p.evaluate((c) => { const r = document.querySelector(`[data-cell="${c}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, c); };
    const tap = async (c) => (touch ? p.touchscreen.tap(...await at(c)) : p.mouse.click(...await at(c)));
    // つながった所から 1→7→13→14→15 となぞると、その道どおりにのびる
    const way = [1, 7, 13, 14, 15];
    if (touch) {
      const s = await ctx.newCDPSession(p), send = async (type, c) => { const q = c === undefined ? [] : [{ x: (await at(c))[0], y: (await at(c))[1] }]; await s.send('Input.dispatchTouchEvent', { type, touchPoints: q }); };
      await send('touchStart', way[0]); for (const c of way.slice(1)) await send('touchMove', c); await send('touchEnd');
    } else { await p.mouse.move(...await at(way[0])); await p.mouse.down(); for (const c of way.slice(1)) await p.mouse.move(...await at(c), { steps: 4 }); await p.mouse.up(); }
    assert.deepEqual((await net()).map((x) => x.c), way, 'なぞった道と違う');
    await tap(33); let n = await net(); assert(n.some((x) => x.c === 33), '押したマスにつながらない');
    await p.click('#back'); assert.equal((await net()).length, 5, '押した分が1回で戻らない');
    await p.click('#back'); assert.equal((await net()).length, 1, 'なぞった分が1回で戻らない');
    await tap(1); assert.equal((await net()).length, 1, 'つながった所を押したら変わった');
    await p.locator('[data-cell="1"]').focus(); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Enter'); assert.equal((await net()).length, 2, 'キーボードでつながらない');
    assert(await p.locator('#next').isDisabled(), '途中なのに工事できる');
    await p.click('#auto'); n = await net(); n.forEach((x, i) => assert(x.p < 0 || n.slice(0, i).some((y) => y.c === x.p), '途切れている')); assert(await p.locator('#next').isEnabled());
    await p.click('#next'); assert.equal((await net('wire')).length, 1); await p.click('#auto'); await p.click('#next'); assert.match(await p.locator('#panel h2').innerText(), /壁をふさぐ/);
    assert.deepEqual(errs, []); console.log(touch ? '指' : 'マウス', 'OK');
  }));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
