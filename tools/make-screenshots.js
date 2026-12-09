// Makes the App Store screenshots in store/screenshots: node tools/make-screenshots.js
const { chromium } = require('playwright');
const fs = require('fs');
const RAW = require('os').tmpdir() + '/tenfold-raw/'; fs.mkdirSync(RAW, { recursive: true });
const OUT = require('path').join(__dirname, '../store/screenshots/');
const URL = 'file://' + require('path').join(__dirname, '../index.html');
const DEV = { iphone: { w: 440, h: 956, s: 3 }, "iphone63": { w: 402, h: 874, s: 3 } };   // 6.9" iPhone 1320x2868, 6.3" iPhone 1206x2622
const ymd = d => d.toISOString().slice(0, 10);
function baseState(upto, partial) {
  const stars = {}, dates = {};
  for (let c = 0; c < upto; c++) { for (let l = 0; l < 10; l++) stars[c + '-' + l] = (c * 7 + l) % 5 ? 3 : 2; dates[c] = ymd(new Date(Date.UTC(2026, 10, 2 + c * 2))); }
  for (let l = 0; l < partial; l++) stars[upto + '-' + l] = 3;
  const daily = {}, ontime = {};
  const now = new Date(), loc = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  for (let k = 1; k <= 14; k++) { const d = loc(new Date(now.getFullYear(), now.getMonth(), now.getDate() - k)); daily[d] = 3; ontime[d] = 1; }
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return { stars, stampDates: dates, daily, ontime, best: 4820, sound: false, vibe: false, seen: { rules: 1, ch0: 1 }, expAt: 1000,
    badges: { 'Warming up': '2026-11-27', 'Week warrior': '2026-12-01' }, bank: { adds: 2, h: 9 }, freezes: 1, frozen: {},
    ev: { wk: loc(mon), n: 34, got: 3 }, hday: { d: loc(now), used: 0, extra: 0 } };
}
(async () => {
  const br = await chromium.launch();
  for (const [dev, D] of Object.entries(DEV)) {
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, deviceScaleFactor: D.s });
    await ctx.addInitScript(() => { setInterval(() => { const b = document.getElementById('popok'); if (b) b.click(); }, 300); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const load = async st => { await p.goto(URL); await p.evaluate(s => localStorage.setItem('tenfold.v1', JSON.stringify(s)), st); await p.reload(); await p.waitForTimeout(1200); };
    const snap = async n => { await p.waitForTimeout(400); await p.screenshot({ path: RAW + dev + '-' + n + '.png' }); };
    // 1 home: on Tokyo (stop 8)
    await load(baseState(7, 3)); await snap(1);
    // 2 game with a hint showing
    await p.click('#go'); await p.waitForTimeout(500);
    for (let i = 0; i < 3; i++) { const ok = await p.$('#ok, #play, .hardgo'); if (ok) { await ok.click(); await p.waitForTimeout(400); } }
    for (let r = 0; r < 5; r++) {
      await p.click('#hint'); await p.waitForTimeout(350);
      const hs = await p.$$eval('.cell.h', a => a.map(c => c.dataset.i)); if (hs.length < 2) break;
      await p.click('.cell[data-i="' + hs[0] + '"]'); await p.click('.cell[data-i="' + hs[1] + '"]'); await p.waitForTimeout(700);
    }
    await p.click('#hint'); await p.waitForTimeout(500);
    const pair = await p.$$eval('.cell.h', a => a.length); await snap(2);
    // 3 stamp ceremony for Sydney (index 8)
    await p.goto(URL);
    await p.evaluate(base => {
      const T = Tenfold, CH = 8, cfg = T.levelConfig(CH, 9), s = base;
      for (let l = 0; l < 9; l++) s.stars[CH + '-' + l] = 3;
      const cells = Array.from({ length: 27 }, (_, i) => [((i * 7) % 9) + 1, 0, 0, 0]); cells[0] = [5, 0, 0, 0]; cells[1] = [5, 0, 0, 0];
      const g = cfg.goals || {};
      s.saves = { [cfg.id]: { cfg, at: Date.now(), cells, st: { addsLeft: cfg.adds, gemsPending: 0, gemsGot: g.gems || 0, score: Math.max(g.score || 0, 900), rowsCleared: 5, pairs: 40, numsCleared: 9 }, hints: 0, time: cfg.timer || 0, refills: 0 } };
      localStorage.setItem('tenfold.v1', JSON.stringify(s));
    }, baseState(8, 0));
    await p.reload(); await p.waitForTimeout(600); await p.click('#resume'); await p.waitForTimeout(400);
    await p.click('.cell[data-i="0"]'); await p.click('.cell[data-i="1"]');
    await p.waitForSelector('.ceremony', { timeout: 6000 }); await p.waitForTimeout(1800); await snap(3);
    // 4 daily
    await load(baseState(7, 3)); await p.click('.tb[data-tab="daily"]'); await snap(4);
    // 5 passport
    await load(baseState(14, 2)); await p.click('.tb[data-tab="pass"]'); await snap(5);
    // 6 weekly event
    await load(baseState(7, 3)); await p.click('#evt'); await snap(6);
    console.log(dev, 'hint cells', pair, 'errors', errs);
    await ctx.close();
  }
  // compose
  const CAP = [['Match numbers.', 'Travel the world.'], ['Pair equal numbers', 'or ones that make 10'], ['Earn a passport stamp', 'in every city'],
    ['A new puzzle', 'every day'], ['30 hand-made cities,', 'then endless expeditions'], ['Weekly events', 'with new collectables']];
  const BG = [['#1f6f78', '#2a9d8f'], ['#e8553d', '#f08a5d'], ['#3d5a80', '#577590'], ['#c9a227', '#e0b84a'], ['#06a77d', '#2a9d8f'], ['#1f6f78', '#4ea8de']];
  const font = f => 'file://' + require('path').join(__dirname, '../node_modules') + '/@fontsource/fredoka/files/fredoka-latin-' + f + '-normal.woff2';
  for (const [dev, D] of Object.entries(DEV)) {
    const ctx = await br.newContext({ viewport: { width: D.w, height: D.h }, deviceScaleFactor: D.s }); const p = await ctx.newPage();
    const ip = dev === 'ipad', shotW = ip ? 0.66 : 0.80;
    for (let k = 1; k <= 6; k++) {
      const [a, b] = BG[k - 1];
      fs.writeFileSync(RAW + 'frame.html', `<html><head><style>@font-face{font-family:F;font-weight:600;src:url(${font(600)})}
        html,body{margin:0;width:100%;height:100%;overflow:hidden}
        body{background:linear-gradient(160deg,${a},${b});font-family:F;display:flex;flex-direction:column;align-items:center}
        h1{color:#fff;font-weight:600;font-size:${ip ? 60 : 36}px;line-height:1.12;text-align:center;margin:${ip ? 70 : 64}px 20px ${ip ? 44 : 30}px;text-shadow:0 2px 10px rgba(0,0,0,.18)}
        .ph{width:${shotW * 100}%;border-radius:${ip ? 34 : 30}px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.35);border:${ip ? 10 : 7}px solid #10181b;background:#10181b}
        .ph img{display:block;width:100%}
        .dots{position:absolute;inset:0;background:radial-gradient(circle at 15% 10%,rgba(255,255,255,.18) 0 60px,transparent 61px),radial-gradient(circle at 92% 30%,rgba(255,255,255,.12) 0 90px,transparent 91px);pointer-events:none}
      </style></head><body><div class="dots"></div><h1>${CAP[k - 1][0]}<br>${CAP[k - 1][1]}</h1><div class="ph"><img src="file://${RAW}${dev}-${k}.png"></div></body></html>`);
      await p.goto('file://' + RAW + 'frame.html'); await p.waitForTimeout(400);
      await p.screenshot({ path: OUT + dev + '-' + k + '.png' });
    }
    await ctx.close();
  }
  await br.close();
})();
