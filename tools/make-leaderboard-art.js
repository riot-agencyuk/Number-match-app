// Game Center leaderboard artwork (1024x1024 PNG, no transparency). Usage: node tools/make-leaderboard-art.js
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '../store/leaderboards/');
const C = { teal: '#1f6f78', tealD: '#17575e', coral: '#ef5b3f', coralD: '#c9462d', sun: '#f6b93b', sunD: '#d99a1f', cream: '#fffdf8', ink: '#1d2b2f' };
const head = `<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=swap" rel="stylesheet">
<style>html,body{margin:0;width:1024px;height:1024px;overflow:hidden}svg{display:block}text{font-family:Fredoka,sans-serif;font-weight:700}</style></head><body>`;

// Weekly: a calendar page showing 7, with a dot for each day of the week.
const weekly = `<svg width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${C.coral}"/>
  <circle cx="512" cy="470" r="360" fill="#f26b51"/>
  <g transform="translate(232 196)">
    <rect x="0" y="22" width="560" height="620" rx="78" fill="${C.coralD}"/>
    <rect x="0" y="0" width="560" height="620" rx="78" fill="${C.cream}"/>
    <path d="M78 0h404a78 78 0 0 1 78 78v92H0V78A78 78 0 0 1 78 0z" fill="${C.teal}"/>
    <rect x="130" y="-40" width="44" height="110" rx="22" fill="${C.ink}"/>
    <rect x="386" y="-40" width="44" height="110" rx="22" fill="${C.ink}"/>
    <text x="280" y="500" text-anchor="middle" font-size="380" fill="${C.ink}">7</text>
    ${[0,1,2,3,4,5,6].map(i => `<circle cx="${100 + i * 60}" cy="565" r="18" fill="${i < 6 ? C.sun : C.coral}"/>`).join('')}
  </g>
</svg>`;

// All time: a gold trophy carrying a "10" tile.
const alltime = `<svg width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${C.teal}"/>
  <circle cx="512" cy="470" r="360" fill="#257c86"/>
  ${[[160,180],[870,210],[180,850],[860,840],[512,96]].map(([x,y]) => `<path transform="translate(${x} ${y})" d="M0-26 7-7 26 0 7 7 0 26-7 7-26 0-7-7z" fill="${C.sun}"/>`).join('')}
  <g transform="translate(512 520) scale(0.84) translate(0 -480)">
    <path d="M-250 230c-110 0-130 190 40 230" fill="none" stroke="${C.sunD}" stroke-width="44" stroke-linecap="round"/>
    <path d="M250 230c110 0 130 190-40 230" fill="none" stroke="${C.sunD}" stroke-width="44" stroke-linecap="round"/>
    <path d="M-250 190h500v120c0 170-110 260-250 260S-250 480-250 310z" fill="${C.sunD}" transform="translate(0 16)"/>
    <path d="M-250 190h500v120c0 170-110 260-250 260S-250 480-250 310z" fill="${C.sun}"/>
    <rect x="-60" y="560" width="120" height="110" fill="${C.sunD}"/>
    <rect x="-190" y="672" width="380" height="96" rx="30" fill="${C.tealD}"/>
    <rect x="-190" y="660" width="380" height="96" rx="30" fill="${C.ink}"/>
    <rect x="-150" y="236" width="300" height="250" rx="54" fill="${C.coralD}" transform="translate(0 14)"/>
    <rect x="-150" y="236" width="300" height="250" rx="54" fill="${C.cream}"/>
    <text x="0" y="430" text-anchor="middle" font-size="200" fill="${C.ink}">10</text>
  </g>
</svg>`;

(async () => {
  const br = await chromium.launch(); const p = await br.newPage({ viewport: { width: 1024, height: 1024 } });
  for (const [name, svg] of [['leaderboard-weekly', weekly], ['leaderboard-alltime', alltime]]) {
    const file = path.join(OUT, name + '.html');
    require('fs').writeFileSync(file, head + svg + '</body></html>');
    await p.goto('file://' + file); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + name + '.png', omitBackground: false });
    require('fs').unlinkSync(file);
    console.log('wrote', name + '.png', await p.evaluate(() => document.fonts.check('700 100px Fredoka')));
  }
  await br.close();
})();
