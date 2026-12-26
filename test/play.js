// ブラウザで最後まで自動で遊び、エラーとはみ出しを調べる: node test/play.js [保存先]
// 公開ページで試すとき: GAME_URL=https://... node test/play.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const out = process.argv[2], b = await chromium.launch(), errs = [], runs = [];
  for (const [name, w, h] of [['pc', 1280, 760], ['pane', 700, 820], ['phone', 375, 740]]) {
    for (const bad of [false, true]) runs.push((async () => {
      const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
      p.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && errs.push(name + ' ' + m.text()));
      await p.goto(process.env.GAME_URL || 'file://' + path.resolve(__dirname, '../index.html'));
      const shot = async (n) => out && p.screenshot({ path: `${out}/${name}-${bad ? 'bad' : 'good'}-${n}.png` });
      const wide = async (n) => { const o = await p.evaluate(() => { const st = document.querySelector('.stamp'); if (st) st.style.animation = 'none'; const b = document.getElementById('board'); return [document.documentElement.scrollWidth - innerWidth, b.scrollWidth - b.clientWidth]; }); if (o[0] > 0 || o[1] > 0) errs.push(`${name} ${n} はみ出し ${o}`); };
      await p.waitForTimeout(400); await shot('0title'); await wide('title');
      await p.click(`[data-job=${bad ? 'delta' : 'paddy'}]`); await p.click('#next'); await p.waitForTimeout(1000);
      if (!bad) { if (name === 'phone') await p.click('[data-hole="1"]'); else await p.locator('[data-spot="1"]').click({ position: { x: 25, y: 40 } }); await p.click('[data-hole="4"]'); await p.waitForTimeout(700); }
      await shot('1survey'); await wide('survey');
      await p.click('#next'); await shot('2plan'); if (bad) await p.click('[data-n="8"]'); await p.click('#next'); await p.waitForTimeout(300); await shot('3order'); await wide('order');
      if (bad) for (let i = 0; i < 6; i++) { await p.click(`[data-i="${i}"][data-v="-1"]`); }
      await p.click('#next');
      const seen = new Set(), t0 = Date.now(); let floor = 0;
      while (Date.now() - t0 < 75000) {
        const s = await p.evaluate(() => document.getElementById('panel').inert ? { h: document.querySelector('#panel h2')?.textContent } : ({ again: !!document.querySelector('#again'), day: !!document.querySelector('[data-d]'), fix: !!document.querySelector('#fix'), ev: !!document.querySelector('[data-c]'), k: !!document.querySelector('#panel [data-k]'), net: document.body.classList.contains('cut') ? document.querySelector('#panel h2').textContent.slice(0, 2) : '', next: !!document.querySelector('#next'), h: document.querySelector('#panel h2')?.textContent }));
        const key = s.again ? '9result' : s.net ? '6' + s.net : s.k && /壁/.test(s.h) ? '6fitout' : s.k ? '7check' : s.day ? '6frame' + (await p.locator('[data-storey]').count()) : s.fix ? '4short' : s.ev ? '5event' : s.next ? '8' + s.h.slice(0, 12).replace(/\s/g, '') : null;
        if (key && !seen.has(key)) { seen.add(key); await p.waitForTimeout(1000); await shot(key); await wide(key); }
        if (s.again) break;
        if (s.net) { // 最初の3か所は図を押してつなぎ、残りはまかせる
          if (!bad) for (let i = 0; i < 3; i++) { const c = await p.evaluate((w) => { const m = [...document.querySelectorAll('[data-cell]')].filter((e) => e.getAttribute('aria-label').endsWith(w)); return m.length ? m.at(-1).dataset.cell : null; }, s.net === '水道' ? '水まわり' : '居間'); if (c !== null) await p.locator(`[data-cell="${c}"]`).click(); }
          if (await p.locator('#auto:enabled').count()) await p.click('#auto'); await shot(key + 'done'); await wide(key); await p.click('#next'); }
        else if (s.fix) await p.click(bad ? '#skip' : '#fix');
        else if (s.day) { if (await p.locator('[data-d]:enabled').count()) errs.push(name + ' 選ぶ前に打つ日が押せる'); floor = await p.locator('[data-storey]').count(); await p.click(`[data-t=${bad ? 'open' : floor < 1 ? 'wall' : floor > 3 ? 'open' : 'std'}]`); await p.click(`[data-d="${bad ? 0 : await p.evaluate(() => { const v = [...document.querySelectorAll('[data-d] b')].map((x) => parseInt(x.textContent)); return v.indexOf(Math.min(...v)); })}"]`); }
        else if (s.ev) await p.locator(bad ? '[data-c]' : '[data-c="0"]').last().click();
        else if (s.next) await p.click('#next');
        else if (/地震/.test(s.h) && !seen.has('q' + s.h)) { seen.add('q' + s.h); await p.waitForTimeout(1500); await shot('quake' + seen.size); }
        await p.waitForTimeout(60);
      }
      if (!seen.has('9result')) errs.push(name + ' 最後まで進めなかった');
      console.log(name, bad ? '手抜き' : 'ていねい', await p.evaluate(() => document.querySelector('.nick')?.textContent + ' ' + document.querySelector('dd.sum')?.textContent + ' ' + document.querySelector('.stamp')?.textContent));
      if (out && name !== 'pane') { await p.evaluate(() => { document.getElementById('board').scrollTop = 1e4; }); await shot('9resultend'); }
      await p.close();
    })().catch((e) => errs.push(name + ' ' + e.message.split('\n')[0])));
  }
  await Promise.all(runs); await b.close(); console.log(errs.length ? errs.join('\n') : 'エラーなし'); process.exit(errs.length ? 1 : 0);
})();
