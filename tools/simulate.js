// Plays every level with a simple greedy bot to check difficulty. Usage: node tools/simulate.js
const T = require('../core.js');
function met(b, g) { return (!g.score || b.score >= g.score) && (!g.gems || b.gemsGot >= g.gems) && (!g.rows || b.rowsCleared >= g.rows) && (!g.nums || b.numsCleared >= g.nums) && (!g.clear || b.isEmpty()); }
function play(cfg, botSeed, smart) {
  const b = new T.Board(cfg), r = T.mulberry32(botSeed);
  for (let step = 0; step < 5000; step++) {
    if (met(b, cfg.goals)) return true;
    let mv = b.findMoves();
    if (!mv.length) { if (!b.addRows()) return false; continue; }
    let pick;
    if (smart) { // prefer gems, then distant matches
      mv.sort((x, y) => ((b.cells[y[0]].g + b.cells[y[1]].g) - (b.cells[x[0]].g + b.cells[x[1]].g)) || (b.lineOfSight(...y) - b.lineOfSight(...x)));
      pick = r() < 0.7 ? mv[0] : mv[Math.floor(r() * mv.length)];
    } else pick = mv[Math.floor(r() * mv.length)];
    const res = b.match(...pick); b.score += res.pts;
    if (res.fullRows.length) b.collapse(res.fullRows);
    if (b.isEmpty()) { if (met(b, cfg.goals)) return true; b.refill(); }   // the game deals fresh tiles when the board is cleared
  }
  return false;
}
const N = 40;
for (let ch = 0; ch < T.EXP + 30; ch = T.nextCh(ch)) {
  const row = [];
  for (let lv = 0; lv < 10; lv++) {
    const cfg = T.levelConfig(ch, lv); let w = 0;
    // each trial deals a fresh random board, as the game does on every attempt
    for (let s = 0; s < N; s++) w += play(Object.assign({}, cfg, { seed: T.hashStr(cfg.id + ':' + s) }), s * 7919 + 1, true);
    row.push(String(Math.round(100 * w / N)).padStart(3));
  }
  console.log(T.chapterDef(ch).name.padEnd(15), row.join(' '));
}
const days = ['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'];
console.log('Daily Mon..Sun ', days.map(d => { let w=0; for (let s=0;s<N;s++) w+=play(T.dailyConfig(d), s+1, true); return String(Math.round(100*w/N)).padStart(3); }).join(' '));
