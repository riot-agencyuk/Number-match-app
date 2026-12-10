// Game Center achievement artwork: 21 badges, 1024x1024 PNG, no transparency.
// Usage: node tools/make-achievement-art.js   (writes store/achievements/<id>.png)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '../store/achievements/');
const K = { teal: '#1f6f78', coral: '#ef5b3f', sun: '#f6b93b', gem: '#14a3c7', ok: '#2f9e6a', plum: '#7a4e9c', fire: '#e8772e', ink: '#1d2b2f', cream: '#fffdf8' };
const dark = c => ({ [K.teal]: '#17575e', [K.coral]: '#c9462d', [K.sun]: '#d99a1f', [K.gem]: '#0f7f9c', [K.ok]: '#227a51', [K.plum]: '#5d3a78', [K.fire]: '#c25e1b' })[c];

// small symbols drawn above the number, centred on (0,0), about 150px wide
const SYM = {
  stamp: c => `<circle r="70" fill="none" stroke="${c}" stroke-width="16" stroke-dasharray="18 14"/><circle r="38" fill="${c}"/>`,
  globe: c => `<circle r="72" fill="none" stroke="${c}" stroke-width="16"/><ellipse rx="32" ry="72" fill="none" stroke="${c}" stroke-width="14"/><path d="M-72 0h144M-62-36h124M-62 36h124" stroke="${c}" stroke-width="12"/>`,
  star: c => `<path d="M0-78 22-26 78-24 34 12 50 68 0 36-50 68-34 12-78-24-22-26z" fill="${c}"/>`,
  cal: c => `<rect x="-70" y="-60" width="140" height="124" rx="22" fill="none" stroke="${c}" stroke-width="16"/><path d="M-70-18h140" stroke="${c}" stroke-width="16"/><path d="M-36-80v34M36-80v34" stroke="${c}" stroke-width="16" stroke-linecap="round"/>`,
  infinity: c => `<path d="M0 0c-30-44-90-44-90 0s60 44 90 0 90-44 90 0-60 44-90 0z" fill="none" stroke="${c}" stroke-width="18"/>`,
  cup: c => `<path d="M-56-66h112v40c0 50-26 76-56 76s-56-26-56-76z" fill="${c}"/><path d="M-56-50c-40 0-44 50 6 56M56-50c40 0 44 50-6 56" fill="none" stroke="${c}" stroke-width="12"/><rect x="-14" y="48" width="28" height="22" fill="${c}"/><rect x="-46" y="68" width="92" height="18" rx="8" fill="${c}"/>`,
  flame: c => `<path d="M0-84c34 40 70 70 70 116 0 42-32 64-70 64s-70-22-70-64c0-30 18-50 34-64 4 26 16 38 30 40-8-40 0-64 6-92z" fill="${c}"/>`,
  crown: c => `<path d="M-74 50-84-50-38-6 0-70 38-6 84-50 74 50z" fill="${c}"/>`
};
// id, background colour, symbol, big label
const A = [
  ['first_stamp', K.coral, 'stamp', '1'], ['globetrotter', K.coral, 'stamp', '5'], ['explorer', K.coral, 'stamp', '40'],
  ['world_traveller', K.teal, 'globe', 'I'], ['maths_master', K.teal, 'globe', 'II'],
  ['star_collector', K.sun, 'star', '100'], ['star_gazer', K.sun, 'star', '300'],
  ['daily_7', K.ok, 'cal', '7'], ['daily_30', K.ok, 'cal', '30'], ['daily_100', K.ok, 'cal', '100'],
  ['endless_1000', K.gem, 'infinity', '1K'], ['endless_3000', K.gem, 'infinity', '3K'],
  ['event_1', K.plum, 'cup', '1'], ['event_5', K.plum, 'crown', '5'],
  ['streak_3', K.fire, 'flame', '3'], ['streak_7', K.fire, 'flame', '7'], ['streak_14', K.fire, 'flame', '14'], ['streak_30', K.fire, 'flame', '30'],
  ['streak_60', K.fire, 'flame', '60'], ['streak_100', K.fire, 'flame', '100'], ['streak_365', K.fire, 'flame', '365']
];
const badge = ([id, bg, sym, label]) => {
  const d = dark(bg), fs = label.length >= 3 ? 190 : label.length === 2 ? 230 : 270;
  return `<svg width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${bg}"/>
  <g transform="translate(512 512)">
    <circle r="372" fill="${d}" transform="translate(0 22)"/>
    <circle r="372" fill="${K.cream}"/>
    <circle r="330" fill="none" stroke="${bg}" stroke-width="22"/>
    <g transform="translate(0 -150)">${SYM[sym](bg)}</g>
    <text y="${label.length >= 3 ? 150 : 170}" text-anchor="middle" font-size="${fs}" fill="${K.ink}">${label}</text>
  </g></svg>`;
};
(async () => {
  const br = await chromium.launch(); const p = await br.newPage({ viewport: { width: 1024, height: 1024 } });
  const head = `<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@700&display=swap" rel="stylesheet"><style>html,body{margin:0;width:1024px;height:1024px;overflow:hidden}svg{display:block}text{font-family:Fredoka,sans-serif;font-weight:700}</style></head><body>`;
  for (const a of A) {
    const f = path.join(OUT, '_tmp.html'); fs.writeFileSync(f, head + badge(a) + '</body></html>');
    await p.goto('file://' + f); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
    await p.screenshot({ path: OUT + a[0] + '.png' });
  }
  fs.unlinkSync(path.join(OUT, '_tmp.html')); await br.close(); console.log('wrote', A.length, 'badges');
})();
