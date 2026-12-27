// ブラウザで最後まで自動で遊び、エラーとはみ出しを調べる: node test/play.js [保存先]
// 公開ページで試すとき: GAME_URL=https://... node test/play.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const out = process.argv[2], b = await chromium.launch(), errs = [], runs = [];
  for (const [name, width, height] of [['pc', 1280, 760], ['pane', 700, 820], ['phone', 375, 740]]) for (const good of [true, false]) runs.push((async () => {
    const p = await b.newPage({ viewport: { width, height } }), tag = `${name}-${good ? 'good' : 'bad'}`; p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errs.push(tag + ' ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && errs.push(tag + ' ' + m.text()));
    await p.addInitScript(() => { let f; window.claude = { hot: { snapshot(x) { f = x; }, ready(x) { x({}); } } }; window.state = () => f().G; });
    await p.goto(process.env.GAME_URL || 'file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(500);
    const seen = new Set(), t0 = Date.now();
    const snap = async (k) => { if (seen.has(k)) return; seen.add(k); if (out && good) { await p.waitForTimeout(k === 'result' ? 1200 : 700); await p.screenshot({ path: `${out}/${tag}-${k}.png` }); } else if (k === 'result') await p.waitForTimeout(1200); const o = await p.evaluate(() => { const b = document.getElementById('board'); return [document.documentElement.scrollWidth - innerWidth, b.scrollWidth - b.clientWidth]; }); if (o[0] > 0 || o[1] > 0) errs.push(`${tag} ${k} はみ出し ${o}`); };
    await snap('title'); await p.click(`[data-m=${good ? 'novice' : 'pro'}]`);
    while (Date.now() - t0 < 80000) {
      // いまの画面で「正しい手」を計算して、good なら正しく、bad なら検査をすべて通す
      const s = await p.evaluate(() => { const G = state(), L = Logic, q = (x) => !!document.querySelector('#panel ' + x); if (document.getElementById('panel').inert) return {};
        const r = { sc: G.screen, next: q('#next:enabled'), h: document.querySelector('#panel h2')?.textContent };
        if (q('[data-d]') && G.screen === 'log') r.click = `[data-d="${G.logs[G.logIdx].deep}"]`;
        else if (q('#dig')) r.click = G.piles[G.pileIdx].now < G.piles[G.pileIdx].real ? '#dig' : '#stop';
        else if (q('.tasks')) { const ph = G.screen === 'proc' ? 'proc' : G.phase, ok = L.left(G, ph).filter((k) => L.plan(G, [k]).ok), two = ph === 'finish' && ok.length > 1; r.click = (two ? ok.slice(0, 2) : ok.slice(0, 1)).map((k) => `[data-k="${k}"]`); r.wrong = L.left(G, ph).find((k) => !L.plan(G, [k]).ok); }
        else if (q('#yes')) { const x = G.batch.items[G.batch.i]; r.click = x.ok ? '#yes' : '#no'; r.pass = '#yes'; r.key = x.art + (x.wrong ? 'W' : ''); }
        else if (q('.week')) r.click = `[data-d="${G.forecast.findIndex((x) => x < 50)}"]`;
        else if (G.screen === 'strip' && q('[role=checkbox]')) r.click = L.STRIP.filter((x) => x.ok(G.strip.strength)).map((x) => `[data-k="${x.id}"]`);
        else if (q('.wall')) { r.wall = G.tiles.bad; } return r; });
      if (!s.sc) { if (/地震/.test(await p.evaluate(() => document.querySelector('#panel h2')?.textContent || '')) && !seen.has('quake')) { await p.waitForTimeout(1200); await snap('quake'); } await p.waitForTimeout(60); continue; }
      await snap(s.sc === 'result' ? 'result' : s.sc === 'years' ? 'y' + s.h.slice(0, 4).trim() : s.key ? 'art-' + s.key : s.sc + (s.click || s.wall ? '' : '-tell') + (s.sc === 'order' ? await p.evaluate(() => state().done.length) : ''));
      if (s.sc === 'result') break;
      if (s.wall) { await p.locator('[data-t="0"]').hover(); await p.mouse.down(); for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) { const r = await p.locator(`[data-t="${y * 7 + (y % 2 ? 6 - x : x)}"]`).boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); } await p.mouse.up(); const n = await p.evaluate(() => state().tiles.heard.length); if (n !== 28) errs.push(`${tag} なぞってたたけたのは${n}枚`); await p.screenshot(out ? { path: `${out}/${tag}-tiles2.png` } : {}); if (good) { await p.click('[data-m=mark]'); for (const i of s.wall) await p.click(`[data-t="${i}"]`); } await p.click('#next'); continue; }
      if (s.pass && !good) { await p.click('#yes'); continue; }
      if (s.wrong && !good && !seen.has('w' + s.wrong)) { seen.add('w' + s.wrong); await p.click(`[data-k="${s.wrong}"]`); await p.click('#next'); continue; }
      for (const c of [].concat(s.click || [])) await p.click(c);
      if (!s.click || Array.isArray(s.click)) await p.click('#next');
          }
    if (!seen.has('result')) errs.push(tag + ' 最後まで進めなかった ' + await p.evaluate(() => state().screen));
    else { const r = await p.evaluate(() => [document.querySelector('.score b').textContent, document.querySelector('.stamp').textContent, document.querySelector('dd.sum').textContent, state().notes.length]); console.log(tag, r.join(' '), good && r[0] !== '100%' ? '← 正しく遊んだのに満点でない' : ''); if (good && r[0] !== '100%') errs.push(tag + ' 満点にならない'); if (out) { await p.evaluate(() => { document.querySelectorAll('.review details').forEach((d, i) => { d.open = !i; }); document.getElementById('board').scrollTop = 620; }); await p.screenshot({ path: `${out}/${tag}-review.png` }); await p.click('#all'); await p.screenshot({ path: `${out}/${tag}-note.png` }); } }
    await p.close();
  })().catch((e) => errs.push(name + ' ' + good + ' ' + e.message.split('\n').slice(0, 3).join(' '))));
  await Promise.all(runs); await b.close(); console.log(errs.length ? [...new Set(errs)].join('\n') : 'エラーなし'); process.exit(errs.length ? 1 : 0);
})();
