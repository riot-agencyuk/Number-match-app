/* Tenfold UI: screens, game loop, progress. Rules live in core.js. */
{
  const T = window.Tenfold, COLS = T.COLS, $ = s => document.querySelector(s);
  const app = $('#app');
  const KEY = 'tenfold.v1';

  // ---------- saved progress (this browser only) ----------
  let S = { stars: {}, daily: {}, best: 0, sound: true, vibe: true, seen: {}, fails: {}, lb: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const totalStars = () => Object.values(S.stars).reduce((a, b) => a + b, 0);
  const starStr = n => '<b>' + '★'.repeat(n) + '</b>' + '★'.repeat(3 - n);
  const NLV = T.LEVELS_PER_CHAPTER, FIXED = T.FIXED, EXP = T.EXP, CH = c => T.chapterDef(c);
  // every chapter with a stamp, in tour order: hand-made tours, then expeditions
  const doneChapters = () => { const o = []; for (let c = 0; c < FIXED; c++) if (bossDone(c)) o.push(c); for (let c = EXP; bossDone(c); c++) o.push(c); return o; };
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bossDone = c => !!S.stars[c + '-' + (NLV - 1)];
  const lvUnlocked = (c, l) => (c === 0 && l === 0) || (l > 0 ? !!S.stars[c + '-' + (l - 1)] : !!S.stars[T.prevCh(c) + '-' + (NLV - 1)]);
  const chStars = c => { let n = 0; for (let l = 0; l < NLV; l++) n += S.stars[c + '-' + l] || 0; return n; };
  function nextLevel() {
    for (let c = 0; c < EXP + 100000; c = T.nextCh(c)) for (let l = 0; l < NLV; l++) if (!S.stars[c + '-' + l]) return [c, l];
    return [0, 0];
  }
  // ---------- daily streak & rewards ----------
  // A streak day = the daily puzzle finished ON that day (catching up later fills the calendar
  // but doesn't rebuild a streak) or a day covered by a streak freeze.
  function normalize() {
    if (!S.ontime) S.ontime = Object.assign({}, S.daily);
    S.frozen = S.frozen || {}; S.claimed = S.claimed || {}; S.badges = S.badges || {};
    if (!S.expAt) {
      const mv = o => { if (!o) return o; const r = {}; for (const [k, v] of Object.entries(o)) { const m = /^(\d+)(-.*)?$/.exec(k); r[m && +m[1] >= FIXED && +m[1] < EXP ? (+m[1] - FIXED + EXP) + (m[2] || '') : k] = v; } return r; };
      S.stars = mv(S.stars); S.fails = mv(S.fails); S.stampDates = mv(S.stampDates); S.saves = mv(S.saves);
      for (const sv of Object.values(S.saves || {})) if (sv.cfg && sv.cfg.chapter >= FIXED && sv.cfg.chapter < EXP) sv.stale = 1;
      for (const k in S.saves || {}) if (S.saves[k].stale) delete S.saves[k];
      S.expAt = EXP;
    }
    S.bank = S.bank || { adds: 0 }; delete S.bank.hints; S.bank.h = S.bank.h || 0; S.freezes = S.freezes || 0;
    S.hday = S.hday || { d: '', used: 0, extra: 0 };
  }
  normalize();
  const onStreak = ds => !!(S.ontime[ds] || S.frozen[ds]);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function streakInfo() {
    let d = new Date(), n = 0;
    if (!onStreak(ymd(d))) d = addDays(d, -1);
    let start = null;
    // frozen days keep the chain unbroken but don't add to the count
    while (onStreak(ymd(d))) { if (S.ontime[ymd(d)]) n++; start = ymd(d); d = addDays(d, -1); }
    return { n, start };
  }
  const streak = () => streakInfo().n;
  const MILESTONES = [
    { d: 3, daily: 1, adds: 1, badge: 'Warming up' },
    { d: 7, daily: 1, adds: 2, freeze: 1, badge: 'Week warrior' },
    { d: 14, adds: 3, freeze: 1, badge: 'Fortnight flame' },
    { d: 30, daily: 1, adds: 5, freeze: 2, badge: 'Monthly master' },
    { d: 60, adds: 6, freeze: 2, badge: 'Unstoppable' },
    { d: 100, daily: 1, adds: 10, freeze: 3, badge: 'Century club' },
    { d: 365, daily: 1, adds: 25, freeze: 5, badge: 'Year of numbers' }
  ];
  const MAX_FREEZES = 5;
  const rewardText = r => [r.daily && '+' + r.daily + ' daily hint' + (r.daily > 1 ? 's' : ''), r.today && '+' + r.today + ' hint' + (r.today > 1 ? 's' : '') + ' today', r.adds && '+' + r.adds + ' extra row' + (r.adds > 1 ? 's' : ''),
    r.freeze && r.freeze + ' streak freeze' + (r.freeze > 1 ? 's' : '')].filter(Boolean).join(', ');
  // Missed days: spend freezes to keep the streak alive (only if every missed day can be covered).
  function applyFreezes() {
    if (!S.freezes) return 0;
    const y = addDays(new Date(), -1);
    let d = y, gap = 0;
    while (!onStreak(ymd(d)) && gap <= S.freezes) { gap++; d = addDays(d, -1); }
    if (!gap || gap > S.freezes || !onStreak(ymd(d))) return 0;
    for (let k = 0; k < gap; k++) S.frozen[ymd(addDays(y, -k))] = 1;
    S.freezes -= gap; save();
    return gap;
  }
  // Called when today's daily is finished on the day. Returns what was earned.
  function claimStreakRewards() {
    const { n, start } = streakInfo(), got = { today: 0, daily: 0, adds: 0, freeze: 0, badges: [] };
    for (const m of MILESTONES) {
      const key = m.d + '@' + start;
      if (n >= m.d && !S.claimed[key]) {
        S.claimed[key] = 1;
        got.daily += m.daily || 0; got.adds += m.adds || 0; got.freeze += m.freeze || 0;
        if (!S.badges[m.badge]) { S.badges[m.badge] = ymd(new Date()); got.badges.push(m.badge); }
      }
    }
    // past 30 days: a freeze and 2 extra rows every 7 days
    if (n > 30 && (n - 30) % 7 === 0 && !S.claimed['w' + n + '@' + start]) { S.claimed['w' + n + '@' + start] = 1; got.freeze++; got.adds += 2; }
    hintDay().extra += got.today; S.bank.adds += got.adds;
    S.freezes = Math.min(MAX_FREEZES, S.freezes + got.freeze);
    save();
    return { n, got };
  }
  // ---------- hints ----------
  // Daily hints: a small fresh allowance each day (1, plus 1 per streak milestone reached). Unused ones expire at midnight.
  // Banked hints: won by finishing cities, beating hard levels and weekly event rewards. They keep.
  // Game hints: only from watching an ad, used in that game.
  function hintDay() { const td = today(); if (S.hday.d !== td) S.hday = { d: td, used: 0, extra: 0 }; return S.hday; }
  function dailyAllowance() { const n = streak(); return 1 + MILESTONES.filter(m => m.daily && n >= m.d).reduce((a, m) => a + m.daily, 0); }
  function todayHintsLeft() { const h = hintDay(); return Math.max(0, dailyAllowance() + h.extra - h.used); }
  function dailyHintsLeft() { return todayHintsLeft() + (S.bank.h || 0); }
  function giveHints(n) { S.bank.h = Math.min(99, (S.bank.h || 0) + n); }
  function nextMilestone(n) { return MILESTONES.find(m => m.d > n); }
  function streakPanel() {
    const n = streak(), nx = nextMilestone(n), prev = [...MILESTONES].reverse().find(m => m.d <= n), base = prev ? prev.d : 0;
    const pct = nx ? Math.round(100 * (n - base) / (nx.d - base)) : 100;
    const doneToday = !!S.ontime[today()];
    return '<section class="streak"><div class="flame"><span class="num">' + n + '</span><small>day streak</small></div>' +
      '<div class="sbody"><b>' + (doneToday ? 'Today done ✓ Come back tomorrow!' : n ? 'Play today to keep your streak!' : 'Finish today’s puzzle to start a streak') + '</b>' +
      (nx ? '<div class="bar"><i style="width:' + pct + '%"></i></div><small>' + (nx.d - n) + ' more day' + (nx.d - n === 1 ? '' : 's') + ' to <b>' + nx.badge + '</b>: ' + rewardText(nx) + '</small>' : '<small>You’ve reached every milestone. Legend!</small>') +
      '</div></section>' +
      '<div class="bank"><span class="chip">💡 ' + dailyHintsLeft() + ' hints</span><span class="chip">➕ ' + S.bank.adds + ' bonus rows</span><span class="chip">❄ ' + S.freezes + ' freeze' + (S.freezes === 1 ? '' : 's') + '</span></div><div style="height:14px"></div>';
  }
  function streakRewards() {
    const n = streak();
    return '<p class="lbsub" style="text-align:center">You get ' + dailyAllowance() + ' free hint' + (dailyAllowance() > 1 ? 's' : '') + ' a day (they don’t carry over). Win more by finishing cities (+3), beating hard levels (+1) and weekly event rewards; those keep. Out of hints? Watch a short ad. Bonus rows work once a level’s own run out. A freeze saves your streak if you miss a day.</p>' +
      '<h2 class="sec">Streak rewards</h2><ol class="miles">' + MILESTONES.map(m => {
        const got = !!S.badges[m.badge], cur = n >= m.d;
        return '<li class="' + (cur ? 'on' : got ? 'got' : '') + '"><span class="md">' + m.d + '</span><span class="mt"><b>' + m.badge + '</b><small>' + rewardText(m) + '</small></span><span class="ms">' + (cur ? '✓' : got ? '★' : '') + '</span></li>';
      }).join('') + '</ol>';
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
  // "Link" sound for a correct pair: a rising zip into a chime. Longer swoosh for far pairs, higher with combos.
  function tone(f0, f1, at, dur, type, vol) {
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function linkSound(far, combo) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const k = Math.pow(2, Math.min(combo - 1, 6) / 12), base = 420 * k, zip = far ? 0.2 : 0.11;
      tone(base, base * (far ? 3 : 2), 0, zip, 'triangle', 0.07);                 // zip
      tone(base * 2.5, base * 2.5, zip * 0.8, 0.28, 'sine', 0.06);                 // chime
      tone(base * 3.75, base * 3.75, zip * 0.8 + 0.04, 0.22, 'sine', 0.025);       // sparkle on top
    } catch (e) {}
  }
  // Inside the phone apps (Capacitor) use native haptics; in a browser fall back to vibrate.
  const NATIVE = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  const HAPTICS = NATIVE && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
  // Haptics by kind: tick (menus), match, bad (not a pair), big (bonus, stage, award), win, lose, stamp
  const BUZZ = { tick: ['i', 'LIGHT', 10], match: ['i', 'MEDIUM', 35], bad: ['n', 'WARNING', [40, 60, 40]], big: ['n', 'SUCCESS', [40, 40, 80]],
    win: ['n', 'SUCCESS', [50, 50, 120]], lose: ['n', 'ERROR', [120, 60, 120]], stamp: ['i', 'HEAVY', 90] };
  const buzz = kind => {
    if (!S.vibe) return;
    const [t, style, ms] = BUZZ[kind] || BUZZ.tick;
    try {
      if (HAPTICS) {
        if (t === 'n') HAPTICS.notification({ type: style });
        else HAPTICS.impact({ style });
        if (kind === 'win' || kind === 'stamp') setTimeout(() => HAPTICS.impact({ style: 'HEAVY' }), 180);
      } else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (e) {}
  };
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
    '<li><b>Win each level by reaching its goal</b> (🎯 at the top of the screen): score enough points, collect gems, or cross out numbers. The goal is shown before the level starts, and you can tap it any time to see it again.</li>' +
    '<li>Tap two numbers that are <b>equal</b> (7 and 7) or that <b>add up to 10</b> (3 and 7). In World Tour II some levels add a new rule, shown in a blue badge at the top.</li>' +
    '<li>World Tour II rules: <b>differences</b> (differ by 3: 2 and 5), <b>times tables</b> (multiply to 12: 3 and 4), <b>multiples</b> (sum is a multiple of 3: 4 and 5) and <b>doubles</b> (3 and 6). Some levels have two rules at once: a pair that fits either one counts.</li>' +
    '<li>They must touch side by side, up/down or diagonally, or have only cleared tiles between them.</li>' +
    '<li>The last number of a row also connects to the first number of the next row.</li>' +
    '<li>No pairs left? <b>Add rows</b> copies every remaining number to the bottom. If a pair is still hiding, you can use a hint, or add rows anyway (not on <b>hard levels</b>: there you must find every pair first). You only get a few.</li>' +
    '<li><b>Scoring:</b> touching equal twins 1 point, touching rule pairs 2, pairs across cleared tiles 4 or more. Clearing a row is +10, and quick combos multiply your points.</li>' +
    '<li><b>Numbers cleared:</b> when every tile of a number is gone, it’s crossed out and you get a bonus. Each number you clear is worth more than the last: +25, +50, +75 and so on.</li>' +
    '<li><b>Stages:</b> clear every number on the board to reach the next stage. You get bonus points, fresh rows are dealt automatically, and every match in the new stage scores more (×1.25, ×1.5… up to ×2).</li>' +
    '<li><b>Hints:</b> you get a free hint every day (more as your streak grows), +3 for every city you finish, +1 for each hard level you beat, and more from weekly events. Out of hints? Watch a short ad for one.</li>' +
    '<li><b>Level goals:</b> score points, collect gems, <b>cross out numbers</b> (clear every tile of a number, like every 7, and it is crossed out in the strip above the board), or <b>clear the board</b> (remove every number). Boss levels mix gems and points.</li>' +
    '<li><b>Gems</b> (blue frame) are collected by clearing their tile. <b>Padlocks</b> open when a neighbouring tile is cleared.</li>' +
    '<li>Finish the tour to unlock <b>Tour II</b>, where every level has its own maths rule: sums, differences, times tables, multiples and doubles.</li></ol>' +
    '<div class="mini"><span class="s">3</span><span class="c">5</span><span class="s">7</span></div>';
  // How to play: animated tutorial (mini board with a tapping finger), full rule list underneath
  function help(rules, inGame) {
    modal('<h2>How to play</h2><div id="tutbox"></div><details class="allrules"><summary>All the rules</summary>' + RULES + '</details>' +
      '<div class="row"><button class="btn" id="ok">' + (inGame ? 'Back to game' : 'Got it') + '</button></div>', () => {});
    if (window.TenfoldTutorial) window.TenfoldTutorial($('#tutbox'), { rules, start: inGame && rules && !(rules.length === 1 && rules[0].t === 'sum' && rules[0].n === 10) ? 1 : 0 });
    $('#ok').onclick = closeModal;
  }
  function settings(back) {
    stopGame();
    const goBack = typeof back === 'function' ? back : home;
    const draw = () => {
      const e = curEvent(), L = awardList();
      app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Settings</h1></div>' +
        '<h2 class="sec">Game</h2><div class="setlist">' +
        '<button class="set" id="snd">Sound <span>' + (S.sound ? 'On' : 'Off') + '</span></button>' +
        '<button class="set" id="vib">Vibration <span>' + (S.vibe ? 'On' : 'Off') + '</span></button>' +
        '<button class="set" id="hlp">How to play <span>›</span></button></div>' +
        '<h2 class="sec">Events & awards</h2><div class="setlist">' +
        '<button class="set" id="evt"><em class="si">' + e.icon + '</em>Events <span>' + e.name + ' · ' + S.ev.n + ' ›</span></button>' +
        '<button class="set" id="awd"><em class="si">🏅</em>Awards <span>' + L.filter(a => a.done).length + '/' + L.length + ' ›</span></button></div>' +
        '<h2 class="sec">Shop</h2><div class="setlist">' +
        '<button class="set" id="ads"><em class="si">🚫</em>Remove ads <span>' + (S.noAds ? 'Purchased ✓' : '›') + '</span></button>' +
        '<button class="set" id="rsp"><em class="si">↺</em>Restore purchases <span>›</span></button></div>' +
        '<h2 class="sec">Privacy</h2><div class="setlist">' +
        '<button class="set" id="prv"><em class="si">🔒</em>Privacy rights <span>›</span></button></div>' +
        '<p class="lbsub" style="text-align:center">Tenfold World Tour · progress is saved on this device</p>';
      $('#back').onclick = goBack;
      $('#snd').onclick = () => { S.sound = !S.sound; save(); draw(); };
      $('#vib').onclick = () => { S.vibe = !S.vibe; save(); draw(); };
      $('#hlp').onclick = () => help();
      $('#evt').onclick = () => eventsPage(settings);
      $('#awd').onclick = () => awardsPage(settings);
      $('#ads').onclick = () => buyNoAds(draw);
      $('#rsp').onclick = () => restorePurchases(draw);
      $('#prv').onclick = () => privacyPage(settings);
    };
    draw();
  }

  // ---------- home ----------
  // ---------- city skylines (drawn in code, one per city) ----------
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mixC = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const LANDMARK = { Lisbon: 'castle', Marrakesh: 'dome', Cairo: 'pyramid', Istanbul: 'dome', Mumbai: 'arch', Kathmandu: 'stupa', Bangkok: 'stupa',
    Tokyo: 'pagoda', Sydney: 'sails', 'Rio de Janeiro': 'peak', 'Mexico City': 'steps', 'New York': 'spire', 'Reykjavík': 'mountain', 'Cape Town': 'mesa',
    Antarctica: 'iceberg', Dublin: 'castle', Paris: 'tower', Rome: 'colosseum', Athens: 'temple', Petra: 'temple', Dubai: 'spire', Zanzibar: 'palms',
    Hanoi: 'pagoda', Seoul: 'pagoda', Auckland: 'spire', Honolulu: 'palms', Lima: 'arch', Havana: 'lighthouse', Vancouver: 'mountain', Ushuaia: 'lighthouse',
    Amsterdam: 'windmill', 'San Francisco': 'bridge', Kyoto: 'pagoda', Lapland: 'iceberg', Svalbard: 'iceberg', Nuuk: 'iceberg', Patagonia: 'mountain', Luxor: 'pyramid',
    Santorini: 'dome', 'Siem Reap': 'stupa', Chicago: 'spire', 'Hong Kong': 'spire', Singapore: 'wheel', Venice: 'bridge', Budapest: 'bridge', Prague: 'castle',
    Edinburgh: 'castle', Barcelona: 'spire', Fiji: 'palms', Tahiti: 'palms', Seychelles: 'palms', Bali: 'palms', 'Victoria Falls': 'mesa', Cusco: 'steps',
    Cancún: 'steps', Bergen: 'mountain', Lucerne: 'mountain', Queenstown: 'mountain', Hobart: 'lighthouse', Bermuda: 'lighthouse', Porto: 'bridge', Taipei: 'spire',
    Athens2: 'temple', Kandy: 'stupa', 'Luang Prabang': 'stupa', Busan: 'bridge', Cappadocia: 'mesa', London: 'wheel' };
  const LM_ALL = ['castle', 'dome', 'pyramid', 'arch', 'stupa', 'pagoda', 'sails', 'peak', 'steps', 'spire', 'mountain', 'mesa', 'iceberg', 'tower', 'colosseum', 'temple', 'palms', 'lighthouse', 'windmill', 'bridge', 'wheel'];
  const WATER = { sails: 1, bridge: 1, lighthouse: 1, palms: 1, iceberg: 1 };
  let skyUid = 0;
  function landmark(type, x, ink, light) {
    const B = 168, P = (d, f) => '<path d="' + d + '" fill="' + (f || ink) + '"/>', R = (x0, y0, w, h, f) => '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="' + (f || ink) + '"/>';
    switch (type) {
      case 'tower': return P(`M${x - 34} ${B}L${x - 7} 70L${x - 4} 34L${x} 8L${x + 4} 34L${x + 7} 70L${x + 34} ${B}L${x + 18} ${B}Q${x} 122 ${x - 18} ${B}Z`) +
        R(x - 16, 106, 32, 5) + R(x - 9, 66, 18, 4);
      case 'dome': return R(x - 34, 116, 68, 52) + P(`M${x - 30} 118Q${x - 30} 72 ${x} 64Q${x + 30} 72 ${x + 30} 118Z`) + R(x - 1.5, 44, 3, 22) +
        R(x - 56, 74, 9, 94) + P(`M${x - 58} 76L${x - 51.5} 54L${x - 45} 76Z`) + R(x + 47, 74, 9, 94) + P(`M${x + 45} 76L${x + 51.5} 54L${x + 58} 76Z`);
      case 'pyramid': return P(`M${x - 86} ${B}L${x - 6} 74L${x + 74} ${B}Z`) + P(`M${x + 30} ${B}L${x + 82} 112L${x + 134} ${B}Z`, light) + P(`M${x - 6} 74L${x + 74} ${B}L${x + 20} ${B}Z`, light);
      case 'arch': return R(x - 50, 92, 100, 76) + R(x - 56, 84, 112, 10) + R(x - 40, 66, 14, 20) + R(x + 26, 66, 14, 20) +
        P(`M${x - 18} ${B}V124Q${x} 100 ${x + 18} 124V${B}Z`, light);
      case 'stupa': return R(x - 46, 150, 92, 18) + R(x - 34, 136, 68, 16) + P(`M${x - 28} 138Q${x - 30} 98 ${x} 92Q${x + 30} 98 ${x + 28} 138Z`) +
        P(`M${x - 8} 94L${x} 30L${x + 8} 94Z`) + R(x - 10, 86, 20, 8);
      case 'pagoda': { let s = ''; for (let k = 0; k < 4; k++) { const w = 70 - k * 13, y = 150 - k * 26; s += R(x - w / 2 + 8, y, w - 16, 18) + P(`M${x - w / 2 - 10} ${y + 2}Q${x - w / 2} ${y - 8} ${x} ${y - 10}Q${x + w / 2} ${y - 8} ${x + w / 2 + 10} ${y + 2}Z`); }
        return s + R(x - 1.5, 38, 3, 26) + R(x - 30, 162, 60, 6); }
      case 'sails': return R(x - 70, 150, 150, 18) + P(`M${x - 64} 152Q${x - 54} 96 ${x - 18} 84Q${x - 30} 120 ${x - 26} 152Z`) +
        P(`M${x - 30} 152Q${x - 18} 86 ${x + 22} 72Q${x + 8} 116 ${x + 12} 152Z`, light) + P(`M${x + 6} 152Q${x + 22} 100 ${x + 60} 94Q${x + 44} 124 ${x + 48} 152Z`);
      case 'peak': return P(`M${x - 110} ${B}Q${x - 40} 110 ${x - 6} 64Q${x + 8} 58 ${x + 22} 74Q${x + 70} 120 ${x + 120} ${B}Z`) +
        R(x + 4, 30, 4, 32, '#fff') + R(x - 6, 38, 24, 4, '#fff');
      case 'steps': { let s = ''; for (let k = 0; k < 5; k++) s += R(x - 70 + k * 12, 152 - k * 18, 140 - k * 24, 18); return s + R(x - 12, 52, 24, 12) + P(`M${x - 6} ${B}V80H${x + 6}V${B}Z`, light); }
      case 'spire': return R(x - 14, 60, 28, 108) + P(`M${x - 14} 62L${x} 28L${x + 14} 62Z`) + R(x - 1.5, 6, 3, 26) + R(x - 30, 100, 16, 68, light) + R(x + 14, 86, 18, 82, light);
      case 'mountain': return P(`M${x - 120} ${B}L${x - 30} 70L${x + 10} 104L${x + 46} 58L${x + 130} ${B}Z`) +
        P(`M${x - 46} 86L${x - 30} 70L${x - 16} 86L${x - 26} 82Z`, '#fff') + P(`M${x + 32} 74L${x + 46} 58L${x + 60} 76L${x + 48} 72Z`, '#fff');
      case 'mesa': return P(`M${x - 130} ${B}L${x - 86} 96L${x + 70} 92L${x + 120} ${B}Z`) + P(`M${x - 86} 96L${x + 70} 92L${x + 66} 100L${x - 82} 104Z`, light);
      case 'iceberg': return P(`M${x - 70} 150L${x - 40} 84L${x - 10} 100L${x + 16} 62L${x + 64} 150Z`, '#fff') + P(`M${x + 16} 62L${x + 64} 150H${x + 10}L${x + 2} 104Z`, light);
      case 'colosseum': { let s = P(`M${x - 74} ${B}V96Q${x} 76 ${x + 74} 96V${B}Z`); for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) s += R(x - 62 + k * 18, 106 + r * 20, 9, 13, light); return s; }
      case 'temple': { let s = R(x - 70, 154, 140, 14) + R(x - 64, 98, 128, 8) + P(`M${x - 70} 98L${x} 70L${x + 70} 98Z`); for (let k = 0; k < 7; k++) s += R(x - 60 + k * 19, 106, 9, 48); return s; }
      case 'palms': { let s = ''; for (const [px, h] of [[x - 50, 86], [x + 6, 64], [x + 56, 96]]) { s += P(`M${px - 3} ${B}Q${px + 6} ${(B + h) / 2} ${px} ${h}L${px + 4} ${h}Q${px + 11} ${(B + h) / 2} ${px + 3} ${B}Z`);
        for (const [dx, dy] of [[-30, 14], [30, 12], [-22, -8], [24, -10]]) s += P(`M${px + 2} ${h}Q${px + 2 + dx / 2} ${h + dy - 12} ${px + 2 + dx} ${h + dy}Q${px + 2 + dx / 2} ${h + dy - 4} ${px + 2} ${h + 3}Z`); } return s; }
      case 'lighthouse': return P(`M${x - 14} 150L${x - 9} 56H${x + 9}L${x + 14} 150Z`) + R(x - 12, 44, 24, 14, light) + P(`M${x - 14} 46L${x} 30L${x + 14} 46Z`) +
        R(x - 11, 80, 22, 10, light) + R(x - 12, 112, 24, 10, light) + P(`M${x - 40} 150H${x + 40}L${x + 30} 140H${x - 30}Z`);
      case 'windmill': return P(`M${x - 22} ${B}L${x - 14} 84H${x + 14}L${x + 22} ${B}Z`) + P(`M${x - 16} 86L${x} 66L${x + 16} 86Z`) +
        `<g transform="rotate(20 ${x} 84)" fill="${ink}"><rect x="${x - 3}" y="22" width="6" height="124"/><rect x="${x - 62}" y="81" width="124" height="6"/></g>`;
      case 'bridge': return R(x - 120, 130, 240, 7) + R(x - 72, 50, 10, 118) + R(x + 62, 50, 10, 118) +
        `<path d="M${x - 120} 128Q${x - 96} 120 ${x - 67} 54Q${x} 132 ${x + 67} 54Q${x + 96} 120 ${x + 120} 128" fill="none" stroke="${ink}" stroke-width="3"/>`;
      case 'wheel': { let s = `<circle cx="${x}" cy="94" r="56" fill="none" stroke="${ink}" stroke-width="5"/>`; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; s += `<line x1="${x}" y1="94" x2="${(x + 56 * Math.cos(a)).toFixed(1)}" y2="${(94 + 56 * Math.sin(a)).toFixed(1)}" stroke="${ink}" stroke-width="2"/><circle cx="${(x + 56 * Math.cos(a)).toFixed(1)}" cy="${(94 + 56 * Math.sin(a)).toFixed(1)}" r="6" fill="${ink}"/>`; }
        return s + P(`M${x - 30} ${B}L${x} 94L${x + 30} ${B}Z`); }
      default: return P(`M${x - 40} ${B}V100L${x - 10} 74H${x + 10}L${x + 40} 100V${B}Z`) + R(x - 30, 70, 10, 30) + R(x + 20, 70, 10, 30); // castle
    }
  }
  function skylineSVG(c, cls) {
    const d = CH(c), base = d.name.replace(/ [IVX]+$/, ''), hue = d.hue, rng = T.mulberry32(T.hashStr('sky:' + d.name));
    const type = LANDMARK[base] || LM_ALL[T.hashStr(base) % LM_ALL.length], u = 'sk' + (++skyUid);
    const skyT = mixC(hue, '#ffffff', .5), skyB = mixC(hue, '#ffffff', .86), far = mixC(hue, '#ffffff', .3), ink = mixC(hue, '#0b1a1e', .38), near = mixC(hue, '#0b1a1e', .55), lite = mixC(hue, '#ffffff', .18);
    const lx = 150 + Math.round(rng() * 30), water = WATER[type], nature = type === 'mountain' || type === 'iceberg' || type === 'mesa' || type === 'peak';
    let s = '<svg class="' + (cls || 'sky') + '" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + skyT + '"/><stop offset="1" stop-color="' + skyB + '"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#' + u + ')"/>';
    const sx = 40 + rng() * 240; s += '<circle cx="' + sx.toFixed(0) + '" cy="' + (38 + rng() * 22).toFixed(0) + '" r="20" fill="#fff" opacity=".75"/>';
    for (let k = 0; k < 2; k++) { const cx = 30 + rng() * 260, cy = 30 + rng() * 40; s += '<g fill="#fff" opacity=".6"><ellipse cx="' + cx.toFixed(0) + '" cy="' + cy.toFixed(0) + '" rx="22" ry="7"/><ellipse cx="' + (cx + 12).toFixed(0) + '" cy="' + (cy - 5).toFixed(0) + '" rx="13" ry="7"/></g>'; }
    if (!nature) for (let x = -6; x < 326;) { const w = 14 + rng() * 22, h = 34 + rng() * 52; if (Math.abs(x + w / 2 - lx) > 30) s += '<rect x="' + x.toFixed(0) + '" y="' + (168 - h).toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + h.toFixed(0) + '" fill="' + far + '" opacity=".75"/>'; x += w + 2; }
    else s += '<path d="M0 168L50 120L95 150L150 112L210 150L260 118L320 160V200H0Z" fill="' + far + '" opacity=".6"/>';
    s += landmark(type, lx, ink, lite);
    if (!nature && !water) for (let x = -4; x < 330;) { const w = 18 + rng() * 26, h = 14 + rng() * 34; if (Math.abs(x + w / 2 - lx) > 46) { s += '<rect x="' + x.toFixed(0) + '" y="' + (176 - h).toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + (h + 30).toFixed(0) + '" fill="' + near + '"/>';
      for (let wy = 182 - h; wy < 170; wy += 9) s += '<rect x="' + (x + 4).toFixed(0) + '" y="' + wy.toFixed(0) + '" width="' + Math.max(3, w - 8).toFixed(0) + '" height="2.5" fill="' + skyB + '" opacity=".35"/>'; } x += w + 3; }
    s += water ? '<rect y="166" width="320" height="34" fill="' + mixC(hue, '#0b4a66', .5) + '"/><path d="M0 176q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>'
      : '<rect y="168" width="320" height="32" fill="' + near + '"/>';
    return s + '</svg>';
  }

  // ---------- dashboard ----------
  let homeTour = null;   // which tour tab is open (0, 1, 2); defaults to the one you're on
  const TABS = [['home', 'Play', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
    ['daily', 'Daily', '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
    ['pass', 'Passport', '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="11" r="3.5"/><path d="M9 17h6"/>'],
    ['me', 'Me', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5"/>']];
  function tabbar(active) {
    return '<nav class="tabbar" aria-label="Main">' + TABS.map(([id, label, icon]) => '<button class="tb' + (id === active ? ' on' : '') + '" data-tab="' + id + '"' + (id === active ? ' aria-current="page"' : '') + '>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg><span>' + label + '</span></button>').join('') + '</nav>';
  }
  function bindTabs() {
    app.querySelectorAll('.tb').forEach(b => b.onclick = () => { buzz('tick'); ({ home, daily: () => daily(0), pass: passport, me })[b.dataset.tab](); });
  }
  function tourList(t) {
    if (t === 0) return [...Array(T.TOUR1).keys()];
    if (t === 1) return [...Array(FIXED - T.TOUR1).keys()].map(k => k + T.TOUR1);
    let c = EXP; while (bossDone(c)) c++;
    const out = []; for (let k = Math.max(EXP, c - 7); k <= c + 2; k++) out.push(k); return out;
  }
  function cityCard(c, nc) {
    const d = CH(c), open = lvUnlocked(c, 0), done = bossDone(c);
    let nl = -1; for (let l = 0; l < NLV; l++) if (!S.stars[c + '-' + l]) { nl = l; break; }
    const dots = Array.from({ length: NLV }, (_, l) => { const st = S.stars[c + '-' + l] || 0, cfg = T.levelConfig(c, l);
      return '<i class="' + (st ? 'on' : '') + (l === NLV - 1 ? ' boss' : '') + (cfg.hard ? ' hard' : '') + (open && l === nl ? ' cur' : '') + '"></i>'; }).join('');
    const label = d.tour === 3 ? 'Expedition ' + d.exp : 'Stop ' + (c % T.TOUR1 + 1) + ' of ' + T.TOUR1;
    let btn;
    if (!open) btn = '<button class="btn pcb" disabled>🔒 Finish ' + esc(CH(T.prevCh(c)).name) + '</button>';
    else if (nl < 0) btn = '<button class="btn alt pcb" data-open="' + c + '">Replay levels</button>';
    else { const cfg = T.levelConfig(c, nl); btn = '<button class="btn pcb"' + (c === nc ? ' id="go"' : '') + ' data-c="' + c + '" data-l="' + nl + '">' + (cfg.hard ? '🔥 ' : nl === NLV - 1 ? '👑 ' : '▶ ') + 'Play ' + esc(d.name) + ' ' + (nl + 1) + '</button>'; }
    return '<article class="pc' + (open ? '' : ' locked') + (done ? ' done' : '') + '" data-ch="' + c + '" style="--h:' + d.hue + '">' +
      '<button class="pcart" data-open="' + c + '" aria-label="' + esc(d.name) + ' levels">' + skylineSVG(c) + (done ? stampSVG(c, 'pcstamp') : '') + (open ? '' : '<span class="pclock">🔒</span>') + '</button>' +
      '<div class="pcbody"><small>' + label + ' · ' + esc(d.country) + '</small><h2>' + esc(d.name) + '</h2>' +
      '<div class="pcdots" aria-label="' + chStars(c) + ' of ' + NLV * 3 + ' stars">' + dots + '</div><span class="pcstars">★ ' + chStars(c) + '/' + NLV * 3 + (done ? ' · Stamped ✓' : '') + '</span>' + btn + '</div></article>';
  }
  function home() {
    stopGame();
    const saved = applyFreezes();
    if (saved) setTimeout(() => toast('Streak saved! ' + saved + ' freeze' + (saved > 1 ? 's' : '') + ' used'), 300);
    const [nc] = nextLevel(), td = today(), EV = curEvent(), sv = latestSave();
    const curTour = nc >= EXP ? 2 : nc >= T.TOUR1 ? 1 : 0;
    if (homeTour === null) homeTour = curTour;
    const list = tourList(homeTour), tourOpen = [true, !!bossDone(T.TOUR1 - 1), !!bossDone(FIXED - 1)][homeTour];
    const nx = EV_GOALS[S.ev.got], evPct = nx ? Math.round(100 * S.ev.n / nx.n) : 100;
    const quick = (sv ? '<button class="qt qres" id="resume"><small>▶ Continue · ' + ago(sv.at) + '</small><b>' + esc(sv.cfg.title) + '</b><small>Score ' + sv.st.score + '</small></button>' : '') +
      '<button class="qt qev" id="evt" style="--h:' + EV.hue + '"><span class="qi">' + EV.icon + '</span><small>⏳ ' + evLeft() + '</small><b>' + EV.name + '</b><span class="qbar"><i style="width:' + evPct + '%"></i></span></button>' +
      '<button class="qt" id="daily"><span class="qi">📅</span><small>' + (S.daily[td] ? 'Done today ✓' : 'New puzzle') + '</small><b>Daily puzzle</b><small>🔥 ' + streak() + ' day streak</small></button>' +
      '<button class="qt" id="endless"><span class="qi">♾️</span><small>Best ' + S.best + '</small><b>Endless</b><small>Stages forever</small></button>';
    const n = list.length, pts = list.map((c, k) => [16 + (n > 1 ? k * (288 / (n - 1)) : 144), 24 + Math.sin(k * 0.9) * 10]);
    const route = '<svg class="route" viewBox="0 0 320 48" aria-hidden="true"><path d="M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + '" fill="none" stroke="var(--mut)" stroke-opacity=".5" stroke-width="2" stroke-dasharray="4 5"/>' +
      pts.map(([x, y], k) => { const c = list[k]; return '<circle class="rdot' + (bossDone(c) ? ' done' : '') + (c === nc ? ' cur' : '') + '" data-k="' + k + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (c === nc ? 7 : 5) + '"/>'; }).join('') +
      (list.includes(nc) ? '<text class="rplane" x="' + pts[list.indexOf(nc)][0].toFixed(1) + '" y="' + (pts[list.indexOf(nc)][1] - 11).toFixed(1) + '" text-anchor="middle">✈️</text>' : '') + '</svg>';
    app.innerHTML = '<div class="dash">' +
      '<header class="dtop"><span class="chip" title="Stars">⭐ ' + totalStars() + '</span><span class="chip" title="Day streak">🔥 ' + streak() + '</span><span class="chip" title="Hints">💡 ' + dailyHintsLeft() + '</span>' +
      '<span class="sp"></span><button class="ib" id="help" aria-label="How to play">?</button><button class="ib" id="set" aria-label="Settings">⚙</button></header>' +
      '<div class="quick">' + quick + '</div>' +
      '<div class="ttabs" role="tablist">' + ['World Tour', 'Tour II', 'Expeditions'].map((t, k) => '<button role="tab" class="tt' + (k === homeTour ? ' on' : '') + '" data-t="' + k + '" aria-selected="' + (k === homeTour) + '">' + t + '</button>').join('') + '</div>' +
      (tourOpen ? '' : '<p class="tnote">' + (homeTour === 1 ? 'Finish Antarctica to unlock 15 cities where every level has its own maths rule.' : 'Finish Ushuaia to start the endless tour: a new city every 10 levels, forever.') + '</p>') +
      '<div class="car" id="car">' + list.map(c => cityCard(c, nc)).join('') + '</div>' + route + '</div>' + tabbar('home');
    bindTabs();
    const car = $('#car'), cards = [...car.children];
    const focus = list.includes(nc) ? list.indexOf(nc) : Math.max(0, list.findIndex(c => !bossDone(c)));
    const centre = (k, smooth) => { const el = cards[k]; if (el) car.scrollTo({ left: el.offsetLeft - (car.clientWidth - el.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' }); };
    centre(focus < 0 ? 0 : focus, false);
    let curK = -1, raf = 0;
    const track = () => { raf = 0; const mid = car.scrollLeft + car.clientWidth / 2; let best = 0, bd = 1e9;
      cards.forEach((el, k) => { const dd = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid); if (dd < bd) { bd = dd; best = k; } });
      if (best !== curK) { if (curK >= 0) buzz('tick'); curK = best; cards.forEach((el, k) => el.classList.toggle('act', k === best)); app.querySelectorAll('.rdot').forEach(d => d.classList.toggle('sel', +d.dataset.k === best)); } };
    car.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(track); }, { passive: true }); track();
    app.querySelectorAll('.rdot').forEach(d => d.onclick = () => centre(+d.dataset.k, true));
    app.querySelectorAll('.tt').forEach(b => b.onclick = () => { homeTour = +b.dataset.t; buzz('tick'); home(); });
    app.querySelectorAll('[data-open]').forEach(b => b.onclick = () => chapter(+b.dataset.open));
    app.querySelectorAll('.pcb[data-c]').forEach(b => b.onclick = () => openLevel(T.levelConfig(+b.dataset.c, +b.dataset.l)));
    if ($('#resume')) $('#resume').onclick = () => resumeGame(latestSave());
    $('#daily').onclick = () => daily(0);
    $('#endless').onclick = () => openLevel(T.endlessConfig((Math.random() * 1e9) | 0));
    $('#evt').onclick = () => eventsPage();
    $('#help').onclick = () => help(); $('#set').onclick = settings;
    if (!S.seen.rules) { S.seen.rules = 1; save(); help(); }
    checkAwards(400);
  }

  // ---------- Me ----------
  function me() {
    stopGame();
    const L = awardList(), p = lbPoints(), e = curEvent();
    const stat = (v, l) => '<div class="mst"><b>' + v + '</b><small>' + l + '</small></div>';
    app.innerHTML = '<div class="top"><h1>Me</h1></div>' +
      '<div class="mestats">' + stat('⭐ ' + totalStars(), 'Stars') + stat('🛂 ' + passportCount(), 'Stamps') + stat('🔥 ' + streak(), 'Day streak') +
      stat('🏅 ' + L.filter(a => a.done).length + '/' + L.length, 'Awards') + stat('♾️ ' + S.best, 'Endless best') + stat('🏆 ' + p.wp, 'Points this week') + '</div>' +
      '<div class="setlist">' +
      '<button class="set" id="evt"><em class="si">' + e.icon + '</em>Weekly event <span>' + e.name + ' ›</span></button>' +
      '<button class="set" id="awd"><em class="si">🏅</em>Awards <span>›</span></button>' +
      '<button class="set" id="lbd"><em class="si">🏆</em>Leaderboard <span>›</span></button>' +
      '<button class="set" id="hlp"><em class="si">❓</em>How to play <span>›</span></button>' +
      '<button class="set" id="set"><em class="si">⚙</em>Settings <span>›</span></button></div>' + tabbar('me');
    bindTabs();
    $('#evt').onclick = () => eventsPage(me); $('#awd').onclick = () => awardsPage(me); $('#lbd').onclick = () => leaderboard('wk');
    $('#hlp').onclick = () => help(); $('#set').onclick = () => settings(me);
  }

  function chapter(c) {
    stopGame();
    const C = CH(c);
    let lv = '';
    for (let l = 0; l < NLV; l++) {
      const s = S.stars[c + '-' + l] || 0, open = lvUnlocked(c, l), boss = l === NLV - 1;
      const hard = T.levelConfig(c, l).hard;
      const sv = open && S.saves && S.saves[T.levelConfig(c, l).id], pr = sv ? saveProgress(sv) : -1;
      lv += '<button class="lv' + (boss ? ' boss' : '') + (hard ? ' hard' : '') + (sv ? ' going' : '') + '" data-l="' + l + '"' + (open ? '' : ' disabled') + ' aria-label="Level ' + (l + 1) + (hard ? ', hard' : '') + (sv ? ', in progress ' + pr + '%' : '') + '">' +
        (boss ? 'B' : l + 1) + (open && sv && !s ? '<small class="pct">' + pr + '%' : '<small>' + (open ? '★'.repeat(s) || '·' : '🔒')) + '</small>' +
        (sv ? '<span class="lvbar"><i style="width:' + Math.max(4, pr) + '%"></i></span>' : '') + '</button>';
    }
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>' + C.name + '</h1><span class="chip">★ ' + chStars(c) + '/' + NLV * 3 + '</span></div>' +
      '<p class="intro" style="--h:' + C.hue + '">' + C.intro + ' Level 10 is a boss level; 🔥 levels are hard.' + (C.tour === 2 ? ' Check each level’s rule before you play.' : '') + '</p><div class="levels" style="--h:' + C.hue + '">' + lv + '</div>';
    $('#back').onclick = home;
    app.querySelectorAll('.lv').forEach(b => b.onclick = () => openLevel(T.levelConfig(c, +b.dataset.l)));
  }

  // ---------- daily calendar ----------
  function daily(off) {
    stopGame();
    const now = new Date(), m = new Date(now.getFullYear(), now.getMonth() + off, 1);
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), lead = (m.getDay() + 6) % 7, td = today();
    const earliest = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const saved = applyFreezes();
    if (saved) setTimeout(() => toast('Streak saved! ' + saved + ' freeze' + (saved > 1 ? 's' : '') + ' used'), 300);
    let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => '<div class="dow">' + d + '</div>').join('') + '<div></div>'.repeat(lead);
    let done = 0;
    for (let d = 1; d <= days; d++) {
      const ds = ymd(new Date(m.getFullYear(), m.getMonth(), d)), ok = !!S.daily[ds], future = ds > td;
      if (ok) done++;
      cells += '<button class="day' + (ok ? ' done' : S.frozen[ds] ? ' frz' : '') + (ds === td ? ' today' : '') + '" data-d="' + ds + '"' + (future ? ' disabled' : '') + '>' + d + '</button>';
    }
    const tiers = [['Bronze', 7], ['Silver', 15], ['Gold', days]];
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Daily challenge</h1><span class="chip">🔥 ' + streak() + '</span></div>' + streakPanel() +
      '<div class="calhead"><button class="ib" id="prev" aria-label="Previous month"' + (m <= earliest ? ' disabled' : '') + '>‹</button><h2>' +
      m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) + '</h2><button class="ib" id="next" aria-label="Next month"' + (off >= 0 ? ' disabled' : '') + '>›</button></div>' +
      '<div class="cal">' + cells + '</div>' +
      '<div class="trophies">' + tiers.map(t => '<span class="trophy' + (done >= t[1] ? ' won' : '') + '">' + t[0] + ' · ' + t[1] + ' days</span>').join('') + '</div>' +
      '<div class="pad"><button class="btn wide" id="play">' + (S.daily[td] ? 'Replay today' : 'Play today') + '</button>' +
      '<p style="color:var(--mut);text-align:center">Puzzles get tougher from Monday to Sunday. Catch up on missed days for trophies (streaks only count puzzles finished on the day).</p></div>' +
      streakRewards() + tabbar('daily');
    bindTabs(); $('#back').onclick = home;
    $('#prev').onclick = () => daily(off - 1); $('#next').onclick = () => daily(off + 1);
    $('#play').onclick = () => openLevel(T.dailyConfig(td));
    app.querySelectorAll('.day:not([disabled])').forEach(b => b.onclick = () => openLevel(T.dailyConfig(b.dataset.d)));
  }

  // ---------- game ----------
  let G = null;
  function stopGame() { if (G) { clearInterval(G.tick); G = null; } closeModal(); }

  // ---------- saved games: leave any time, continue later ----------
  // One slot per level/day (most recent 6 kept). Saved after every move and when the app is hidden.
  function saveGame() {
    if (!G || G.over) return;
    const b = G.b;
    S.saves = S.saves || {};
    S.saves[G.cfg.id] = {
      cfg: G.cfg, at: Date.now(), cells: b.cells.map(x => [x.v, x.c ? 1 : 0, x.g ? 1 : 0, x.l ? 1 : 0, x.t ? 1 : 0]),
      st: { addsLeft: b.addsLeft, gemsPending: b.gemsPending, gemsGot: b.gemsGot, score: b.score, rowsCleared: b.rowsCleared, pairs: b.pairs, numsCleared: b.numsCleared },
      hints: G.hints, time: G.time, refills: G.refills
    };
    const ids = Object.keys(S.saves).sort((x, y) => S.saves[y].at - S.saves[x].at);
    for (const id of ids.slice(6)) delete S.saves[id];
    save();
  }
  // How far an unfinished game is towards its goals, 0..100 (average over the level's goals).
  function saveProgress(sv) {
    const g = sv.cfg.goals || {}, st = sv.st || {}, cells = sv.cells || [], part = [];
    if (g.score) part.push(st.score / g.score);
    if (g.gems) part.push(st.gemsGot / g.gems);
    if (g.rows) part.push(st.rowsCleared / g.rows);
    if (g.nums) part.push((st.numsCleared || 0) / g.nums);
    if (g.clear && cells.length) part.push(cells.filter(x => x[1]).length / cells.length);
    if (!part.length) return 0;
    return Math.round(100 * part.reduce((a, x) => a + Math.min(1, Math.max(0, x || 0)), 0) / part.length);
  }
  function clearSave(id) { if (S.saves && S.saves[id]) { delete S.saves[id]; save(); } }
  function latestSave() {
    const all = Object.values(S.saves || {});
    return all.sort((x, y) => y.at - x.at)[0] || null;
  }
  function resumeCard() {
    const sv = latestSave();
    if (!sv) return '';
    const g = sv.cfg.goals || {}, bits = ['score ' + sv.st.score];
    if (g.gems) bits.push(sv.st.gemsGot + '/' + g.gems + ' gems');
    if (sv.cfg.timer) bits.push(Math.floor(sv.time / 60) + ':' + pad(sv.time % 60) + ' left');
    return '<button class="resume" id="resume"><span><small>Unfinished game · ' + ago(sv.at) + '</small><b>' + esc(sv.cfg.title) + '</b><small>' + bits.join(' · ') + '</small></span><span class="btn">Continue ▸</span></button>';
  }
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  // Open a level: if there's an unfinished game for it, offer to continue.
  function openLevel(cfg) {
    const sv = S.saves && S.saves[cfg.id];
    if (!sv) return startLevel(cfg);
    modal('<h2>Continue?</h2><p>You have an unfinished game of <b>' + esc(sv.cfg.title) + '</b> from ' + ago(sv.at) + ' (score ' + sv.st.score + ').</p>' +
      '<div class="row"><button class="btn alt" id="fresh">Start over</button><button class="btn" id="cont">Continue</button></div>', () => {});
    $('#cont').onclick = () => resumeGame(sv);
    $('#fresh').onclick = () => { clearSave(cfg.id); startLevel(cfg); };
  }
  function resumeGame(sv) {
    startGame(sv.cfg, sv);
  }

  // Warning card shown before a hard level starts.
  function hardCard(cfg) {
    const g = cfg.goals, C = CH(cfg.chapter), first = !S.stars[cfg.id];
    const goal = g.gems ? 'Collect ' + g.gems + ' gems' : g.score ? 'Score ' + g.score + ' points' : g.clear ? 'Clear every number' : g.nums ? 'Cross out ' + g.nums + ' numbers' : 'Clear ' + g.rows + ' rows';
    const bits = g.score ? ['🎯 Big target: ' + goal, '➕ ' + plural(cfg.adds, 'extra row') + ' to keep you going'] : ['🎯 Bigger goal: ' + goal, '➕ Only ' + plural(cfg.adds, 'extra row') + ' to add']; bits.push('🚫 Rows can only be added when no pairs are left');
    if (cfg.locks) bits.push('🔒 More padlocked tiles');
    if (cfg.timer) bits.push('⏱ ' + Math.floor(cfg.timer / 60) + ':' + pad(cfg.timer % 60) + ' on the clock');
    modal('<div class="hardcard"><small>' + esc(cfg.title) + '</small><div class="hardi"><span>🔥</span></div><h2>Hard level!</h2>' +
      '<p>' + (g.score ? 'A score marathon! Match across gaps and keep combos going for big points.' : 'This one is tougher than usual. Take your time and look for pairs across the whole board.') + '</p>' +
      '<ul class="hardl">' + bits.map(b => '<li>' + b + '</li>').join('') + '</ul>' +
      (first ? '<div class="popr">🏆 First win: double points + 1 bonus row</div>' : '') +
      '<div class="stack"><button class="btn hardgo" id="go">I’m ready</button><button class="btn alt" id="no">Not now</button></div></div>', () => {});
    $('#modal').classList.add('hardm');
    [220, 185, 147].forEach((f, k) => setTimeout(() => beep(f, .22, 'sawtooth', .04), k * 160)); buzz('bad');
    $('#go').onclick = () => startGame(cfg);
    $('#no').onclick = () => { closeModal(); if (!$('.levels')) chapter(cfg.chapter); };
  }

  function startLevel(cfg) {
    if (cfg.chapter === undefined) return startGame(cfg);   // daily puzzles and Endless have no city intro
    const C = CH(cfg.chapter);
    if (cfg.hard && !(cfg.level === 0 && !S.seen['ch' + cfg.chapter])) return hardCard(cfg);
    if (cfg.level === 0 && !S.seen['ch' + cfg.chapter]) {
      S.seen['ch' + cfg.chapter] = 1; save();
      modal('<small>' + (C.tour === 3 ? 'Expedition ' + C.exp : 'Stop ' + (cfg.chapter % T.TOUR1 + 1)) + ' · ' + C.country + '</small><h2>Welcome to ' + C.name + '</h2><p>' + C.intro + '</p>' +
        goalList(cfg).map(x => '<div class="gcgoal"><span>🎯</span><div><b>Level 1 goal: ' + x.s + '</b><small>' + x.d + '</small>' + (x.ex || '') + '</div></div>').join('') +
        starRule(cfg) + '<div class="row"><button class="btn" id="ok">Let’s go</button></div>');
      $('#ok').onclick = () => startGame(cfg, null, true);
      return;
    }
    startGame(cfg);
  }

  function startGame(cfg, resume, quietGoal) {
    stopGame();
    if (resume) cfg = resume.cfg;
    else {
      clearSave(cfg.id);   // a new attempt replaces any unfinished one
      const tries = (S.fails || {})[cfg.id] || 0, bonus = cfg.endless ? 0 : Math.min(2, Math.floor(tries / 2));
      const base = cfg.base || cfg;
      // Every attempt (first try, retry, replay) deals a fresh board. The level's rule, goals and limits stay the same.
      const seed = (Math.random() * 4294967296) >>> 0;
      cfg = Object.assign({}, base, { seed, base }, bonus ? { adds: base.adds + bonus, retryBonus: bonus } : {});
    }
    G = { cfg, b: new T.Board(cfg), sel: null, hints: 0, time: cfg.timer, combo: 0, lastT: 0, over: false, refills: 0, quietGoal: !!quietGoal };
    if (resume) {
      const b = G.b;
      b.cells = resume.cells.map(a => ({ v: a[0], c: !!a[1], g: !!a[2], l: !!a[3], t: !!a[4] }));
      Object.assign(b, resume.st);
      b.rng = T.mulberry32((cfg.seed ^ (resume.st.pairs * 2654435761)) >>> 0);
      G.hints = resume.hints; G.time = resume.time; G.refills = resume.refills || 0; b.numsCleared = resume.st.numsCleared || resume.dc || 0;
    } else sprinkle(0);
    const back = cfg.daily ? () => daily(0) : cfg.endless ? home : () => chapter(cfg.chapter);
    G.back = back;
    app.innerHTML = '<div class="game">' +
      '<div class="gbar"><button class="ib" id="quit" aria-label="Leave level">←</button><span class="t">' + cfg.title + (cfg.boss ? ' · Boss' : '') + (cfg.hard ? ' <em class="hardtag">🔥 Hard</em>' : '') + ' <em class="stagetag" id="stg"></em></span>' +
      '<button class="ib info" id="info" aria-label="How to play">i</button><span class="scorew"><span class="chip" id="score">0</span><span class="combo" id="combo" aria-live="polite"></span></span></div>' +
      '<div class="goals" id="goals"></div>' +
      '<div class="digits' + (cfg.goals.nums ? ' dgoal' : '') + '" id="digits" aria-label="Numbers cleared"><small id="dlabel">Numbers cleared</small><span>' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => '<i data-d="' + d + '"><b>' + d + '</b>' + (cfg.goals.nums ? '<em></em>' : '') + '</i>').join('') + '</span></div>' +
      '<div class="boardwrap" id="wrap"><div class="boardin"><div class="board" id="board"></div><svg class="links" id="links" aria-hidden="true"></svg></div></div>' +
      '<div class="bbar"><button class="btn alt" id="hint">Hint<span class="badge" id="hn"></span></button>' +
      '<button class="btn" id="add">Add rows<span class="badge" id="an"></span></button></div></div>';
    // Taps are read on finger-lift from the point touched, not from 'click': a click is lost when the board
    // redraws mid-tap (e.g. a row clearing just after a match) or when the finger lands in the gap between tiles.
    const bd = $('#board'); let down = null;
    bd.addEventListener('pointerdown', e => { down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    bd.addEventListener('pointercancel', () => { down = null; });
    bd.addEventListener('pointerup', e => {
      if (!down || down.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
      if (moved > 14) return;   // a scroll, not a tap
      const i = cellAt(e.clientX, e.clientY); if (i >= 0) tap(i);
    });
    bd.onclick = e => { if (e.detail === 0) { const c = e.target.closest('.cell'); if (c) tap(+c.dataset.i); } };   // keyboard
    function cellAt(x, y) {
      const el = document.elementFromPoint(x, y), c = el && el.closest('.cell');
      if (c && bd.contains(c)) return +c.dataset.i;
      if (el && el.closest('#modal, #pop, #adv')) return -1;
      let best = -1, bestD = 12;   // in a gap or on an edge: take the nearest tile within 12px
      for (const t of bd.children) {
        const r = t.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = Math.hypot(dx, dy);
        if (d < bestD) { bestD = d; best = +t.dataset.i; }
      }
      return best;
    }
    $('#hint').onclick = hint; $('#add').onclick = () => addRows();
    $('#info').onclick = () => { if (!G.over) help(G.b.rules, true); };
    $('#quit').onclick = () => {
      if (G.over) return back();
      modal('<h2>Leave level?</h2><p>Your game is saved. Pick it up later with <b>Continue</b>.</p><div class="row"><button class="btn alt" id="stay">Keep playing</button><button class="btn" id="leave">Save & leave</button></div>', () => {});
      $('#stay').onclick = closeModal; $('#leave').onclick = () => { saveGame(); back(); };
    };
    if (cfg.timer) G.tick = setInterval(() => {
      if (!G || G.over || document.hidden || $('#modal') || $('#pop') || $('#adv')) return;
      G.time--; hud();
      if (G.time % 5 === 0) saveGame();
      if (G.time <= 10 && G.time > 0) beep(880, .05, 'square', .03);
      if (G.time <= 0) lose('Time’s up!');
    }, 1000);
    drawBoard(); hud(); checkStuck();
    if (resume) { toast('Welcome back! Carry on where you left off'); if (G.b.cells.length > 45) { const w = $('#wrap'); w.scrollTop = w.scrollHeight; } }
    else if (cfg.endless) { /* no goal: play as long as you can */ }
    else if (cfg.hard) { if (cfg.retryBonus) toast('Retry bonus: +' + cfg.retryBonus + ' add rows'); }   // the hard-level card already showed the goal
    else if (G.quietGoal) toast('🎯 Goal: ' + goalShort(cfg));
    else if (cfg.tour >= 2 || !(cfg.daily ? S.daily[cfg.daily] : S.stars[cfg.id])) goalCard(cfg);   // new levels (and every Tour II level, whose rule changes)
    else toast('🎯 Goal: ' + goalShort(cfg) + (cfg.retryBonus ? ' · retry bonus +' + cfg.retryBonus + ' rows' : ''));
  }
  // What a level asks for, in words: [{ s: short label, d: how to do it }]
  function goalList(cfg) {
    const g = cfg.goals || {}, L = [];
    if (g.score) L.push({ s: 'Score ' + g.score + ' points', d: 'Every pair you clear scores points. Pairs far apart, cleared rows and quick combos score more.' });
    if (g.gems) L.push({ s: 'Collect ' + g.gems + ' gems', d: 'Gems are the tiles with a blue frame. Clear a gem tile to collect it.' });
    if (g.nums) L.push({ s: 'Cross out ' + g.nums + ' numbers', d: 'Clear every tile of one number (for example every 7) and it gets crossed out in the strip above the board. Cross out ' + g.nums + ' different numbers to win.',
      ex: '<div class="digits dgoal gcex" aria-hidden="true"><small>For example: 2 and 7 crossed out</small><span>' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => '<i class="' + (d === 2 || d === 7 ? 'gone' : '') + '"><b>' + d + '</b></i>').join('') + '</span></div>' });
    if (g.clear) L.push({ s: 'Clear every number', d: 'Remove every tile from the board.' });
    if (g.rows) L.push({ s: 'Clear ' + g.rows + ' rows', d: 'Empty a whole row to clear it.' });
    return L;
  }
  const goalShort = cfg => goalList(cfg).map(x => x.s).join(' and ');
  // How stars are won, one line each: three, two, one.
  const starRule = cfg => { const k = Math.ceil(cfg.adds / 2);
    return '<ul class="gcstars"><li><b>★★★</b>Win with ' + plural(k, 'extra row') + ' unused' + (cfg.timer ? ' and time to spare' : '') + '</li>' +
      '<li><b>★★</b>Win with 1 extra row unused</li><li><b>★</b>Any win</li></ul>'; };
  // Shown over the board before a level starts: the goal, how to reach it, and (Tour II) the level's rule.
  function goalCard(cfg) {
    const L = goalList(cfg), two = cfg.tour >= 2 && cfg.rules;
    const rule = two ? '<div class="gcrule"><b>This level’s rule:</b> match numbers that are equal, or that ' + T.rulesLabel(cfg.rules).slice(5) + '.<br><small>Examples: ' + T.ruleExamples(cfg.rules).slice(0, 6).join(', ') + '</small></div>' : '';
    const extra = ['➕ ' + plural(cfg.adds, 'extra row') + ' to add when you run out of pairs'];
    if (cfg.timer) extra.push('⏱ ' + Math.floor(cfg.timer / 60) + ':' + pad(cfg.timer % 60) + ' on the clock');
    if (cfg.retryBonus) extra.push('🎁 Retry bonus: +' + plural(cfg.retryBonus, 'extra row'));
    modal('<div class="goalcard"><small>' + esc(cfg.title) + (cfg.boss ? ' · Boss' : '') + '</small><h2>Your goal</h2>' +
      L.map(x => '<div class="gcgoal"><span>🎯</span><div><b>' + x.s + '</b><small>' + x.d + '</small>' + (x.ex || '') + '</div></div>').join('') +
      rule + '<ul class="hardl">' + extra.map(b => '<li>' + b + '</li>').join('') + '</ul>' +
      starRule(cfg) +
      '<div class="row"><button class="btn" id="ok">Start</button></div></div>');
    $('#ok').onclick = closeModal;
  }

  function goalsMet() {
    const g = G.cfg.goals, b = G.b;
    if (G.cfg.endless) return false;
    return (!g.score || b.score >= g.score) && (!g.gems || b.gemsGot >= g.gems) && (!g.rows || b.rowsCleared >= g.rows) && (!g.nums || b.numsCleared >= g.nums) && (!g.clear || b.isEmpty());
  }

  function hud(bumpKey) {
    const b = G.b, g = G.cfg.goals, ch = [];
    const plain = b.rules.length === 1 && b.rules[0].t === 'sum' && b.rules[0].n === 10;   // the usual rule needs no badge
    if (!plain) ch.push('<span class="chip tgt">' + T.rulesLabel(b.rules) + '</span>');
    const gl = !G.cfg.endless && (g.gems || g.score || g.clear || g.nums || g.rows);
    if (gl) ch.push('<span class="glabel">🎯 Goal</span>');
    if (g.gems) ch.push('<span class="chip goal' + (b.gemsGot >= g.gems ? ' done' : '') + (bumpKey === 'gems' ? ' bump' : '') + '">' + GEM + Math.min(b.gemsGot, g.gems) + '/' + g.gems + ' gems</span>');
    if (g.score) ch.push('<span class="chip goal' + (b.score >= g.score ? ' done' : '') + '">Score ' + Math.min(b.score, g.score) + '/' + g.score + '</span>');
    if (g.clear) { const n = b.cells.filter(x => !x.c).length; ch.push('<span class="chip goal' + (!n ? ' done' : '') + '">Clear all · ' + n + ' left</span>'); }
    if (g.nums) ch.push('<span class="chip goal' + (b.numsCleared >= g.nums ? ' done' : '') + (bumpKey === 'nums' ? ' bump' : '') + '">Cross out ' + Math.min(b.numsCleared, g.nums) + '/' + g.nums + ' numbers</span>');
    if (g.rows) ch.push('<span class="chip goal' + (b.rowsCleared >= g.rows ? ' done' : '') + (bumpKey === 'rows' ? ' bump' : '') + '">Rows ' + Math.min(b.rowsCleared, g.rows) + '/' + g.rows + '</span>');
    if (G.cfg.timer) { const t = Math.max(0, G.time); ch.push('<span class="chip"' + (t <= 20 ? ' style="color:var(--coral)"' : '') + '>⏱ ' + Math.floor(t / 60) + ':' + pad(t % 60) + '</span>'); }
    const EVN = curEvent(); ch.push('<span class="chip evc" id="evchip" title="' + EVN.name + '"><em class="si">' + EVN.icon + '</em><b>' + S.ev.n + '</b></span>');
    $('#goals').innerHTML = ch.join('');
    $('#goals').onclick = e => { if (e.target.closest('.goal, .glabel') && !G.over) goalCard(G.cfg); };
    if (g.nums) $('#digits').onclick = () => { if (!G.over) goalCard(G.cfg); };
    $('#score').textContent = b.score;
    drawDigits();
    const sg = $('#stg'); if (sg) { sg.textContent = G.refills ? 'Stage ' + (G.refills + 1) : ''; if (bumpKey === 'stage') { sg.classList.remove('bump'); void sg.offsetWidth; sg.classList.add('bump'); } }
    const cb = $('#combo'), ct = G.combo > 1 ? '×' + mult().toFixed(2).replace(/\.?0+$/, '') : '';
    if (cb.textContent !== ct) { cb.textContent = ct; cb.classList.toggle('on', !!ct); if (ct) { cb.classList.remove('bump'); void cb.offsetWidth; cb.classList.add('bump'); } }
    const dh = dailyHintsLeft(), ba = !b.addsLeft && S.bank.adds > 0;
    const noH = !G.hints && !dh, canAd = noH && adsLeft() > 0;
    $('#hn').textContent = canAd ? '▶' : G.hints + dh; $('#hn').classList.toggle('ad', canAd); $('#an').textContent = ba ? '+' + S.bank.adds : b.addsLeft;
    $('#hn').classList.toggle('bonus', !G.hints && dh > 0); $('#an').classList.toggle('bonus', ba);
    $('#hint').disabled = (noH && !canAd) || G.over; $('#add').disabled = (!b.addsLeft && !ba) || G.over;
  }
  // Numbers-cleared strip: a digit is crossed out once no tile with that number is left on the board.
  function drawDigits() {
    const el = $('#digits'); if (!el) return;
    const left = {}; for (const x of G.b.cells) if (!x.c) left[x.v] = (left[x.v] || 0) + 1;
    const live = new Set(Object.keys(left).map(Number)), ng = G.cfg.goals.nums;
    if (ng) {   // on "cross out N numbers" levels the strip is the goal: say so, and show how many of each number are left
      const n = Math.min(G.b.numsCleared, ng);
      $('#dlabel').textContent = n >= ng ? '🎯 Goal reached!' : '🎯 Goal: cross out ' + ng + ' numbers · ' + n + '/' + ng;
    }
    let newly = 0;
    el.querySelectorAll('i').forEach(i => {
      const d = +i.dataset.d, gone = !live.has(d), was = i.classList.contains('gone');
      const em = i.querySelector('em'); if (em) em.textContent = gone ? '' : left[d] + ' left';
      i.classList.toggle('gone', gone);
      if (gone && !was && G.digitsReady) { i.classList.remove('pop'); void i.offsetWidth; i.classList.add('pop'); newly++; }
      i.setAttribute('aria-label', d + (gone ? ' cleared' : ''));
    });
    if (newly && !G.b.isEmpty()) setTimeout(() => beep(880, .12, 'triangle', .05), 120);
    G.digitsReady = true;
  }
  const mult = () => 1 + Math.min(G.combo - 1, 4) * 0.125;
  // Stage N (after N-1 board clears): matches score 25% more per stage, up to double.
  const stageMult = () => Math.min(2, 1 + 0.25 * (G.refills || 0));
  function stageBanner(cleared, bonus) {
    const w = $('.game'); if (!w) return;
    const el = document.createElement('div'); el.className = 'stageb';
    el.innerHTML = '<small>Board cleared!</small><b>Stage ' + (cleared + 1) + '</b><span>+' + bonus + ' bonus points</span><span>Every match ×' + stageMult().toFixed(2).replace(/\.?0+$/, '') + '</span><span>Fresh rows added</span>' +
      (G.cfg.endless ? '<span>+1 add</span>' : '');
    w.appendChild(el);
    [523, 659, 784, 1046, 1318].forEach((f, k) => setTimeout(() => beep(f, .14, 'triangle', .05), k * 80)); buzz('big');
    setTimeout(() => el.remove(), 2200);
  }

  function drawBoard(fx) {
    const b = G.b, EVN = curEvent(); fx = fx || {};
    let h = '';
    b.cells.forEach((x, i) => {
      let cls = 'cell';
      if (x.c) cls += ' c'; else { if (x.g) cls += ' g'; if (x.l) cls += ' l'; if (x.t) cls += ' t'; }
      if (i === G.sel) cls += ' s';
      if (G.hl && !x.c && G.hl.includes(i)) cls += ' h';
      if (fx[i]) cls += ' ' + fx[i];
      h += '<button class="' + cls + '" data-i="' + i + '" aria-label="' + x.v + (x.c ? ' cleared' : x.l ? ' locked' : x.g ? ' gem' : '') + (x.t && !x.c ? ', ' + EVN.item : '') + '">' + x.v + (x.t && !x.c ? '<i class="tok">' + EVN.icon + '</i>' : '') + '</button>';
    });
    $('#board').innerHTML = h;
  }

  // Glowing line that draws itself between the two matched tiles, then fades.
  function drawLink(i, j) {
    if (i > j) { const t = i; i = j; j = t; }   // the connection always runs in reading order, whichever tile was tapped first
    const svg = $('#links'), bd = $('#board'), A = bd.children[i], B = bd.children[j];
    if (!svg || !A || !B) return;
    const o = svg.getBoundingClientRect(), ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect();
    const pt = r => [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2];
    const [ax, ay] = pt(ra), [bx, by] = pt(rb);
    const ci = i % COLS, cj = j % COLS, ri = Math.floor(i / COLS), rj = Math.floor(j / COLS);
    const straight = ri === rj || ci === cj || Math.abs(ci - cj) === Math.abs(ri - rj);
    // end of one row to the start of a later row: run off the right edge and back in from the left
    const segs = straight ? [[ax, ay, bx, by]] : [[ax, ay, o.width + 6, ay], [-6, by, bx, by]];
    const ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'link');
    let delay = 0;
    for (const [x1, y1, x2, y2] of segs) {
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      for (const cls of ['glow', 'core']) {
        const l = document.createElementNS(ns, 'line');
        l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
        l.setAttribute('class', cls); l.style.strokeDasharray = len; l.style.strokeDashoffset = len;
        l.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 200, delay, easing: 'ease-out', fill: 'forwards' });
        g.appendChild(l);
      }
      delay += 200;
    }
    for (const [x, y, d] of [[ax, ay, 0], [bx, by, delay]]) {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 7); c.setAttribute('class', 'spark');
      c.animate([{ r: 3, opacity: 1 }, { r: 20, opacity: 0 }], { duration: 450, delay: d, easing: 'ease-out', fill: 'both' });
      g.appendChild(c);
    }
    svg.appendChild(g);
    g.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: delay + 550, fill: 'forwards' }).onfinish = () => g.remove();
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
    beep(160, .12, 'triangle'); buzz('bad');
    G.sel = null; drawBoard({ [a]: 'x', [i]: 'x' });
  }

  function doMatch(i, j) {
    const b = G.b, now = Date.now();
    G.combo = now - G.lastT < 2500 ? G.combo + 1 : 1; G.lastT = now;
    const tok = [i, j].filter(k => b.cells[k].t && !b.cells[k].c);
    const res = b.match(i, j), gone = res.gone;
    // Number fully cleared: each one in a game is worth 25 more than the last (25, 50, 75…), with no cap.
    let dBonus = 0;
    for (let k = gone.length - 1; k >= 0; k--) dBonus += 25 * (b.numsCleared - k);
    dBonus = Math.round(dBonus * stageMult());
    const pts = Math.round(res.pts * mult() * stageMult()) + dBonus;
    b.score += pts; G.sel = null;
    linkSound(res.gap > 0, G.combo); if (res.gems) setTimeout(() => beep(1320, .15), 160);
    if (res.fullRows.length) setTimeout(() => beep(990, .2, 'triangle'), 120);
    buzz('match');
    drawBoard({ [i]: 'pop', [j]: 'pop' });
    drawLink(i, j);
    hud(res.gems ? 'gems' : gone.length ? 'nums' : null);
    if (tok.length) collectTokens(tok);
    if (dBonus) { const ng = G.cfg.goals.nums;
      toast('All ' + gone.join(' & ') + 's cleared! +' + dBonus + (ng && b.numsCleared < ng ? ' · ' + Math.min(b.numsCleared, ng) + ' of ' + ng + ' numbers' : '')); }
    else if (pts >= 10) toast('+' + pts + (res.fullRows.length ? ' · row cleared!' : ''));
    const after = () => {
      if (!G) return;
      if (res.fullRows.length) { b.collapse(res.fullRows); drawBoard(); hud('rows'); }
      if (goalsMet()) return win();
      if (b.isEmpty()) {
        // Stage clear: bonus points, fresh rows dealt automatically, and every match in the next stage scores more.
        const cleared = G.refills + 1, bonus = 100 * cleared;
        b.score += bonus;
        G.refills++; b.refill(); sprinkle(0);
        if (G.cfg.endless) b.addsLeft++;
        drawBoard(); hud('stage');
        stageBanner(cleared, bonus);
        if (goalsMet()) return win();
      }
      checkStuck(); saveGame();
    };
    if (res.fullRows.length) setTimeout(after, 280); else after();
  }

  function checkStuck() {
    const b = G.b, g = G.cfg.goals;
    if (g.gems && b.gemsGot + b.gemsOnBoard() + b.gemsPending < g.gems) return lose('Not enough gems left to collect.');
    const stuck = !b.findMoves(1).length;
    const canAdd = b.addsLeft > 0 || S.bank.adds > 0;
    $('#add').classList.toggle('pulse', stuck && canAdd);
    $('#add').classList.toggle('wait', !stuck);   // rows can only be added once no pairs are left
    if (stuck && !canAdd) G.cfg.endless ? endEndless() : lose('No moves left and no rows to add.');
    else if (stuck) toast(b.addsLeft ? 'No moves: add rows' : 'No moves: use a bonus row');
  }

  function addRows(force) {
    if (!G || G.over) return;
    const left = force ? [] : G.b.findMoves();
    if (left.length) {
      // A pair is still on the board (often far apart, or hidden among padlocks). Offer to show it for free, or add rows anyway.
      beep(160, .12, 'triangle'); buzz('bad');
      const nh = G.hints + dailyHintsLeft();
      const hard = G.cfg.hard;   // hard levels: no adding rows while a pair is still on the board
      modal('<button class="mclose" id="mx" aria-label="Close">✕</button><h2>A pair is left</h2><p>' + (left.length === 1 ? 'One pair is left' : left.length + ' pairs are left') + ' on the board. ' +
        (hard ? '<b>Hard level:</b> you can only add rows once no pairs are left.' : 'It can be hard to spot, especially around padlocks.') + '</p>' +
        '<div class="stack">' + (nh ? '<button class="btn" id="show">💡 Use a hint (' + nh + ' left)</button>'
          : adsLeft() ? '<button class="btn" id="watch">▶ Watch an ad for a hint</button>' : '') +
        (hard ? '<button class="btn alt" id="ok">Keep looking</button>' : '<button class="btn alt" id="anyway">Add rows anyway</button>') + '</div>', () => {});
      if (nh) $('#show').onclick = () => { closeModal(); hint(); };
      else if ($('#watch')) $('#watch').onclick = () => { closeModal(); adHint(); };
      if (hard) $('#ok').onclick = closeModal;
      else $('#anyway').onclick = () => { closeModal(); addRows(true); };
      $('#mx').onclick = closeModal;
      return;
    }
    if (!G.b.addsLeft && S.bank.adds > 0) { S.bank.adds--; G.b.addsLeft++; save(); toast('Bonus row used'); }
    const from = G.b.cells.length;
    if (!G.b.addRows()) return;
    sprinkle(from);
    beep(330, .15, 'triangle'); G.sel = null;
    drawBoard(); hud();
    const w = $('#wrap'); w.scrollTo({ top: w.scrollHeight, behavior: 'smooth' });
    checkStuck(); saveGame();
  }

  // The hinted pair keeps flashing until the next tap anywhere on the screen.
  function showHint(p, q) {
    G.hl = [p, q]; drawBoard();
    setTimeout(() => document.addEventListener('pointerdown', clearHint, { capture: true, once: true }), 0);
  }
  function clearHint() {
    if (!G || !G.hl) return;
    G.hl = null; document.querySelectorAll('.cell.h').forEach(c => c.classList.remove('h'));
  }
  function hint() {
    if (!G || G.over) return;
    if (!G.hints && !dailyHintsLeft()) return outOfHints();
    const b = G.b, mv = b.findMoves();
    if (!mv.length) { toast('No pairs: add rows'); $('#add').classList.add('pulse'); return; }
    mv.sort((x, y) => (b.cells[y[0]].g + b.cells[y[1]].g) - (b.cells[x[0]].g + b.cells[x[1]].g));
    const [p, q] = mv[0]; G.sel = null;
    if (G.hints) G.hints--; else { if (todayHintsLeft()) hintDay().used++; else S.bank.h = Math.max(0, S.bank.h - 1); save(); }
    showHint(p, q); hud();
    const el = $('#board').children[p]; if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function win() {
    G.over = true; hud(); clearSave(G.cfg.id);
    const cfg = G.cfg, b = G.b;
    let stars = b.addsLeft >= Math.ceil(cfg.adds / 2) ? 3 : b.addsLeft >= 1 ? 2 : 1;
    if (cfg.timer && G.time < cfg.timer * 0.2) stars = Math.min(stars, 2);
    [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => beep(f, .18), k * 110)); buzz('win');
    let next = null, title = 'Level complete!', earned = 0, stamped = 0;
    let streakMsg = '';
    if (cfg.daily) {
      if (!S.daily[cfg.daily]) earned = b.score;
      S.daily[cfg.daily] = Math.max(S.daily[cfg.daily] || 0, stars); title = 'Daily complete!';
      if (cfg.daily === today() && !S.ontime[cfg.daily]) {
        applyFreezes(); S.ontime[cfg.daily] = 1;
        const { n, got } = claimStreakRewards();
        streakMsg = '<div class="reward"><div class="num">🔥 ' + n + '</div><b>day streak!</b><br>' + rewardText(got) +
          got.badges.map(x => '<br>🏅 New badge: <b>' + x + '</b>').join('') + '</div>';
      }
    }
    else {
      const old = S.stars[cfg.id] || 0;
      if (stars > old) earned = old ? Math.round(b.score / 2) : b.score;   // new clears and better stars score points
      if (cfg.hard && !old) { earned *= 2; S.bank.adds++; giveHints(1); streakMsg = '<div class="reward hardwin">🔥 <b>Hard level beaten!</b><br>Double points, +1 bonus row and +1 hint</div>'; }
      S.stars[cfg.id] = Math.max(old, stars);
      if (S.fails) delete S.fails[cfg.id];
      if (cfg.level < NLV - 1) next = [cfg.chapter, cfg.level + 1];
      else {
        if (!old) { S.stampDates = S.stampDates || {}; S.stampDates[cfg.chapter] = today(); stamped = 1; giveHints(3); }
        next = [T.nextCh(cfg.chapter), 0];
        title = cfg.chapter === T.TOUR1 - 1 ? 'World tour complete! Tour II unlocked'
          : cfg.chapter === FIXED - 1 ? 'Maths master! The endless tour begins'
          : CH(cfg.chapter).name + ' stamped!';
      }
    }
    save(); if (earned) award(earned);
    checkAwards(stamped ? 2200 : 900);
    const goalOk = cfg.endless ? '' : '<p class="goalok">🎯 Goal reached: ' + goalList(cfg).map(x => x.s.replace(/^./, c => c.toLowerCase())).join(' and ') + '!' +
      (stars < 3 ? '<br><small>For ' + (stars === 2 ? '3 stars' : 'more stars') + ', ' + (b.addsLeft >= Math.ceil(cfg.adds / 2) ? 'finish with more time on the clock' : 'win with ' + plural(Math.ceil(cfg.adds / 2), 'extra row') + ' unused') + '.</small>' : '') + '</p>';
    // Results, one row each: label on the left, value on the right.
    const stats = '<dl class="wstats">' + [
      ['Score', b.score], ['Pairs matched', b.pairs], ['Extra rows unused', b.addsLeft],
      G.refills && ['Stage reached', G.refills + 1], earned && ['Leaderboard points', '+' + earned], stamped && ['💡 Hints for finishing the city', '+3']
    ].filter(Boolean).map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>';
    const info = '<div class="stars">' + starStr(stars) + '</div>' + goalOk + stats;
    if (stamped) return setTimeout(() => stampCeremony(cfg.chapter, title, info, next), 450);
    setTimeout(() => {
      modal('<h2>' + title + '</h2><div class="stars">' + starStr(stars) + '</div>' + goalOk + streakMsg + stats +
        '<div class="row"><button class="btn alt" id="again">Replay</button>' + (next ? '<button class="btn" id="next">Next</button>' : '<button class="btn" id="done">Done</button>') + '</div>');
      $('#again').onclick = () => startGame(cfg);
      if (next) $('#next').onclick = () => openLevel(T.levelConfig(next[0], next[1])); else $('#done').onclick = G.back;
    }, 450);
  }

  function lose(why) {
    if (G.over) return;
    G.over = true; hud(); clearSave(G.cfg.id); beep(220, .3, 'sawtooth', .05); buzz('lose');
    const back = G.back, cfg = G.cfg;
    if (!cfg.daily) { S.fails = S.fails || {}; S.fails[cfg.id] = (S.fails[cfg.id] || 0) + 1; save(); }
    const f = (S.fails || {})[cfg.id] || 0;
    if (f % 2 === 1 && f < 4) why += ' Fail once more and you get +1 add rows.';
    setTimeout(() => {
      modal('<h2>So close!</h2><p>' + why + '</p><div class="row"><button class="btn alt" id="out">Leave</button><button class="btn" id="again">Try again</button></div>');
      $('#again').onclick = () => startGame(cfg); $('#out').onclick = back;
    }, 400);
  }

  function endEndless() {
    G.over = true; hud(); clearSave('endless');
    const s = G.b.score, rec = s > S.best; if (rec) { S.best = s; save(); }
    if (s >= 4) award(Math.floor(s / 4));
    checkAwards(700);
    modal('<h2>' + (rec ? 'New best!' : 'Game over') + '</h2><p>Score ' + s + ' · best ' + S.best + (G.refills ? '<br>Reached stage ' + (G.refills + 1) : '') + '</p><div class="row"><button class="btn alt" id="out">Home</button><button class="btn" id="again">Play again</button></div>');
    $('#out').onclick = home; $('#again').onclick = () => startGame(T.endlessConfig((Math.random() * 1e9) | 0));
  }

  // ---------- passport ----------
  function passportCount() { return doneChapters().length; }
  function stampHtml(c, opts) {
    const d = CH(c), open = lvUnlocked(c, 0), label = d.tour === 3 ? 'Expedition ' + d.exp : 'Stop ' + (c % T.TOUR1 + 1);
    return '<button class="stamp' + (open ? '' : ' locked') + (opts && opts.round ? ' round' : '') + '" style="--h:' + d.hue + ';--r:' + ((c * 37) % 11 - 5) + 'deg" data-ch="' + c + '"' + (open ? '' : ' disabled') + '>' +
      '<small>' + label + ' · ' + d.country + '</small><h3>' + d.name + '</h3>' +
      '<span class="st">' + (bossDone(c) ? '✓ Stamped · ★ ' + chStars(c) : open ? '★ ' + chStars(c) + '/' + NLV * 3 : 'Locked') + '</span></button>';
  }
  function expeditionStamps() {
    let c = EXP; while (bossDone(c)) c++;
    const from = Math.max(EXP, c - 3), list = [];
    for (let k = from; k <= c + 2; k++) list.push(stampHtml(k));
    return '<div class="stamps">' + list.join('') + '</div>';
  }
  // ---------- passport stamps ----------
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let stampUid = 0;
  // A round rubber-stamp impression in the city's colour, with a rough ink texture.
  function stampSVG(c, cls) {
    const d = CH(c), u = 'st' + (++stampUid), col = d.hue;
    const top = esc(d.name.toUpperCase()), bot = esc(d.country.toUpperCase());
    const fsT = Math.min(19, 230 / Math.max(top.length, 1)), fsB = Math.min(14, 190 / Math.max(bot.length, 1));
    const dt = S.stampDates && S.stampDates[c], when = dt ? dt.slice(8, 10) + ' ' + MON[+dt.slice(5, 7) - 1] + ' ' + dt.slice(0, 4) : 'ARRIVED';
    const label = d.tour === 3 ? 'EXPEDITION ' + d.exp : (d.tour === 2 ? 'TOUR II · ' : '') + 'STOP ' + (c % T.TOUR1 + 1);
    const n = chStars(c), r = (c * 37) % 17 - 8;
    return '<svg class="pstamp' + (cls ? ' ' + cls : '') + '" style="--r:' + r + 'deg" viewBox="0 0 200 200" aria-label="' + esc(d.name) + ' stamp">' +
      '<defs><filter id="' + u + 'f" x="-5%" y="-5%" width="110%" height="110%">' +
      '<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="' + (c % 50) + '" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="3.5" result="d"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency=".055" numOctaves="2" seed="' + (c % 50 + 7) + '" result="m"/>' +
      '<feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 2.05" result="mask"/>' +
      '<feComposite in="d" in2="mask" operator="in"/></filter>' +
      '<path id="' + u + 't" d="M36,100 A64,64 0 0 1 164,100"/><path id="' + u + 'b" d="M26,100 A74,74 0 0 0 174,100"/></defs>' +
      '<g filter="url(#' + u + 'f)" fill="' + col + '" stroke="' + col + '">' +
      '<circle cx="100" cy="100" r="93" fill="none" stroke-width="6"/><circle cx="100" cy="100" r="83" fill="none" stroke-width="2"/>' +
      '<circle cx="100" cy="100" r="52" fill="none" stroke-width="2.5"/>' +
      '<text stroke="none" font-size="' + fsT + '" letter-spacing="2" text-anchor="middle"><textPath href="#' + u + 't" startOffset="50%">' + top + '</textPath></text>' +
      '<text stroke="none" font-size="' + fsB + '" letter-spacing="2" text-anchor="middle"><textPath href="#' + u + 'b" startOffset="50%">' + bot + '</textPath></text>' +
      '<text x="27" y="105" stroke="none" font-size="14" text-anchor="middle">★</text><text x="173" y="105" stroke="none" font-size="14" text-anchor="middle">★</text>' +
      '<text x="100" y="82" stroke="none" font-size="10" letter-spacing="1" text-anchor="middle">' + label + '</text>' +
      '<rect x="44" y="89" width="112" height="22" rx="3" fill="none" stroke-width="2"/>' +
      '<text x="100" y="105" stroke="none" font-size="14" letter-spacing="1" text-anchor="middle">' + when + '</text>' +
      '<text x="100" y="128" stroke="none" font-size="13" text-anchor="middle">' + (n ? '★ ' + n + ' / ' + NLV * 3 : 'ADMITTED') + '</text>' +
      '</g></svg>';
  }
  function stampSound() {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      tone(70, 70, 0.25, 0.12, 'sine', 0.02);                   // whoosh in
      tone(160, 45, 0.62, 0.32, 'sine', 0.45);                  // thump
      tone(900, 160, 0.62, 0.07, 'square', 0.05);               // click of the rubber
      tone(1320, 1320, 0.95, 0.35, 'sine', 0.05);               // little ding
    } catch (e) {}
  }
  // Shown the first time a city's boss level is beaten: the stamp slams onto a passport page.
  function stampCeremony(c, title, info, next) {
    const d = CH(c), nd = CH(next[0]);
    const dots = Array.from({ length: 9 }, (_, k) => {
      const a = k / 9 * 6.283 + (c % 5), rr = 47 + (k * 13) % 9;
      return '<i style="left:' + (50 + Math.cos(a) * rr).toFixed(1) + '%;top:' + (50 + Math.sin(a) * rr).toFixed(1) + '%;--s:' + (4 + (k * 7) % 6) + 'px"></i>';
    }).join('');
    modal('<div class="pp" style="--h:' + d.hue + '"><div class="pp-head">PASSPORT · TENFOLD WORLD TOUR</div>' +
      '<div class="pp-slot">' + stampSVG(c, 'slam') + '<div class="splat">' + dots + '</div></div>' +
      '<div class="pp-foot">' + (bossCount()) + ' stamp' + (bossCount() === 1 ? '' : 's') + ' collected</div></div>' +
      '<h2 class="pp-title">' + title + '</h2>' + info +
      '<div class="stack"><button class="btn" id="next">Next stop: ' + esc(nd.name) + ' ▸</button><button class="btn alt" id="pass">Passport</button></div>');
    $('#modal').classList.add('ceremony');
    stampSound(); setTimeout(() => buzz('stamp'), 620);
    $('#pass').onclick = () => { closeModal(); passport(); };
    $('#next').onclick = () => openLevel(T.levelConfig(next[0], next[1]));
  }
  function bossCount() { return doneChapters().length; }
  function passport() {
    stopGame();
    const got = [];
    for (const c of doneChapters()) got.push('<button class="pslot" data-ch="' + c + '" aria-label="' + esc(CH(c).name) + '">' + stampSVG(c) + '</button>');
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Passport</h1><span class="chip">' + got.length + (got.length === 1 ? ' stamp' : ' stamps') + '</span></div>' +
      (got.length ? '<div class="pbook">' + got.join('') + '</div>'
        : '<p class="intro" style="--h:var(--coral)">No stamps yet. Beat a city’s boss level (level 10) to stamp your passport.</p>') + tabbar('pass');
    bindTabs(); $('#back').onclick = home;
    app.querySelectorAll('.pslot').forEach(b => b.onclick = () => chapter(+b.dataset.ch));
  }

  // ---------- weekly events ----------
  // Each week (Monday to Sunday) has a theme. Some tiles carry the week's collectable: clear those tiles
  // in any mode to collect it. Reaching each target pays out a reward; the last one gives a trophy.
  const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 11.2 21.5 3 15 21l-3.6-7.6z" fill="#fff" stroke="#1f6f78" stroke-width="1.7" stroke-linejoin="round"/><path d="M21.5 3 11.4 13.4M11.4 13.4l-.6 5.4 3-3" fill="none" stroke="#1f6f78" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  const EVENTS = [
    { id: 'plane', icon: PLANE, name: 'Paper Plane Week', item: 'paper plane', hue: '#1f6f78' },
    { id: 'post', icon: '💌', name: 'Postcard Rally', item: 'postcard', hue: '#ef5b3f' },
    { id: 'case', icon: '🧳', name: 'Lost Luggage', item: 'suitcase', hue: '#a8642a' },
    { id: 'balloon', icon: '🎈', name: 'Balloon Festival', item: 'balloon', hue: '#d64161' },
    { id: 'shell', icon: '🐚', name: 'Seashell Hunt', item: 'seashell', hue: '#2a9d8f' },
    { id: 'compass', icon: '🧭', name: 'Compass Quest', item: 'compass', hue: '#6a4c93' }
  ];
  const EV_GOALS = [{ n: 5, hints: 1 }, { n: 15, freeze: 1 }, { n: 30, adds: 2, hints: 1 }, { n: 50, pts: 250 }, { n: 80, hints: 2 }, { n: 120, adds: 2, hints: 2, trophy: 1 }];
  const EV_RATE = 0.09;   // share of tiles that carry a collectable
  function eventFor(wk) {
    const idx = Math.round((new Date(wk + 'T12:00:00') - new Date('2026-12-07T12:00:00')) / 6048e5);
    return EVENTS[((idx % EVENTS.length) + EVENTS.length) % EVENTS.length];
  }
  function curEvent() {
    const wk = weekKey(new Date());
    if (!S.ev || S.ev.wk !== wk) S.ev = { wk, n: 0, got: 0 };
    return eventFor(wk);
  }
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : w.endsWith('s') ? 'es' : 's');
  const evRewardText = k => [k.hints && '+' + plural(k.hints, 'hint'), k.adds && '+' + plural(k.adds, 'bonus row'), k.freeze && '+1 streak freeze', k.pts && '+' + k.pts + ' leaderboard points', k.trophy && 'event trophy 🏆'].filter(Boolean).join(', ');
  function evLeft() {
    const ms = addDays(new Date(S.ev.wk + 'T00:00:00'), 7) - Date.now();
    return ms > 864e5 ? Math.floor(ms / 864e5) + 'd ' + Math.floor(ms % 864e5 / 36e5) + 'h' : Math.max(0, Math.floor(ms / 36e5)) + 'h ' + Math.max(0, Math.floor(ms % 36e5 / 6e4)) + 'm';
  }
  function sprinkle(from) {
    const cs = G.b.cells;
    for (let i = from; i < cs.length; i++) if (!cs[i].c && !cs[i].g && Math.random() < EV_RATE) cs[i].t = true;
  }
  function collectTokens(idxs) {
    const e = curEvent();
    S.ev.n += idxs.length;
    idxs.forEach((i, k) => flyToken(i, e, k * 90));
    setTimeout(() => beep(1500, .08, 'sine', .05), 300);
    let k;
    while ((k = EV_GOALS[S.ev.got]) && S.ev.n >= k.n) {
      S.ev.got++;
      if (k.adds) S.bank.adds += k.adds;
      if (k.hints) giveHints(k.hints);
      if (k.freeze) S.freezes = Math.min(MAX_FREEZES, S.freezes + k.freeze);
      if (k.pts) award(k.pts);
      if (k.trophy) { S.trophies = S.trophies || {}; S.trophies[S.ev.wk] = e.id; checkAwards(900); }
      celebrate({ kicker: e.name, icon: e.icon, hue: e.hue, title: k.trophy ? 'Event complete!' : k.n + ' ' + e.item + 's collected!',
        text: k.trophy ? 'You collected ' + k.n + ' ' + e.item + 's this week. Champion!' : 'Keep clearing marked tiles for the next reward.', reward: '🎁 ' + evRewardText(k) }, 750);
    }
    save();
  }
  function flyToken(i, e, delay) {
    const from = $('#board') && $('#board').children[i], to = $('#evchip');
    if (!from || !to) return;
    const a = from.getBoundingClientRect(), z = to.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'fly'; f.innerHTML = e.icon;
    f.style.left = (a.left + a.width / 2 - 14) + 'px'; f.style.top = (a.top + a.height / 2 - 14) + 'px';
    document.body.appendChild(f);
    const dx = z.left + 18 - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2);
    f.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'translate(' + dx * .4 + 'px,' + (dy * .4 - 40) + 'px) scale(1.5)', offset: .4 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.6)', opacity: .9 }],
      { duration: 650, delay, easing: 'ease-in', fill: 'both' }).onfinish = () => {
      f.remove(); const c = $('#evchip'); if (c) { c.querySelector('b').textContent = S.ev.n; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
    };
  }
  function eventsPage(back) {
    stopGame();
    const e = curEvent(), n = S.ev.n, nx = EV_GOALS[S.ev.got], prev = S.ev.got ? EV_GOALS[S.ev.got - 1].n : 0;
    const pct = nx ? Math.round(100 * (n - prev) / (nx.n - prev)) : 100;
    const soon = [1, 2, 3].map(w => { const wk = ymd(addDays(new Date(S.ev.wk + 'T12:00:00'), 7 * w)), x = eventFor(wk);
      return '<li><span class="md evi">' + x.icon + '</span><span class="mt"><b>' + x.name + '</b><small>From ' + new Date(wk + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + '</small></span></li>'; }).join('');
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Weekly event</h1><span class="chip">⏳ ' + evLeft() + '</span></div>' +
      '<section class="streak evhero" style="background:' + e.hue + '"><div class="flame evbig">' + e.icon + '</div><div class="sbody"><b>' + e.name + '</b>' +
      '<small>Clear tiles marked with a ' + e.item + ' in any level, daily puzzle or Endless game.</small>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div><small><b>' + n + '</b> collected · ' + (nx ? (nx.n - n) + ' more for: ' + evRewardText(nx) : 'Event complete! Trophy earned 🏆') + '</small></div></section>' +
      '<h2 class="sec">Rewards</h2><ol class="miles">' + EV_GOALS.map((k, i) => {
        const done = i < S.ev.got;
        return '<li class="' + (done ? 'on' : '') + '"><span class="md">' + k.n + '</span><span class="mt"><b>' + (k.trophy ? 'Event champion' : 'Collect ' + k.n) + '</b><small>' + evRewardText(k) + '</small></span><span class="ms">' + (done ? '✓' : '') + '</span></li>';
      }).join('') + '</ol>' +
      '<h2 class="sec">Coming up</h2><ol class="miles">' + soon + '</ol>' +
      '<p class="lbsub" style="text-align:center">A new event starts every Monday. Rewards are added straight to your bonus rows and freezes. Collectables reset when the week ends.</p>';
    $('#back').onclick = back || home;
  }

  // ---------- reward pop-ups ----------
  // Rewards and awards are celebrated with a card that stays until it's tapped. Several queue up one after another.
  const popQ = [];
  let popT = null;
  function celebrate(p, delay) {
    popQ.push(p);
    if (!$('#pop') && !popT) popT = setTimeout(nextPop, delay || 0);
  }
  function nextPop() {
    popT = null;
    const p = popQ.shift(); if (!p) return;
    const conf = Array.from({ length: 14 }, (_, k) => '<i style="--a:' + (k * 25.7) + 'deg;--d:' + (70 + (k * 37) % 50) + 'px;--c:' + ['#ef5b3f', '#f6b93b', '#1f6f78', '#2a9d8f'][k % 4] + '"></i>').join('');
    const el = document.createElement('div'); el.className = 'rpop'; el.id = 'pop';
    el.innerHTML = '<div class="popcard" role="dialog" aria-modal="true" aria-label="' + esc(p.title) + '"><small>' + p.kicker + '</small>' +
      '<div class="popi" style="--h:' + (p.hue || 'var(--sun)') + '"><span class="rays"></span><span class="ico">' + p.icon + '</span><span class="conf">' + conf + '</span></div>' +
      '<h2>' + p.title + '</h2><p>' + p.text + '</p>' + (p.reward ? '<div class="popr">' + p.reward + '</div>' : '') +
      '<button class="btn" id="popok">' + (popQ.length ? 'Next' : 'Nice!') + '</button></div>';
    document.body.appendChild(el);
    [784, 988, 1175, 1568].forEach((f, k) => setTimeout(() => beep(f, .16, 'triangle', .05), 150 + k * 90)); buzz('big');
    const ok = el.querySelector('#popok'); ok.focus();
    ok.onclick = () => { el.classList.add('out'); setTimeout(() => { el.remove(); if (popQ.length) nextPop(); }, 180); };
  }
  // Pop up any awards earned since last time. The first run just records what was already earned.
  function checkAwards(delay) {
    const L = awardList(), first = !S.awSeen;
    S.awSeen = S.awSeen || {};
    let any = false;
    for (const a of L) if (a.done && !S.awSeen[a.name]) {
      S.awSeen[a.name] = today(); any = true;
      if (!first) celebrate({ kicker: 'Award unlocked', icon: a.icon, title: a.name, text: a.desc + '. Find all your awards in Settings.' }, delay);
    }
    if (any || first) save();
    gcAchievements();
  }

  // ---------- awards ----------
  function awardList() {
    const stamps = passportCount(), st = totalStars(), dl = Object.keys(S.daily).length, tro = Object.keys(S.trophies || {}).length, sk = streak();
    const A = [
      ['🛂', 'First stamp', 'Beat your first city boss', stamps, 1], ['🧳', 'Globetrotter', 'Collect 5 passport stamps', stamps, 5],
      ['🌍', 'World traveller', 'Finish World Tour I', bossDone(T.TOUR1 - 1) ? 1 : 0, 1], ['🧠', 'Maths master', 'Finish World Tour II', bossDone(FIXED - 1) ? 1 : 0, 1],
      ['🗺️', 'Explorer', 'Collect 40 passport stamps', stamps, 40], ['⭐', 'Star collector', 'Earn 100 stars', st, 100], ['🌟', 'Star gazer', 'Earn 300 stars', st, 300],
      ['📅', 'Regular', 'Finish 7 daily puzzles', dl, 7], ['🗓️', 'Devoted', 'Finish 30 daily puzzles', dl, 30], ['💯', 'Daily century', 'Finish 100 daily puzzles', dl, 100],
      ['🏃', 'Marathon', 'Score 1,000 in Endless', S.best, 1000], ['🚀', 'Ultra marathon', 'Score 3,000 in Endless', S.best, 3000],
      ['🏆', 'Event champion', 'Complete a weekly event', tro, 1], ['👑', 'Event legend', 'Complete 5 weekly events', tro, 5]
    ];
    for (const m of MILESTONES) A.push(['🔥', m.badge, m.d + '-day daily streak', S.badges[m.badge] ? m.d : Math.min(sk, m.d), m.d]);
    return A.map(([icon, name, desc, v, goal]) => ({ icon, name, desc, v: Math.min(v, goal), goal, done: v >= goal }));
  }
  function awardsPage(back) {
    stopGame();
    const L = awardList(), got = L.filter(a => a.done).length;
    L.sort((a, b) => b.done - a.done);
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Awards</h1><span class="chip">🏅 ' + got + '/' + L.length + '</span></div>' +
      '<div class="awards">' + L.map(a => '<div class="aw' + (a.done ? ' on' : '') + '"><span class="ai">' + a.icon + '</span><b>' + esc(a.name) + '</b><small>' + a.desc + '</small>' +
        (a.done ? '<span class="ok">✓ Earned</span>' : '<div class="pbar"><i style="width:' + Math.round(100 * a.v / a.goal) + '%"></i></div><small>' + a.v + ' / ' + a.goal + '</small>') + '</div>').join('') + '</div>';
    $('#back').onclick = back || home;
  }

  // ---------- purchases ----------
  // The phone apps take payment through a store plugin (RevenueCat's Capacitor plugin registers as "Purchases").
  // Until it is installed and a key is set below, the shop explains instead of selling. The web version has no ads.
  const STORE_KEY = '';                // RevenueCat public API key for the app, once the products exist
  const NO_ADS_ID = 'remove_ads';      // entitlement id set up in the store dashboard
  const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  let storeReady = null;
  function store() {
    const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases;
    if (!P || !STORE_KEY || !isNative()) return null;
    storeReady = storeReady || P.configure({ apiKey: STORE_KEY }).then(() => P);
    return storeReady;
  }
  const hasNoAds = info => !!(info && info.entitlements && info.entitlements.active && info.entitlements.active[NO_ADS_ID]);
  function shopInfo(title, text) {
    modal('<h2>' + title + '</h2><p>' + text + '</p><div class="row"><button class="btn" id="ok">OK</button></div>', () => {});
    $('#ok').onclick = closeModal;
  }
  async function buyNoAds(redraw) {
    if (S.noAds) return shopInfo('Ads removed', 'Thanks for supporting Tenfold! Ads are switched off on this device.');
    const st = store();
    if (!st) return shopInfo('Remove ads', isNative() ? 'The shop isn’t open in this test version yet. Ads only play when you choose to watch one for a hint.' : 'Ads only play when you choose to watch one for a hint. In the iPhone and Android apps, a one-off purchase will give you those rewards without watching ads.');
    try {
      const P = await st, off = await P.getOfferings(), pk = off.current && off.current.availablePackages[0];
      if (!pk) return shopInfo('Remove ads', 'The shop is unavailable right now. Please try again later.');
      const r = await P.purchasePackage({ aPackage: pk });
      if (hasNoAds(r.customerInfo)) { S.noAds = 1; save(); toast('Ads removed. Thank you!'); redraw(); }
    } catch (e) { toast('Purchase cancelled'); }
  }
  async function restorePurchases(redraw) {
    const st = store();
    if (!st) return shopInfo('Restore purchases', isNative() ? 'The shop isn’t open in this test version yet, so there’s nothing to restore.' : 'Purchases are made in the iPhone and Android apps. Restore them there from Settings, signed in to the same Apple or Google account.');
    try {
      const P = await st, r = await P.restorePurchases();
      if (hasNoAds(r.customerInfo)) { S.noAds = 1; save(); toast('Purchases restored'); redraw(); }
      else toast('No purchases found for this account');
    } catch (e) { toast('Couldn’t reach the store. Try again later'); }
  }

  // ---------- rewarded ads ----------
  // Ads only play when the player chooses to watch one for a hint. In the phone apps they come from
  // Google AdMob. AD_TESTING = true swaps in Google's test ads (use while developing, never in a release build).
  // In a browser a short sample ad stands in. Players who bought Remove ads get the reward without the ad.
  const AD_LIMIT = 5;   // ad rewards per day
  const AD_TESTING = false;
  const AD_UNIT = AD_TESTING ? { android: 'ca-app-pub-3940256099942544/5224354917', ios: 'ca-app-pub-3940256099942544/1712485313' }
    : { android: 'ca-app-pub-4655660253477641/7738047185', ios: 'ca-app-pub-4655660253477641/3977610627' };
  let adReady = null;
  // Runs once per launch in the phone apps, before any ad: Apple's tracking permission prompt (iOS),
  // then Google's consent form where the law needs one (UK/EEA), then the ads SDK starts.
  function adsConsent() {
    const A = isNative() && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    if (!A) return Promise.resolve();
    return adReady = adReady || (async () => {
      if (window.Capacitor.getPlatform() === 'ios') try {
        let st = (await A.trackingAuthorizationStatus()).status;
        if (st === 'notDetermined') { await A.requestTrackingAuthorization(); st = (await A.trackingAuthorizationStatus()).status; }
        if (S.att !== st) { if (S.adsPersonal === undefined || !S.att) S.adsPersonal = st === 'authorized'; S.att = st; save(); }
      } catch (e) {}
      try {
        let info = await A.requestConsentInfo();
        if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await A.showConsentForm();
        S.adsPrivOpt = info.privacyOptionsRequirementStatus === 'REQUIRED'; save();
      } catch (e) {}
      await A.initialize({ initializeForTesting: AD_TESTING });
    })();
  }
  function adsLeft() { const d = today(); if (!S.adDay || S.adDay.d !== d) S.adDay = { d, n: 0 }; return Math.max(0, AD_LIMIT - S.adDay.n); }
  function watchAd(onReward) {
    if (adsLeft() <= 0) return toast('No more ad rewards today. Come back tomorrow!');
    const done = () => { S.adDay.n++; save(); onReward(); };
    if (S.noAds) { toast('Ad-free reward. Thanks for supporting Tenfold!'); return done(); }
    const A = isNative() && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    if (A) return nativeAd(A, done);
    sampleAd(done);
  }
  async function nativeAd(A, done) {
    const veil = document.createElement('div'); veil.className = 'adv'; veil.id = 'adv'; veil.innerHTML = '<div class="advin"><b>Loading ad…</b></div>';
    document.body.appendChild(veil);
    let got = false, h = null;
    try {
      await adsConsent();
      h = await A.addListener('onRewardedVideoAdReward', () => { got = true; });
      const platform = window.Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
      await A.prepareRewardVideoAd({ adId: AD_UNIT[platform], isTesting: AD_TESTING, npa: !S.adsPersonal });
      const r = await A.showRewardVideoAd();
      if (r && r.amount) got = true;
    } catch (e) { toast('Couldn’t load an ad right now. Try again later'); }
    if (h && h.remove) h.remove();
    veil.remove();
    if (got) done();
  }
  // Browser stand-in for a rewarded video: 5 seconds, skippable without the reward.
  function sampleAd(done) {
    const el = document.createElement('div'); el.className = 'adv'; el.id = 'adv';
    el.innerHTML = '<div class="advin"><button class="mclose" id="advx" aria-label="Close ad">✕</button><small>Sample ad</small>' +
      '<div class="advart">' + GLOBE + '<b>Your ad here</b><span>In the phone apps a short video ad plays here.</span></div>' +
      '<div class="advbar"><i id="advp"></i></div><p id="advt">Reward in 5s</p><button class="btn" id="advok" disabled>Collect hint</button></div>';
    document.body.appendChild(el);
    let t = 5;
    const iv = setInterval(() => {
      t--; $('#advp').style.width = (100 * (5 - t) / 5) + '%';
      if (t > 0) $('#advt').textContent = 'Reward in ' + t + 's';
      else { clearInterval(iv); $('#advt').textContent = 'Thanks for watching!'; const b = $('#advok'); b.disabled = false; b.focus(); }
    }, 1000);
    const close = ok => { clearInterval(iv); el.remove(); if (ok) done(); else toast('Ad closed early: no reward'); };
    $('#advx').onclick = () => close(false);
    $('#advok').onclick = () => close(true);
  }
  // One extra hint for the current game, used straight away.
  function adHint() {
    watchAd(() => { if (!G || G.over) return; G.hints++; hud(); toast('💡 +1 hint'); beep(1100, .12); setTimeout(hint, 250); });
  }
  function outOfHints() {
    const n = adsLeft();
    modal('<button class="mclose" id="mx" aria-label="Close">✕</button><h2>Out of hints</h2><p>' + (n ? 'Watch a short ad for a hint now. ' : 'You’ve used today’s ad hints. ') + 'Finish cities and beat hard levels to win more.</p>' +
      '<div class="stack">' + (n ? '<button class="btn" id="ad">▶ Watch an ad for a hint</button><small class="adleft">' + n + ' ad hint' + (n === 1 ? '' : 's') + ' left today</small>' : '') +
      '<button class="btn alt" id="ok">Keep playing</button></div>', () => {});
    $('#mx').onclick = closeModal; $('#ok').onclick = closeModal;
    if (n) $('#ad').onclick = () => { closeModal(); adHint(); };
  }

  // ---------- privacy ----------
  function privacyPage(back) {
    stopGame();
    const draw = () => {
      app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Privacy</h1></div>' +
        '<div class="setlist"><p class="pnote"><b>What Tenfold keeps.</b> Your progress, settings and rewards are saved only on this device. There’s no account and no analytics. ' +
        'Ads only play when you choose to watch one for a hint; in the phone apps they come from Google AdMob, which may use your device’s advertising ID (see the privacy policy). ' +
        'If you play from a shared link with a leaderboard, your weekly and monthly points are shown to the other players under your profile name. On iPhone, rankings use Apple Game Center: if you’re signed in, your points are sent to Apple and shown next to your Game Center name.</p></div>' +
        '<h2 class="sec">Your choices</h2><div class="setlist">' +
        '<button class="set" id="lbs">Show my points on the leaderboard <span>' + (S.lbOff ? 'Off' : 'On') + '</span></button>' +
        '<button class="set" id="pad">Personalised ads <span>' + (S.adsPersonal ? 'On' : 'Off') + '</span></button>' +
        (isNative() && S.adsPrivOpt ? '<button class="set" id="adc">Ad privacy choices <span>›</span></button>' : '') +
        '<p class="pnote">Ads only play when you choose to watch one for a reward. Off means you only see ads that aren’t based on your activity.' +
        (S.att === 'denied' ? ' You turned off tracking for this app, so ads can’t be personalised on this iPhone (change it in Settings › Privacy & Security › Tracking).' : '') + '</p></div>' +
        '<h2 class="sec">Your rights</h2><div class="setlist">' +
        '<button class="set" id="pol">Read the privacy policy <span>›</span></button>' +
        '<button class="set" id="exp">Download my data <span>›</span></button>' +
        '<button class="set danger" id="del">Delete all my data <span>›</span></button>' +
        '<p class="pnote">Questions about your data? Email <b>tenfoldgame.support@gmail.com</b></p>' +
        '<p class="pnote">Deleting removes your progress, rewards and settings from this device and your points from the leaderboard. It can’t be undone.</p></div>';
      $('#back').onclick = back || settings;
      $('#lbs').onclick = () => { S.lbOff = !S.lbOff; save(); push(); gcSync(); toast(S.lbOff ? 'Your points are hidden from the leaderboard' : 'Your points are shown on the leaderboard'); draw(); };
      $('#pad').onclick = () => { S.adsPersonal = !S.adsPersonal; save(); draw(); };
      if ($('#adc')) $('#adc').onclick = () => { const A = window.Capacitor.Plugins.AdMob; A.showPrivacyOptionsForm().catch(() => toast('Couldn’t open the ad choices right now')); };
      $('#pol').onclick = () => { const w = window.open('privacy-policy.html', '_blank'); if (!w) location.href = 'privacy-policy.html'; };
      $('#exp').onclick = () => {
        const data = JSON.stringify({ app: 'Tenfold World Tour', exported: new Date().toISOString(), progress: S }, null, 2);
        try {
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = 'tenfold-my-data.json';
          document.body.appendChild(a); a.click(); a.remove(); toast('Your data file is downloading');
        } catch (e) { modal('<h2>Your data</h2><textarea class="dump" readonly>' + esc(data) + '</textarea><div class="row"><button class="btn" id="ok">Done</button></div>', () => {}); $('#ok').onclick = closeModal; }
      };
      let armed = false;
      $('#del').onclick = e => {
        if (!armed) { armed = true; e.currentTarget.firstChild.textContent = 'Tap again to delete everything '; return; }
        S.lbOff = 1; push();
        S = { stars: {}, daily: {}, best: 0, sound: true, vibe: true, seen: {} }; normalize();
        try { localStorage.removeItem(KEY); } catch (er) {}
        save(); toast('All your data has been deleted'); home();
      };
    };
    draw();
  }

  // ---------- leaderboard (shared with everyone the game is shared with) ----------
  function weekKey(d) { const m = new Date(d); m.setDate(m.getDate() - (m.getDay() + 6) % 7); return ymd(m); }
  function lbPoints() {
    const d = new Date(), wk = weekKey(d), mo = ymd(d).slice(0, 7), L = S.lb || {};
    return { wk, mo, wp: L.wk === wk ? L.wp || 0 : 0, mp: L.mo === mo ? L.mp || 0 : 0 };
  }
  let DB = null, USER = null, ME = null, writing = Promise.resolve();
  (async () => {
    try {
      if (!window.claude || !window.claude.use) return;
      DB = await window.claude.use('db'); USER = await window.claude.use('user');
      if (USER) ME = await USER.id();
      if (DB && ME) push();
    } catch (e) { DB = null; }
  })();
  function push() {
    if (!DB || !ME) return;
    const p = lbPoints(), off = !!S.lbOff;
    writing = writing.then(() => DB.doc('lb/' + ME).set({ wk: p.wk, wp: off ? 0 : p.wp, mo: p.mo, mp: off ? 0 : p.mp, at: Date.now() })).catch(() => {});
  }
  function award(n) {
    const p = lbPoints(), all = Math.max((S.lb && S.lb.all) || 0, p.mp) + n;
    S.lb = { wk: p.wk, wp: p.wp + n, mo: p.mo, mp: p.mp + n, all }; save(); push(); gcSync();
  }

  // ---------- Apple Game Center (iPhone app): weekly and all-time leaderboards ----------
  // Leaderboard IDs must match the ones set up in App Store Connect (Features > Game Center).
  const GC_WEEK = 'tenfold.weekly', GC_ALL = 'tenfold.alltime';
  const GC = NATIVE && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'ios' && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('GameCenter') : null;
  let gcMe = null;   // { authenticated, name } once Game Center has answered
  function gcSignIn() {
    if (!GC) return Promise.resolve(null);
    return GC.signIn().then(r => { gcMe = r; gcSync(); gcAchievements(); return r; }).catch(() => null);
  }
  function gcSync() {
    if (!GC || !gcMe || !gcMe.authenticated || S.lbOff) return;
    const p = lbPoints(), all = Math.max((S.lb && S.lb.all) || 0, p.mp);
    if (p.wp > 0) GC.submitScore({ leaderboardIDs: [GC_WEEK], score: p.wp }).catch(() => {});
    if (all > 0) GC.submitScore({ leaderboardIDs: [GC_ALL], score: all }).catch(() => {});
  }
  if (GC) setTimeout(gcSignIn, 1500);   // after the splash: first time shows Apple's sign-in, later a "Welcome back" banner
  // Game Center achievements mirror the in-game awards. IDs must match App Store Connect (store/achievements.md).
  const GC_ACH = {
    'First stamp': 'first_stamp', 'Globetrotter': 'globetrotter', 'World traveller': 'world_traveller', 'Maths master': 'maths_master',
    'Explorer': 'explorer', 'Star collector': 'star_collector', 'Star gazer': 'star_gazer', 'Regular': 'daily_7', 'Devoted': 'daily_30',
    'Daily century': 'daily_100', 'Marathon': 'endless_1000', 'Ultra marathon': 'endless_3000', 'Event champion': 'event_1', 'Event legend': 'event_5',
    'Warming up': 'streak_3', 'Week warrior': 'streak_7', 'Fortnight flame': 'streak_14', 'Monthly master': 'streak_30',
    'Unstoppable': 'streak_60', 'Century club': 'streak_100', 'Year of numbers': 'streak_365'
  };
  // Sends progress that changed since last time (Game Center keeps the highest value, so only increases are sent).
  function gcAchievements() {
    if (!GC || !gcMe || !gcMe.authenticated) return;
    const sent = S.gcAch || {}, out = [];
    for (const a of awardList()) {
      const id = GC_ACH[a.name]; if (!id) continue;
      const pct = a.done ? 100 : Math.floor(100 * a.v / a.goal);
      if (pct > (sent[id] || 0)) out.push({ id: 'tenfold.' + id, percent: pct, key: id });
    }
    if (!out.length) return;
    GC.reportAchievements({ achievements: out.map(o => ({ id: o.id, percent: o.percent })) })
      .then(() => { S.gcAch = Object.assign({}, S.gcAch, Object.fromEntries(out.map(o => [o.key, o.percent]))); save(); }).catch(() => {});
  }
  function gcBox(box) {
    const all = Math.max((S.lb && S.lb.all) || 0, lbPoints().mp);
    const draw = () => {
      const ok = gcMe && gcMe.authenticated;
      box.innerHTML = ok
        ? '<li class="lbmsg">Signed in to Game Center as <b>' + esc(gcMe.name || 'you') + '</b>. All-time points: <b>' + all + '</b>.</li>' +
          '<li class="lbgc"><button class="btn" id="gcw">This week’s ranking</button><button class="btn alt" id="gca">All-time ranking</button><button class="btn alt" id="gcx">Game Center achievements</button></li>' +
          (S.lbOff ? '<li class="lbmsg">Your points are hidden (Settings › Show my points on the leaderboard).</li>' : '')
        : '<li class="lbmsg">Rankings use <b>Game Center</b>. Sign in to compare your points with players everywhere. If nothing appears, sign in under iPhone Settings › Game Center.</li>' +
          '<li class="lbgc"><button class="btn" id="gcs">Sign in to Game Center</button></li>';
      if (ok) { $('#gcw').onclick = () => GC.showLeaderboard({ leaderboardID: GC_WEEK }).catch(() => toast('Couldn’t open Game Center')); $('#gca').onclick = () => GC.showLeaderboard({ leaderboardID: GC_ALL }).catch(() => toast('Couldn’t open Game Center')); $('#gcx').onclick = () => GC.showAchievements().catch(() => toast('Couldn’t open Game Center')); }
      else $('#gcs').onclick = () => { box.innerHTML = '<li class="lbmsg">Opening Game Center…</li>'; gcSignIn().then(draw); };
    };
    if (gcMe) draw(); else { box.innerHTML = '<li class="lbmsg">Connecting to Game Center…</li>'; gcSignIn().then(draw); }
  }
  async function leaderboard(tab) {
    stopGame();
    const p = lbPoints(), mine = tab === 'wk' ? p.wp : p.mp;
    const period = tab === 'wk' ? 'Week of ' + new Date(p.wk + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
      : new Date(p.mo + '-15T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    app.innerHTML = '<div class="top"><button class="ib" id="back" aria-label="Back">←</button><h1>Leaderboard</h1></div>' +
      (GC ? '<p class="lbsub">This week: <b>' + p.wp + ' pts</b></p>'
        : '<div class="tabs"><button class="tab' + (tab === 'wk' ? ' on' : '') + '" id="tw">This week</button><button class="tab' + (tab === 'mo' ? ' on' : '') + '" id="tm">This month</button></div>' +
          '<p class="lbsub">' + period + ' · you: <b>' + mine + ' pts</b></p>') +
      '<ol class="lb" id="lb"><li class="lbmsg">Loading…</li></ol>' +
      '<p class="lbsub">Points come from new wins (the level’s score), better stars (half), daily puzzles and a quarter of each Endless score. ' + (GC ? 'The weekly ranking resets every Monday.' : 'Resets every Monday and every 1st.') + '</p>';
    $('#back').onclick = me; if (!GC) { $('#tw').onclick = () => leaderboard('wk'); $('#tm').onclick = () => leaderboard('mo'); }
    const box = $('#lb');
    if (GC) return gcBox(box);
    if (!DB) { box.innerHTML = '<li class="lbmsg">' + (NATIVE ? 'Online leaderboards are coming soon. Your points are being counted.' : 'The shared leaderboard works when the game is opened on Claude while signed in. Your points still count here.') + '</li>'; return; }
    const key = tab === 'wk' ? 'wk' : 'mo', pts = tab === 'wk' ? 'wp' : 'mp', want = tab === 'wk' ? p.wk : p.mo;
    const timer = setTimeout(() => { box.innerHTML = '<li class="lbmsg">Can’t reach the leaderboard right now.</li>'; }, 10000);
    try {
      await writing;
      const snap = await DB.collection('lb').where(key, '==', want).orderBy(pts, 'desc').limit(50).get();
      clearTimeout(timer);
      const rows = snap.docs.map(d => ({ id: d.id, v: +(d.data() || {})[pts] || 0 })).filter(r => r.v > 0);
      if (!rows.length) { box.innerHTML = '<li class="lbmsg">No scores yet this ' + (tab === 'wk' ? 'week' : 'month') + '. Win a level to get on the board!</li>'; return; }
      let names = {};
      try { names = USER ? await USER.profiles(rows.map(r => r.id)) : {}; } catch (e) {}
      box.innerHTML = rows.map((r, i) => '<li class="' + (r.id === ME ? 'me' : '') + '"><span class="rk">' + (i + 1) + '</span><span class="nm">' +
        esc((names[r.id] && names[r.id].name) || (r.id === ME ? 'You' : 'Player')) + (r.id === ME ? ' (you)' : '') + '</span><span class="pt">' + r.v + '</span></li>').join('');
    } catch (e) {
      clearTimeout(timer);
      box.innerHTML = '<li class="lbmsg">Can’t load the leaderboard right now.</li>';
    }
  }

  // save when the app is put away (switching apps, locking the phone, closing the tab)
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.addEventListener('pagehide', saveGame);

  // no zooming on quick double taps or pinches (iPhone Safari and the app's web view)
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal') && !G) closeModal(); });
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  }
  home();
  if (isNative()) setTimeout(adsConsent, 1500);
}
