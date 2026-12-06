// Renders the source images @capacitor/assets needs (icon + splash) with Playwright.
const { chromium } = require('playwright');
const path = require('path'), root = path.join(__dirname, '..');
const font = 'data:font/woff2;base64,' + require('fs').readFileSync(path.join(root, 'www/fonts/fredoka-latin-700-normal.woff2')).toString('base64');
const tiles = (s) => `<div style="display:flex;gap:${s * .055}px">
  <div class="t" style="width:${s * .33}px;height:${s * .41}px;background:#fffdf8;color:#1d2b2f;font-size:${s * .3}px">3</div>
  <div class="t" style="width:${s * .33}px;height:${s * .41}px;background:#ef5b3f;color:#fff;font-size:${s * .3}px">7</div></div>`;
const page = (w, h, bg, body) => `<html><head><style>@font-face{font-family:F;src:url(${font})}
  body{margin:0;width:${w}px;height:${h}px;background:${bg};display:grid;place-items:center;font-family:F}
  .t{border-radius:18%;display:grid;place-items:center;box-shadow:0 ${w * .01}px 0 rgba(0,0,0,.18)}</style></head><body>${body}</body></html>`;
(async () => {
  const br = await chromium.launch();
  const shot = async (file, w, h, html, transparent) => {
    const p = await br.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(root, 'assets', file), omitBackground: !!transparent }); await p.close();
  };
  await shot('icon-only.png', 1024, 1024, page(1024, 1024, '#1f6f78', tiles(1180)));
  await shot('icon-foreground.png', 1024, 1024, page(1024, 1024, 'transparent', tiles(680)), true);
  await shot('icon-background.png', 1024, 1024, page(1024, 1024, '#1f6f78', ''));
  const splash = (bg) => page(2732, 2732, bg, `<div style="display:grid;justify-items:center;gap:60px">${tiles(900)}<div style="font-size:200px;color:#fff">Tenfold</div></div>`);
  await shot('splash.png', 2732, 2732, splash('#1f6f78'));
  await shot('splash-dark.png', 2732, 2732, splash('#0f1d21'));
  await br.close(); console.log('assets rendered');
})();
