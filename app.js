/* Tenfold UI: screens, game loop, progress. Rules live in core.js. */
{
  const T = window.Tenfold, COLS = T.COLS, $ = s => document.querySelector(s);
  const app = $('#app');
  const KEY = 'tenfold.v1';

  // ---------- saved progress (this browser only) ----------
  let S = { stars: {}, daily: {}, best: 0, sound: true, vibe: true, seen: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const totalStars = () => Object.values(S.stars).reduce((a, b) => a + b, 0);
  const starStr = n => '<b>' + '★'.repeat(n) + '</b>' + '★'.repeat(3 - n);
  const NCH = T.CHAPTERS.length, NLV = T.LEVELS_PER_CHAPTER;
  const lvUnlocked = (c, l) => (c === 0 && l === 0) || (l > 0 ? !!S.stars[c + '-' + (l - 1)] : !!S.stars[(c - 1) + '-' + (NLV - 1)]);
  const chStars = c => { let n = 0; for (let l = 0; l < NLV; l++) n += S.stars[c + '-' + l] || 0; return n; };
  function nextLevel() {
    for (let c = 0; c < NCH; c++) for (let l = 0; l < NLV; l++) if (!S.stars[c + '-' + l]) return [c, l];
    return [NCH - 1, NLV - 1];
  }
  function streak() {
    const d = new Date(); let n = 0;
    if (!S.daily[ymd(d)]) d.setDate(d.getDate() - 1);
    while (S.daily[ymd(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- sound & feel ----------
  let ac = null;
  function beep(f, dur, type, vol) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f; g.gain.value = vol || 0.08;
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) {}
  }
  const buzz = ms => { if (S.vibe && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1600); }

  const GEM = '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z" fill="#14a3c7"/><path d="M2 9h20M9 3l3 18 3-18" stroke="#fff" stroke-opacity=".5" fill="none"/></svg>';
  const GLOBE = '<svg class="globe" viewBox="0 0 100 100" fill="none" stroke="#fff" stroke-width="3"><circle cx="50" cy="50" r="44"/><ellipse cx="50" cy="50" rx="20" ry="44"/><path d="M6 50h88M14 28h72M14 72h72"/></svg>';

  // ---------- modal ----------
  function modal(html, onClose) {
    closeModal();
    const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
    m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    m.addEventListener('click', e => { if (e.target === m && onClose) { closeModal(); onClose(); } });
    document.body.appendChild(m);
    const f = m.querySelector('.btn'); if (f) f.focus();
    return m;
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }
  const RULES = '<ol class="rules">' +
    '<li>Tap two numbers that are <b>equal</b> (7 and 7) or that <b>add up to the target</b> (usually 10: 3 and 7).</li>' +
    '<li>They must touch side by side, up/down or diagonally, or have only cleared tiles between them.</li>' +
    '<li>The last number of a row also connects to the first number of the next row.</li>' +
    '<li>Stuck? <b>Add rows</b> copies every remaining number to the bottom. You only get a few.</li>' +
    '<li>Clear a whole row for a bonus. Far-apart pairs and quick combos score more.</li>' +
    '<li><b>Gems</b> (blue frame) are collected by clearing their tile. <b>Padlocks</b> open when a neighbouring tile is cleared.</li>' +
    '<li>Finish the tour to unlock <b>Tour II</b>, where every level has its own maths rule: sums, differences, times tables, multiples and doubles.</li></ol>' +
    '<div class="mini"><span class="s">3</span><span class="c">5</span><span class="s">7</span></div>';
  function help() { modal('<h2>How to play</h2>' + RULES + '<div class="row"><button class="btn" id="ok">Got it</button></div>', () => {}); $('#ok').onclick = closeModal; }
  function settings() {
    const draw = () => {
      modal('<h2>Settings</h2>' +
        '<button class="set" id="snd">Sound <span>' + (S.sound ? 'On' : 'Off') + '</span></button>' +
        '<button class="set" id="vib">Vibration <span>' + (S.vibe ? 'On' : 'Off') + '</span></button>' +
        '<button class="set" id="rst" style="color:var(--coral)">Erase all progress</button>' +
        '<p>Progress is saved in this browser on this device.</p><div class="row"><button class="btn" id="ok">Done</button></div>', () => home());
      $('#snd').onclick = () => { S.sound = !S.sound; save(); draw(); };
      $('#vib').onclick = () => { S.vibe = !S.vibe; save(); draw(); };
      let armed = false;
      $('#rst').onclick = e => {
        if (!armed) { armed = true; e.currentTarget.textContent = 'Tap again to erase everything'; return; }
        S = { stars: {}, daily: {}, best: 0, sound: S.sound, vibe: S.vibe, seen: {} }; save(); closeModal(); home();
      };
      $('#ok').onclick = () => { closeModal(); home(); };
    };
    draw();
  }

  // ---------- home ----------
  function home() {
    stopGame();
    const [nc, nl] = nextLevel(), C = T.CHAPTERS[nc], td = today();
    const T1 = T.TOUR1, inT2 = nc >= T1, stopN = inT2 ? nc - T1 + 1 : nc + 1;
    const stampsAll = T.CHAPTERS.map((c, i) => {
      const open = lvUnlocked(i, 0);
      return '<button class="stamp' + (open ? '' : ' locked') + '" style="--h:' + c.hue + '" data-ch="' + i + '"' + (open ? '' : ' disabled') + '>' +
        '<small>Stop ' + (i % T1 + 1) + ' · ' + c.country + '</small><h3>' + c.name + '</h3>' +
        '<span class="st">' + (open ? '★ ' + chStars(i) + '/' + NLV * 3 : 'Locked') + '</span></button>';
    });
    const t1Done = S.stars[(T1 - 1) + '-' + (NLV - 1)];
    app.innerHTML =
      '<div class="top"><h1>Tenfold</h1><span class="chip">★ ' + totalStars() + '</span>' +
      '<button class="ib" id="help" aria-label="How to play">?</button><button class="ib" id="set" aria-label="Settings">⚙</button></div>' +
      '<section class="hero">' + GLOBE + '<small>' + (inT2 ? 'World Tour II' : 'World tour') + ' · stop ' + stopN + ' of ' + T1 + '</small><h2>' + C.name + ' ' + (nl + 1) + '</h2>' +
      '<p>' + C.intro + '</p><button class="btn" id="go">Play next level</button></section>' +
      '<div class="cards"><button class="card" id="daily"><small>' + (S.daily[td] ? 'Done today ✓' : 'Today’s puzzle') + '</small><h3>Daily challenge</h3><small>Streak: ' + streak() + ' day' + (streak() === 1 ? '' : 's') + '</small></button>' +
      '<button class="card" id="endless"><small>Best ' + S.best + '</small><h3>Endless</h3><small>How long can you last?</small></button></div>' +
      '<h2 class="sec">World tour</h2><div class="stamps">' + stampsAll.slice(0, T1).join('') + '</div>' +
      '<h2 class="sec">World Tour II · Maths masters</h2>' +
      (t1Done ? '' : '<p class="intro" style="--h:var(--teal)">Finish Antarctica to unlock 15 new cities where every level has its own maths rule.</p>') +
      '<div class="stamps">' + stampsAll.slice(T1).join('') + '</div>';
    $('#go').onclick = () => startLevel(T.levelConfig(nc, nl));
    $('#daily').onclick = () => daily(0);
    $('#endless').onclick = () => startGame(T.endlessConfig((Math.random() * 1e9) | 0));
    $('#help').onclick = help; $('#set').onclick = settings;
    app.querySelectorAll('.stamp').forEach(b => b.onclick = () => chapter(+b.dataset.ch));
    if (!S.seen.rules) { S.seen.rules = 1; save(); help(); }
  }

  function chapter(c) {
    stopGame();
    const C = T.CHAPTERS[c];
    let lv = '';
    for (let l = 0; l < NLV; l++) {
      const s = S.stars[c + '-' + l] || 0, open = lvUnlocked(c, l), boss = l === NLV - 1;
      lv += '<button class="lv' + (boss ? ' boss' : '') + '" data-l="' + l + '"' + (open ? '' : ' disabled') + ' aria-label="Level ' + (l + 1) + '">' +
        (boss ? 'B' : l + 1) + '<small>' + (open ? '★'.repeat(s) || '·' : '🔒') + '</small></button>';
    }
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>' + C.name + '</h1><span class="chip">★ ' + chStars(c) + '/' + NLV * 3 + '</span></div>' +
      '<p class="intro" style="--h:' + C.hue + '">' + C.intro + ' Level 10 is a boss level.' + (C.tour === 2 ? ' Check each level’s rule before you play.' : '') + '</p><div class="levels" style="--h:' + C.hue + '">' + lv + '</div>';
    $('#back').onclick = home;
    app.querySelectorAll('.lv').forEach(b => b.onclick = () => startLevel(T.levelConfig(c, +b.dataset.l)));
  }

  // ---------- daily calendar ----------
  function daily(off) {
    stopGame();
    const now = new Date(), m = new Date(now.getFullYear(), now.getMonth() + off, 1);
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), lead = (m.getDay() + 6) % 7, td = today();
    const earliest = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => '<div class="dow">' + d + '</div>').join('') + '<div></div>'.repeat(lead);
    let done = 0;
    for (let d = 1; d <= days; d++) {
      const ds = ymd(new Date(m.getFullYear(), m.getMonth(), d)), ok = !!S.daily[ds], future = ds > td;
      if (ok) done++;
      cells += '<button class="day' + (ok ? ' done' : '') + (ds === td ? ' today' : '') + '" data-d="' + ds + '"' + (future ? ' disabled' : '') + '>' + d + '</button>';
    }
    const tiers = [['Bronze', 7], ['Silver', 15], ['Gold', days]];
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Daily challenge</h1><span class="chip">🔥 ' + streak() + '</span></div>' +
      '<div class="calhead"><button class="ib" id="prev" aria-label="Previous month"' + (m <= earliest ? ' disabled' : '') + '>‹</button><h2>' +
      m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) + '</h2><button class="ib" id="next" aria-label="Next month"' + (off >= 0 ? ' disabled' : '') + '>›</button></div>' +
      '<div class="cal">' + cells + '</div>' +
      '<div class="trophies">' + tiers.map(t => '<span class="trophy' + (done >= t[1] ? ' won' : '') + '">' + t[0] + ' · ' + t[1] + ' days</span>').join('') + '</div>' +
      '<div class="pad"><button class="btn wide" id="play">' + (S.daily[td] ? 'Replay today' : 'Play today') + '</button>' +
      '<p style="color:var(--mut);text-align:center">Puzzles get tougher from Monday to Sunday. Catch up on any missed day.</p></div>';
    $('#back').onclick = home;
    $('#prev').onclick = () => daily(off - 1); $('#next').onclick = () => daily(off + 1);
    $('#play').onclick = () => startGame(T.dailyConfig(td));
    app.querySelectorAll('.day:not([disabled])').forEach(b => b.onclick = () => startGame(T.dailyConfig(b.dataset.d)));
  }

  // ---------- game ----------
  let G = null;
  function stopGame() { if (G) { clearInterval(G.tick); G = null; } closeModal(); }

  function startLevel(cfg) {
    const C = T.CHAPTERS[cfg.chapter];
    if (cfg.level === 0 && !S.seen['ch' + cfg.chapter]) {
      S.seen['ch' + cfg.chapter] = 1; save();
      modal('<small>Stop ' + (cfg.chapter + 1) + ' · ' + C.country + '</small><h2>Welcome to ' + C.name + '</h2><p>' + C.intro + '</p><div class="row"><button class="btn" id="ok">Let’s go</button></div>');
      $('#ok').onclick = () => startGame(cfg);
      return;
    }
    startGame(cfg);
  }

  function startGame(cfg) {
    stopGame();
    G = { cfg, b: new T.Board(cfg), sel: null, hints: cfg.hints, time: cfg.timer, combo: 0, lastT: 0, over: false, refills: 0 };
    const back = cfg.daily ? () => daily(0) : cfg.endless ? home : () => chapter(cfg.chapter);
    G.back = back;
    app.innerHTML = '<div class="game">' +
      '<div class="gbar"><button class="ib" id="quit" aria-label="Leave level">←</button><span class="t">' + cfg.title + (cfg.boss ? ' · Boss' : '') + '</span>' +
      '<span class="chip" id="score">0</span></div>' +
      '<div class="goals" id="goals"></div>' +
      '<div class="boardwrap" id="wrap"><div class="board" id="board"></div></div>' +
      '<div class="bbar"><button class="btn alt" id="hint">Hint<span class="badge" id="hn"></span></button>' +
      '<button class="btn" id="add">Add rows<span class="badge" id="an"></span></button></div></div>';
    $('#board').onclick = e => { const c = e.target.closest('.cell'); if (c) tap(+c.dataset.i); };
    $('#hint').onclick = hint; $('#add').onclick = addRows;
    $('#quit').onclick = () => {
      if (G.over) return back();
      modal('<h2>Leave level?</h2><p>Your progress in this level will be lost.</p><div class="row"><button class="btn alt" id="stay">Keep playing</button><button class="btn" id="leave">Leave</button></div>', () => {});
      $('#stay').onclick = closeModal; $('#leave').onclick = () => { if (cfg.endless) endEndless(); else back(); };
    };
    if (cfg.timer) G.tick = setInterval(() => {
      if (!G || G.over || document.hidden || $('#modal')) return;
      G.time--; hud();
      if (G.time <= 10 && G.time > 0) beep(880, .05, 'square', .03);
      if (G.time <= 0) lose('Time’s up!');
    }, 1000);
    drawBoard(); hud(); checkStuck();
    if (cfg.tour === 2) ruleCard(cfg);
  }
  function ruleCard(cfg) {
    const ex = T.ruleExamples(cfg.rules).slice(0, 6).join(', ');
    modal('<small>' + cfg.title + '</small><h2>This level’s rule</h2><p style="font-size:20px;color:var(--ink);font-weight:800">Match numbers that are equal, or that ' +
      T.rulesLabel(cfg.rules).slice(5) + '.</p><p>Examples: ' + ex + '</p><div class="row"><button class="btn" id="ok">Start</button></div>');
    $('#ok').onclick = closeModal;
  }

  function goalsMet() {
    const g = G.cfg.goals, b = G.b;
    if (G.cfg.endless) return false;
    return (!g.score || b.score >= g.score) && (!g.gems || b.gemsGot >= g.gems) && (!g.rows || b.rowsCleared >= g.rows);
  }

  function hud(bumpKey) {
    const b = G.b, g = G.cfg.goals, ch = [];
    ch.push('<span class="chip tgt">' + T.rulesLabel(b.rules) + '</span>');
    if (g.gems) ch.push('<span class="chip' + (b.gemsGot >= g.gems ? ' done' : '') + (bumpKey === 'gems' ? ' bump' : '') + '">' + GEM + Math.min(b.gemsGot, g.gems) + '/' + g.gems + '</span>');
    if (g.score) ch.push('<span class="chip' + (b.score >= g.score ? ' done' : '') + '">Score ' + Math.min(b.score, g.score) + '/' + g.score + '</span>');
    if (g.rows) ch.push('<span class="chip' + (b.rowsCleared >= g.rows ? ' done' : '') + (bumpKey === 'rows' ? ' bump' : '') + '">Rows ' + Math.min(b.rowsCleared, g.rows) + '/' + g.rows + '</span>');
    if (G.cfg.timer) { const t = Math.max(0, G.time); ch.push('<span class="chip"' + (t <= 20 ? ' style="color:var(--coral)"' : '') + '>⏱ ' + Math.floor(t / 60) + ':' + pad(t % 60) + '</span>'); }
    if (G.combo > 1) ch.push('<span class="combo">Combo ×' + mult().toFixed(2).replace(/\.?0+$/, '') + '</span>');
    $('#goals').innerHTML = ch.join('');
    $('#score').textContent = b.score;
    $('#hn').textContent = G.hints; $('#an').textContent = b.addsLeft;
    $('#hint').disabled = !G.hints || G.over; $('#add').disabled = !b.addsLeft || G.over;
  }
  const mult = () => 1 + Math.min(G.combo - 1, 4) * 0.125;

  function drawBoard(fx) {
    const b = G.b; fx = fx || {};
    let h = '';
    b.cells.forEach((x, i) => {
      let cls = 'cell';
      if (x.c) cls += ' c'; else { if (x.g) cls += ' g'; if (x.l) cls += ' l'; }
      if (i === G.sel) cls += ' s';
      if (fx[i]) cls += ' ' + fx[i];
      h += '<button class="' + cls + '" data-i="' + i + '" aria-label="' + x.v + (x.c ? ' cleared' : x.l ? ' locked' : x.g ? ' gem' : '') + '">' + x.v + '</button>';
    });
    $('#board').innerHTML = h;
  }

  function tap(i) {
    if (!G || G.over) return;
    const b = G.b, x = b.cells[i];
    if (!x || x.c) return;
    if (x.l) { toast('Locked: clear a neighbour first'); beep(160, .12, 'triangle'); drawBoard({ [i]: 'x' }); return; }
    if (G.sel === null) { G.sel = i; beep(520, .05); drawBoard(); return; }
    if (G.sel === i) { G.sel = null; drawBoard(); return; }
    const a = G.sel;
    if (b.canPair(a, i)) return doMatch(a, i);
    if (b.valuesMatch(b.cells[a].v, x.v)) toast('Not connected: something is in the way');
    else toast('Must be ' + T.rulesLabel(b.rules).replace('= or', 'equal, or'));
    beep(160, .12, 'triangle'); buzz(40);
    G.sel = null; drawBoard({ [a]: 'x', [i]: 'x' });
  }

  function doMatch(i, j) {
    const b = G.b, now = Date.now();
    G.combo = now - G.lastT < 2500 ? G.combo + 1 : 1; G.lastT = now;
    const res = b.match(i, j), pts = Math.round(res.pts * mult());
    b.score += pts; G.sel = null;
    beep(600 + Math.min(G.combo, 6) * 80, .1); if (res.gems) setTimeout(() => beep(1320, .15), 90);
    if (res.fullRows.length) setTimeout(() => beep(990, .2, 'triangle'), 120);
    buzz(15);
    drawBoard({ [i]: 'pop', [j]: 'pop' });
    hud(res.gems ? 'gems' : null);
    if (pts >= 10) toast('+' + pts + (res.fullRows.length ? ' · row cleared!' : ''));
    const after = () => {
      if (!G) return;
      if (res.fullRows.length) { b.collapse(res.fullRows); drawBoard(); hud('rows'); }
      if (goalsMet()) return win();
      if (b.isEmpty()) {
        G.refills++; b.refill();
        if (G.cfg.endless) b.addsLeft++;
        toast(G.cfg.endless ? 'Board cleared! +1 add' : 'Board cleared! Fresh tiles');
        drawBoard(); hud();
      }
      checkStuck();
    };
    if (res.fullRows.length) setTimeout(after, 280); else after();
  }

  function checkStuck() {
    const b = G.b, g = G.cfg.goals;
    if (g.gems && b.gemsGot + b.gemsOnBoard() + b.gemsPending < g.gems) return lose('Not enough gems left to collect.');
    const stuck = !b.findMoves(1).length;
    $('#add').classList.toggle('pulse', stuck && b.addsLeft > 0);
    if (stuck && !b.addsLeft) G.cfg.endless ? endEndless() : lose('No moves left and no rows to add.');
    else if (stuck) toast('No moves: add rows');
  }

  function addRows() {
    if (!G || G.over || !G.b.addRows()) return;
    beep(330, .15, 'triangle'); G.sel = null;
    drawBoard(); hud();
    const w = $('#wrap'); w.scrollTo({ top: w.scrollHeight, behavior: 'smooth' });
    checkStuck();
  }

  function hint() {
    if (!G || G.over || !G.hints) return;
    const b = G.b, mv = b.findMoves();
    if (!mv.length) { toast('No pairs: add rows'); $('#add').classList.add('pulse'); return; }
    mv.sort((x, y) => (b.cells[y[0]].g + b.cells[y[1]].g) - (b.cells[x[0]].g + b.cells[x[1]].g));
    const [p, q] = mv[0]; G.hints--; G.sel = null;
    drawBoard({ [p]: 'h', [q]: 'h' }); hud();
    const el = $('#board').children[p]; if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function win() {
    G.over = true; hud();
    const cfg = G.cfg, b = G.b;
    let stars = b.addsLeft >= Math.ceil(cfg.adds / 2) ? 3 : b.addsLeft >= 1 ? 2 : 1;
    if (cfg.timer && G.time < cfg.timer * 0.2) stars = Math.min(stars, 2);
    [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => beep(f, .18), k * 110)); buzz([30, 40, 30]);
    let next = null, title = 'Level complete!';
    if (cfg.daily) { S.daily[cfg.daily] = Math.max(S.daily[cfg.daily] || 0, stars); title = 'Daily complete!'; }
    else {
      S.stars[cfg.id] = Math.max(S.stars[cfg.id] || 0, stars);
      if (cfg.level < NLV - 1) next = [cfg.chapter, cfg.level + 1];
      else if (cfg.chapter < NCH - 1) {
        next = [cfg.chapter + 1, 0];
        title = cfg.chapter === T.TOUR1 - 1 ? 'World tour complete! Tour II unlocked' : T.CHAPTERS[cfg.chapter].name + ' stamped!';
      } else title = 'Maths master! Both tours complete';
    }
    save();
    setTimeout(() => {
      modal('<h2>' + title + '</h2><div class="stars">' + starStr(stars) + '</div><p>Score ' + b.score + ' · ' + b.pairs + ' pairs · ' + b.addsLeft + ' adds to spare' +
        (cfg.daily ? '<br>Streak: ' + streak() + ' day' + (streak() === 1 ? '' : 's') : '') + '</p>' +
        '<div class="row"><button class="btn alt" id="again">Replay</button>' + (next ? '<button class="btn" id="next">Next</button>' : '<button class="btn" id="done">Done</button>') + '</div>');
      $('#again').onclick = () => startGame(cfg);
      if (next) $('#next').onclick = () => startLevel(T.levelConfig(next[0], next[1])); else $('#done').onclick = G.back;
    }, 450);
  }

  function lose(why) {
    if (G.over) return;
    G.over = true; hud(); beep(220, .3, 'sawtooth', .05); buzz(120);
    const back = G.back, cfg = G.cfg;
    setTimeout(() => {
      modal('<h2>So close!</h2><p>' + why + '</p><div class="row"><button class="btn alt" id="out">Leave</button><button class="btn" id="again">Try again</button></div>');
      $('#again').onclick = () => startGame(cfg); $('#out').onclick = back;
    }, 400);
  }

  function endEndless() {
    G.over = true; hud();
    const s = G.b.score, rec = s > S.best; if (rec) { S.best = s; save(); }
    modal('<h2>' + (rec ? 'New best!' : 'Game over') + '</h2><p>Score ' + s + ' · best ' + S.best + '</p><div class="row"><button class="btn alt" id="out">Home</button><button class="btn" id="again">Play again</button></div>');
    $('#out').onclick = home; $('#again').onclick = () => startGame(T.endlessConfig((Math.random() * 1e9) | 0));
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal') && !G) closeModal(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  }
  home();
}
