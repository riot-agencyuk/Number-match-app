/* Tenfold animated tutorial: a mini board that plays each rule out with a tapping finger.
   TenfoldTutorial(el, { rules }) mounts into el and returns { stop }. */
(function (root) {
  'use strict';
  const T = root.Tenfold;

  function mount(el, opts) {
    opts = opts || {};
    const general = !opts.rules;   // opened from the home screen, not from a particular level
    const rules = opts.rules || [{ t: 'sum', n: 10 }];
    const isDefault = rules.length === 1 && rules[0].t === 'sum' && rules[0].n === 10;
    // the usual "sum to 10" needs no badge; only other rules are shown
    const PLAIN = T.rulesLabel([{ t: 'sum', n: 10 }]);
    const setRule = txt => { const e = $('.tut-rule'); if (e) { e.textContent = txt; e.style.display = txt === PLAIN ? 'none' : ''; } };
    const label = T.rulesLabel(rules).slice(5);                    // e.g. "sum to 10"
    // pairs that match under this level's rule (not equal ones), used across the steps
    const pairs = [];
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) if (a !== b && rules.some(r => matches(r, a, b))) pairs.push([a, b]);
    function matches(r, a, b) { const bd = Object.create(T.Board.prototype); bd.rules = [r]; return bd.valuesMatch(a, b); }
    const fits = (a, b) => a === b || rules.some(r => matches(r, a, b));
    const P = k => pairs.length ? pairs[(k * 5) % pairs.length] : [k % 9 + 1, k % 9 + 1];
    // filler numbers that don't match their neighbours, so only the shown pair is a move
    function filler(n, avoid, fitFn) {
      const ok = fitFn || fits;
      const out = [];
      for (let i = 0; i < n; i++) {
        let v = 1;
        for (let tries = 0; tries < 40; tries++) {
          v = 1 + ((i * 7 + tries * 3 + 2) % 9);
          if (!avoid.includes(v) && !(out.length && ok(out[out.length - 1], v))) break;
        }
        out.push(v);
      }
      return out;
    }

    const STEPS = [
      { title: 'Match equal numbers', text: 'Tap two numbers that are the same, like 7 and 7, and they clear. Twins sitting side by side are easy, so they only score 1.',
        cells: () => [4, 7, 7, 2, 9, 1, 5, 3, 8, 6].map(v => ({ v })), run: async A => { await A.tap(1); await A.tap(2); await A.clear(1, 2, '+1'); } },
      { title: general || isDefault ? '…or numbers that add up to 10' : '…or numbers that ' + label,
        text: general || isDefault ? 'Pairs that add up to 10 clear too, like 3 and 7. Equal numbers always work as well.'
          : 'This level’s rule (see the blue badge). For example ' + P(0).join(' and ') + '. Equal numbers always work too.',
        cells: () => { const [a, b] = general ? [3, 7] : P(0), f = filler(8, [a, b]); return [f[0], a, f[1], f[2], f[3], f[4], b, f[5], f[6], f[7]].map(v => ({ v })); },
        run: async A => { await A.tap(1); await A.tap(6); await A.clear(1, 6, '+2'); } },
      { title: 'Neighbours in any direction', text: 'Side by side, up and down, or diagonal.',
        cells: () => { const [a, b] = P(1), f = filler(8, [a, b]); return [a, f[0], f[1], f[2], f[3], f[4], b, f[5], f[6], f[7]].map(v => ({ v })); },
        run: async A => { await A.tap(0); await A.tap(6); await A.clear(0, 6, '+2'); } },
      { title: 'Cleared tiles don’t block', text: 'You can match across gaps. Far-apart pairs score more!',
        cells: () => { const [a, b] = P(2), f = filler(6, [a, b]); return [{ v: a }, { v: 3, c: 1 }, { v: 6, c: 1 }, { v: 1, c: 1 }, { v: b }].concat(f.map(v => ({ v }))).slice(0, 10); },
        run: async A => { await A.tap(0); await A.tap(4); await A.clear(0, 4, '+7'); } },
      { title: 'Rows wrap around', text: 'The last number of a row connects to the first number of the next row.',
        cells: () => { const [a, b] = P(3), f = filler(8, [a, b]); return [f[0], f[1], f[2], f[3], a, b, f[4], f[5], f[6], f[7]].map(v => ({ v })); },
        run: async A => { await A.tap(4); await A.tap(5); await A.clear(4, 5, '+2'); } },
      { title: 'Clear a whole row', text: 'Empty a row and it disappears for a bonus.',
        cells: () => { const [a, b] = P(4), f = filler(5, [a, b]); return [{ v: 2, c: 1 }, { v: a }, { v: 8, c: 1 }, { v: b }, { v: 5, c: 1 }].concat(f.map(v => ({ v }))); },
        run: async A => { await A.tap(1); await A.tap(3); await A.clear(1, 3, '+15 row!'); await A.collapse(0); } },
      { title: 'No pairs left? Add rows', text: 'Every remaining number is copied to the bottom. It only works when you’re stuck, and you get a few per level.',
        btn: 'Add rows', cells: () => { const f = filler(4, []); return f.map(v => ({ v })).concat([{ v: 2, c: 1 }]); },
        run: async A => { await A.press(); await A.addRows(); } },
      { title: 'Gems and padlocks', text: 'Clear a gem tile to collect it. A padlocked tile opens when a tile next to it is cleared.',
        cells: () => { const [a, b] = P(5), f = filler(7, [a, b]); return [{ v: f[0] }, { v: a }, { v: b, g: 1 }, { v: f[1] }, { v: f[2] }, { v: f[3] }, { v: f[4], l: 1 }, { v: f[5] }, { v: f[6] }, { v: 4 }]; },
        run: async A => { await A.tap(1); await A.tap(2); await A.clear(1, 2, '+1 gem'); await A.unlock(6); } },
      { title: 'Need help? Use a hint', text: 'You get a free hint every day, and earn more by finishing cities and hard levels. A hint lights up a pair you can match.',
        btn: 'Hint', cells: () => { const [a, b] = P(6), f = filler(8, [a, b]); return [f[0], f[1], f[2], a, f[3], f[4], f[5], f[6], b, f[7]].map(v => ({ v })); },
        run: async A => { await A.press(); await A.glow(3, 8); await A.tap(3); await A.tap(8); await A.clear(3, 8, '+2'); } }
    ];

    // Shown in the general tutorial: the rule is different in later cities
    const DEMOS = [
      [{ t: 'diff', n: 3 }, 2, 5, '5 − 2 = 3'], [{ t: 'prod', n: 12 }, 3, 4, '3 × 4 = 12'],
      [{ t: 'mult', n: 3 }, 4, 5, '4 + 5 = 9, a multiple of 3'], [{ t: 'double' }, 6, 3, '6 is double 3']
    ];
    const demoCells = (r, a, b) => { const fit = (x, y) => x === y || matches(r, x, y), f = filler(8, [a, b], fit); return [f[0], a, b, f[1], f[2], f[3], f[4], f[5], f[6], f[7]].map(v => ({ v })); };
    if (general) STEPS.splice(2, 0, {
      title: 'The rule changes as you travel', text: 'In World Tour II, levels bring new rules alongside “sum to 10”: differences, times tables, multiples and doubles. When a level has a new rule, it shows in a blue badge at the top.',
      cells: () => demoCells(DEMOS[0][0], DEMOS[0][1], DEMOS[0][2]), badge: T.rulesLabel([DEMOS[0][0]]),
      run: async A => {
        for (let k = 0; k < DEMOS.length; k++) {
          const [r, a, b, txt] = DEMOS[k];
          if (k) { A.badge(T.rulesLabel([r])); A.board(demoCells(r, a, b)); await A.wait(700); }
          await A.tap(1); await A.tap(2); await A.clear(1, 2, txt); await A.wait(500);
        }
      }
    });

    el.innerHTML = '<div class="tut"><div class="tut-stage"><div class="tut-rule"></div><div class="tut-board"></div><div class="tut-finger"></div><div class="tut-float"></div></div>' +
      '<button class="tut-btn" tabindex="-1" aria-hidden="true"></button>' +
      '<h3 class="tut-title"></h3><p class="tut-text"></p>' +
      '<div class="tut-nav"><button class="ib" data-d="-1" aria-label="Previous tip">‹</button><div class="tut-dots"></div><button class="ib" data-d="1" aria-label="Next tip">›</button></div></div>';
    const $ = s => el.querySelector(s);
    const board = $('.tut-board'), finger = $('.tut-finger'), flt = $('.tut-float'), btn = $('.tut-btn');
    $('.tut-dots').innerHTML = STEPS.map((_, i) => '<button data-i="' + i + '" aria-label="Tip ' + (i + 1) + '"></button>').join('');
    let step = 0, token = 0;

    const cellEl = i => board.children[i];
    const sleep = (ms, t) => new Promise((res, rej) => setTimeout(() => (t === token && el.isConnected ? res() : rej('stop')), ms));
    function center(node) {
      const s = $('.tut-stage').getBoundingClientRect(), r = node.getBoundingClientRect();
      return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2];
    }
    function moveFinger(node) { const [x, y] = center(node); finger.style.transform = 'translate(' + x + 'px,' + y + 'px)'; finger.classList.add('on'); }
    function api(t) {
      return {
        tap: async i => { moveFinger(cellEl(i)); await sleep(550, t); finger.classList.add('press'); cellEl(i).classList.add('s'); await sleep(250, t); finger.classList.remove('press'); await sleep(250, t); },
        clear: async (i, j, txt) => {
          for (const k of [i, j]) { const c = cellEl(k); c.classList.remove('s'); c.classList.add('pop', 'c'); if (c.classList.contains('g')) c.classList.add('got'); }
          const [x, y] = center(cellEl(j)); flt.textContent = txt; flt.style.transform = 'translate(' + x + 'px,' + y + 'px)';
          flt.classList.remove('go'); void flt.offsetWidth; flt.classList.add('go');
          await sleep(700, t);
        },
        collapse: async r => {
          const row = [...board.children].slice(r * 5, r * 5 + 5);
          row.forEach(c => c.classList.add('gone')); await sleep(450, t);
          row.forEach(c => c.remove()); await sleep(600, t);
        },
        press: async () => { moveFinger(btn); await sleep(550, t); finger.classList.add('press'); btn.classList.add('down'); await sleep(250, t); finger.classList.remove('press'); btn.classList.remove('down'); await sleep(200, t); },
        addRows: async () => {
          const vals = [...board.children].filter(c => !c.classList.contains('c')).map(c => c.textContent);
          finger.classList.remove('on');
          for (const v of vals) { const c = document.createElement('div'); c.className = 'mc new'; c.textContent = v; board.appendChild(c); await sleep(260, t); }
          await sleep(500, t);
        },
        unlock: async i => { const c = cellEl(i); c.classList.add('x'); await sleep(350, t); c.classList.remove('l', 'x'); c.classList.add('pop'); await sleep(700, t); },
        wait: ms => sleep(ms, t),
        badge: txt => { const b = $('.tut-rule'); setRule(txt); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); },
        board: cells => drawCells(cells),
        glow: async (i, j) => { finger.classList.remove('on'); cellEl(i).classList.add('h'); cellEl(j).classList.add('h'); await sleep(1300, t); cellEl(i).classList.remove('h'); cellEl(j).classList.remove('h'); }
      };
    }
    function drawCells(cells) {
      board.innerHTML = cells.map(x => '<div class="mc' + (x.c ? ' c' : '') + (x.g ? ' g' : '') + (x.l ? ' l' : '') + '">' + x.v + '</div>').join('');
    }
    async function play(i) {
      const t = ++token, S = STEPS[i];
      $('.tut-title').textContent = S.title; $('.tut-text').textContent = S.text;
      el.querySelectorAll('.tut-dots button').forEach((d, k) => d.classList.toggle('on', k === i));
      btn.textContent = S.btn || ''; btn.style.visibility = S.btn ? 'visible' : 'hidden';
      try {
        for (;;) {
          drawCells(S.cells()); setRule(S.badge || T.rulesLabel(rules));
          finger.classList.remove('on', 'press'); flt.classList.remove('go');
          await sleep(700, t);
          await S.run(api(t));
          finger.classList.remove('on');
          await sleep(1400, t);
        }
      } catch (e) { /* step changed or tutorial closed */ }
    }
    function go(i) { step = (i + STEPS.length) % STEPS.length; play(step); }
    el.querySelectorAll('.tut-nav .ib').forEach(b => b.onclick = () => go(step + +b.dataset.d));
    el.querySelectorAll('.tut-dots button').forEach(b => b.onclick = () => go(+b.dataset.i));
    el.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(step + 1); if (e.key === 'ArrowLeft') go(step - 1); });
    // swipe between tips
    let sx = null;
    $('.tut-stage').addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    $('.tut-stage').addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) go(step + (dx < 0 ? 1 : -1)); sx = null; });
    go(opts.start || 0);
    return { stop: () => { token++; }, count: STEPS.length };
  }
  root.TenfoldTutorial = mount;
})(this);
