// Makes the App Store header banner (3840x1646) in store/screenshots: node tools/make-header.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), D = require('os').tmpdir() + '/tenfold-hdr/'; fs.mkdirSync(D, { recursive: true });
const ROOT = path.join(__dirname, '..');
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 3 });
  await p.addInitScript(() => setInterval(() => { const b = document.getElementById('popok'); if (b) b.click(); }, 300));
  await p.goto('file://' + ROOT + '/index.html');
  const stars = {}; for (let c = 0; c < 15; c++) for (let l = 0; l < 10; l++) stars[c + '-' + l] = 3;
  await p.evaluate(s => localStorage.setItem('tenfold.v1', JSON.stringify({ stars: s, sound: false, vibe: false, seen: { rules: 1, ch0: 1 }, expAt: 1000 })), stars);
  await p.reload(); await p.waitForTimeout(800);
  await p.click('.tt[data-t="0"]'); await p.waitForTimeout(400);
  await p.addStyleTag({ content: '#app{max-width:none}.car{flex-wrap:wrap;overflow:visible}.pc{flex:0 0 320px;transform:none;opacity:1}.pcstamp{display:none}.tabbar{display:none!important}' });
  const picks = [2, 7, 8, 9, 11]; // Cairo, Tokyo, Sydney, Rio, New York
  for (const c of picks) await p.locator('.pc[data-ch="' + c + '"] .pcart').screenshot({ path: D + 'c' + c + '.png' });
  const font = 'file://' + ROOT + '/node_modules/@fontsource/fredoka/files/fredoka-latin-600-normal.woff2';
  const nfont = 'file://' + ROOT + '/node_modules/@fontsource/nunito/files/nunito-latin-800-normal.woff2';
  const tiles = [['7', '#fff', '#1d2a2e'], ['3', '#e8553d', '#fff'], ['5', '#fff', '#1d2a2e'], ['5', '#e0b84a', '#1d2a2e']];
  const cards = picks.map((c, k) => { const rot = [-9, -4, 0, 4, 9][k], y = [40, 14, 0, 14, 40][k];
    return `<div class="pc" style="transform:translateY(${y}px) rotate(${rot}deg);z-index:${k === 2 ? 3 : k === 1 || k === 3 ? 2 : 1}"><img src="file://${D}c${c}.png"></div>`; }).join('');
  fs.writeFileSync(D + 'h.html', `<html><head><style>
    @font-face{font-family:F;src:url(${font})}@font-face{font-family:N;font-weight:800;src:url(${nfont})}
    html,body{margin:0;width:1920px;height:823px;overflow:hidden}
    body{background:linear-gradient(160deg,#2a9d8f,#1f6f78 60%,#185a61);position:relative;font-family:F}
    .glow{position:absolute;border-radius:50%;background:rgba(255,255,255,.10)}
    .left{position:absolute;left:120px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center;color:#fff}
    .tiles{display:flex;gap:14px;margin-bottom:34px}
    .t{width:84px;height:84px;border-radius:22px;display:grid;place-items:center;font-size:54px;box-shadow:0 8px 0 rgba(0,0,0,.15)}
    h1{font-size:96px;line-height:.98;margin:0;font-weight:600}
    p{font-family:N;font-weight:800;font-size:34px;margin:24px 0 0;opacity:.92}
    .fan{position:absolute;right:70px;top:50%;transform:translateY(-50%);display:flex;align-items:center}
    .pc{width:236px;margin-left:-58px;border-radius:26px;overflow:hidden;border:7px solid #fff;box-shadow:0 26px 50px rgba(0,0,0,.35);background:#fff}
    .pc img{display:block;width:100%}
  </style></head><body>
    <div class="glow" style="width:520px;height:520px;left:-160px;top:-220px"></div><div class="glow" style="width:380px;height:380px;right:520px;bottom:-240px"></div>
    <div class="left"><div class="tiles">${tiles.map(([n, bg, fg], k) => `<div class="t" style="background:${bg};color:${fg};transform:rotate(${[-6, 4, -3, 5][k]}deg)">${n}</div>`).join('')}</div>
      <h1>Tenfold:<br>World Tour</h1><p>Match numbers. Travel the world.</p></div>
    <div class="fan">${cards}</div></body></html>`);
  const q = await br.newPage({ viewport: { width: 1920, height: 823 }, deviceScaleFactor: 2 });
  await q.goto('file://' + D + 'h.html'); await q.waitForTimeout(500);
  await q.screenshot({ path: ROOT + '/store/screenshots/header-3840x1646.png' });
  await br.close();
})();
