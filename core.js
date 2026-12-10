/* Tenfold core: rules, board, level generation. No DOM here (runs in Node for tests). */
(function (root) {
  'use strict';
  const COLS = 9;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------- World tour ----------
  // mech: locks (padlocked tiles), timer, lean (fewer extra rows). Tour I pairs always add up to 10.
  const CHAPTERS = [
    { name: 'Lisbon', country: 'Portugal', hue: '#e8553d', mech: {}, intro: 'Match equal numbers or pairs that add up to 10.' },
    { name: 'Marrakesh', country: 'Morocco', hue: '#d9822b', mech: {}, intro: 'Gems hide under tiles. Clear them to collect.' },
    { name: 'Cairo', country: 'Egypt', hue: '#c9a227', mech: { locks: 1 }, intro: 'Padlocked tiles open when a neighbour is cleared.' },
    { name: 'Istanbul', country: 'Türkiye', hue: '#2a9d8f', mech: { lean: 1 }, intro: 'Busy bazaar: fewer extra rows, so plan your pairs.' },
    { name: 'Mumbai', country: 'India', hue: '#e76f51', mech: { timer: 1 }, intro: 'Beat the clock. Fast matches build combos.' },
    { name: 'Kathmandu', country: 'Nepal', hue: '#577590', mech: { locks: 1, lean: 1 }, intro: 'Thin air: fewer extra rows.' },
    { name: 'Bangkok', country: 'Thailand', hue: '#f4a261', mech: { timer: 1, lean: 1 }, intro: 'Street-market rush: a clock and fewer extra rows.' },
    { name: 'Tokyo', country: 'Japan', hue: '#d62839', mech: { locks: 2 }, intro: 'Heavy locks. Plan which neighbour to clear.' },
    { name: 'Sydney', country: 'Australia', hue: '#118ab2', mech: { timer: 1, locks: 1 }, intro: 'Locks and a clock together.' },
    { name: 'Rio de Janeiro', country: 'Brazil', hue: '#06a77d', mech: { timer: 1, locks: 1 }, intro: 'Carnival pace: padlocks against the clock.' },
    { name: 'Mexico City', country: 'Mexico', hue: '#bc4b51', mech: { timer: 1, locks: 2 }, intro: 'Heavy locks against the clock.' },
    { name: 'New York', country: 'USA', hue: '#3d5a80', mech: { locks: 2, lean: 1 }, intro: 'The big city: heavy locks and fewer extra rows.' },
    { name: 'Reykjavík', country: 'Iceland', hue: '#4ea8de', mech: { locks: 2, lean: 2 }, intro: 'Frozen: many locks, very few extra rows.' },
    { name: 'Cape Town', country: 'South Africa', hue: '#ee6c4d', mech: { timer: 1, locks: 2, lean: 1 }, intro: 'Everything at once.' },
    { name: 'Antarctica', country: 'The Ice', hue: '#7fb7be', mech: { timer: 1, locks: 2, lean: 2 }, intro: 'The final expedition. Only masters return.' },
    // ----- World Tour II: every level has its own maths rule -----
    { tour: 2, name: 'Dublin', country: 'Ireland', hue: '#2f9e6a', mech: { fam: ['double'] }, intro: 'Tour II begins! Every level has its own maths rule. First up, doubles: one number is twice the other, like 3 and 6.' },
    { tour: 2, name: 'Paris', country: 'France', hue: '#3d5a80', mech: { fam: ['diff'] }, intro: 'Differences: match numbers that are a set distance apart, like 2 and 5 (differ by 3).' },
    { tour: 2, name: 'Rome', country: 'Italy', hue: '#c1666b', mech: { fam: ['sum', 'diff'], locks: 1 }, intro: 'Sums one level, differences the next. Mind the padlocks.' },
    { tour: 2, name: 'Athens', country: 'Greece', hue: '#4ea8de', mech: { fam: ['diff'], timer: 1 }, intro: 'Bigger differences against the clock.' },
    { tour: 2, name: 'Petra', country: 'Jordan', hue: '#d9822b', mech: { fam: ['double', 'half'] }, intro: 'Doubles: one number is twice the other, like 3 and 6. Or the other way: 4 and 2.' },
    { tour: 2, name: 'Dubai', country: 'UAE', hue: '#c9a227', mech: { fam: ['prod'] }, intro: 'Times tables: pairs multiply to the target, like 3 × 4 = 12.' },
    { tour: 2, name: 'Zanzibar', country: 'Tanzania', hue: '#2a9d8f', mech: { fam: ['mult'] }, intro: 'Multiples: the sum must be in a times table, like 4 + 5 = 9 for the 3s.' },
    { tour: 2, name: 'Hanoi', country: 'Vietnam', hue: '#bc4b51', mech: { fam: ['sum', 'diff', 'prod', 'mult'], locks: 1 }, intro: 'Any rule can appear. Read the badge before every level.' },
    { tour: 2, name: 'Seoul', country: 'South Korea', hue: '#577590', mech: { fam: ['sum', 'diff'], two: 1, locks: 1, lean: 1 }, intro: 'Two rules at once: a pair is good if it fits either one.' },
    { tour: 2, name: 'Auckland', country: 'New Zealand', hue: '#06a77d', mech: { fam: ['prod', 'double'], timer: 1 }, intro: 'Times tables at speed.' },
    { tour: 2, name: 'Honolulu', country: 'USA', hue: '#ee6c4d', mech: { fam: ['mult', 'diff'], locks: 2 }, intro: 'Multiples and differences behind heavy locks.' },
    { tour: 2, name: 'Lima', country: 'Peru', hue: '#e76f51', mech: { fam: ['sum', 'diff', 'prod', 'mult', 'double'], two: 1, timer: 1 }, intro: 'Two random rules per level, on the clock.' },
    { tour: 2, name: 'Havana', country: 'Cuba', hue: '#118ab2', mech: { fam: ['diff', 'prod', 'mult'], locks: 2, lean: 2 }, intro: 'Hard rules, heavy locks, very few extra rows.' },
    { tour: 2, name: 'Vancouver', country: 'Canada', hue: '#d62839', mech: { fam: ['sum', 'diff', 'prod', 'mult', 'double'], two: 1, timer: 1, locks: 1, lean: 1 }, intro: 'Everything you have learned, all mixed up.' },
    { tour: 2, name: 'Ushuaia', country: 'Argentina', hue: '#7fb7be', mech: { fam: ['diff', 'prod', 'mult', 'double'], timer: 1, locks: 2, lean: 2 }, intro: 'The end of the world. The ultimate maths master test.' }
  ];
  const TOUR1 = 15, FIXED = CHAPTERS.length; // 30 hand-made cities, then the endless tour
  // Expeditions live at chapter 1000+ so future hand-made tours can take 30, 45, 60… without touching saved progress.
  // To add a tour later: append its cities to CHAPTERS (FIXED grows) and nextCh/prevCh still link the last one to EXP.
  const EXP = 1000;
  const nextCh = c => c === FIXED - 1 ? EXP : c + 1, prevCh = c => c === EXP ? FIXED - 1 : c - 1;

  // ---------- Endless tour: a new city forever ----------
  const PLACES = ('Vienna|Austria,Prague|Czechia,Budapest|Hungary,Kraków|Poland,Venice|Italy,Barcelona|Spain,Seville|Spain,Amsterdam|Netherlands,' +
    'Copenhagen|Denmark,Stockholm|Sweden,Helsinki|Finland,Tallinn|Estonia,Edinburgh|Scotland,Lapland|Finland,Santorini|Greece,Dubrovnik|Croatia,' +
    'Valletta|Malta,Tbilisi|Georgia,Samarkand|Uzbekistan,Muscat|Oman,Jaipur|India,Kyoto|Japan,Shanghai|China,Hong Kong|China,Singapore|Singapore,' +
    'Bali|Indonesia,Manila|Philippines,Ulaanbaatar|Mongolia,Queenstown|New Zealand,Fiji|Fiji,Tahiti|French Polynesia,Galápagos|Ecuador,' +
    'Cusco|Peru,Cartagena|Colombia,Buenos Aires|Argentina,Santiago|Chile,Patagonia|Chile,Québec|Canada,Chicago|USA,New Orleans|USA,' +
    'San Francisco|USA,Anchorage|USA,Nairobi|Kenya,Victoria Falls|Zambia,Madagascar|Madagascar,Seychelles|Seychelles,Accra|Ghana,Dakar|Senegal,' +
    'Tunis|Tunisia,Luxor|Egypt,Timbuktu|Mali,Nuuk|Greenland,Svalbard|Norway,Bergen|Norway,Lucerne|Switzerland,Bruges|Belgium,Porto|Portugal,' +
    'Marseille|France,Kotor|Montenegro,Cappadocia|Türkiye,Kandy|Sri Lanka,Luang Prabang|Laos,Siem Reap|Cambodia,Busan|South Korea,Taipei|Taiwan,' +
    'Perth|Australia,Darwin|Australia,Hobart|Australia,Cancún|Mexico,Panama City|Panama,Montevideo|Uruguay,La Paz|Bolivia,Bermuda|Bermuda').split(',');
  const HUES = ['#e8553d', '#2a9d8f', '#d9822b', '#3d5a80', '#06a77d', '#bc4b51', '#118ab2', '#c9a227', '#577590', '#e76f51', '#4ea8de', '#d62839'];
  const ALL_FAMS = ['sum', 'diff', 'prod', 'mult', 'double'];
  function chapterDef(ch) {
    if (ch < FIXED) return CHAPTERS[ch];
    const n = ch - EXP, rng = mulberry32(hashStr('exp:' + n));
    const lap = Math.floor(n / PLACES.length), pl = PLACES[n % PLACES.length].split('|');
    const rest = n % 5 === 4;                       // every 5th expedition is a breather
    const fam = ALL_FAMS.filter(() => rng() < 0.5);
    // always include one family with plenty of pairs, so no stop is a dead end
    if (!fam.some(f => f === 'sum' || f === 'diff' || f === 'mult')) fam.push(['sum', 'diff', 'mult'][Math.floor(rng() * 3)]);
    const mech = { fam, two: !rest && rng() < 0.45 ? 1 : 0, timer: !rest && rng() < 0.45 ? 1 : 0,
      locks: rest ? 0 : (rng() < 0.35 ? 2 : rng() < 0.6 ? 1 : 0), lean: rest ? 0 : 1 + (rng() < 0.4 ? 1 : 0) };
    const bits = [];
    if (mech.two) bits.push('two rules at once'); if (mech.timer) bits.push('a ticking clock');
    if (mech.locks) bits.push(mech.locks === 2 ? 'heavy padlocks' : 'padlocks'); if (mech.lean === 2) bits.push('very few extra rows');
    return { tour: 3, exp: n + 1, rest, name: pl[0] + (lap ? ' ' + ['II', 'III', 'IV', 'V', 'VI'][Math.min(lap - 1, 4)] : ''), country: pl[1], hue: HUES[n % HUES.length], mech,
      intro: rest ? 'A breather stop: no clock, no padlocks. Collect the stamp!' : 'Expedition ' + (n + 1) + ': ' + (bits.length ? bits.join(', ') : 'mixed maths rules') + '.' };
  }

  // ---------- Maths rules ----------
  // A pair always matches if the numbers are equal; otherwise it must satisfy one of the level's rules.
  const RULES = {
    sum: { ok: (r, a, b) => a + b === r.n, label: r => 'sum to ' + r.n, picks: [10] },   // Tenfold: sums are always 10,
    diff: { ok: (r, a, b) => Math.abs(a - b) === r.n, label: r => 'differ by ' + r.n, picks: [1, 2, 3, 4, 5, 6] },
    prod: { ok: (r, a, b) => a * b === r.n, label: r => 'multiply to ' + r.n, picks: [12, 18, 24, 8, 6, 36, 16] },
    mult: { ok: (r, a, b) => (a + b) % r.n === 0, label: r => 'sum is a multiple of ' + r.n, picks: [3, 4, 5, 6, 7] },
    double: { ok: (r, a, b) => a === 2 * b || b === 2 * a, label: () => 'one is double the other', picks: [2] },
    half: { ok: (r, a, b) => a === 2 * b || b === 2 * a || a + b === 10, label: () => 'one is double, or sum to 10', picks: [2] }
  };
  function ruleOk(r, a, b) { return RULES[r.t].ok(r, a, b); }
  function rulesLabel(rules) { return '= or ' + rules.map(r => RULES[r.t].label(r)).join(' or '); }
  function ruleExamples(rules) {
    const out = [];
    for (let a = 1; a <= 9; a++) for (let b = a + 1; b <= 9; b++) if (rules.some(r => ruleOk(r, a, b))) out.push(a + '\u00a0&\u00a0' + b);
    return out;
  }
  function pickRules(m, ch, lv, t) {
    const rng = mulberry32(hashStr('rule:' + ch + ':' + lv));
    const famPick = () => m.fam[Math.floor(rng() * m.fam.length)];
    const one = (fam) => {
      const P = RULES[fam].picks;
      // harder picks (later in the list) unlock as difficulty rises
      const span = Math.min(P.length, Math.max(2, Math.ceil(P.length * (0.45 + t * 0.55))));
      return { t: fam, n: P[(lv * 3 + Math.floor(rng() * span)) % span] };
    };
    let fam = m.fam.length > 1 ? m.fam[lv % m.fam.length] : m.fam[0];
    if (m.fam.length > 2) fam = famPick();
    const rules = [one(fam)];
    if (m.two) {
      let f2 = famPick(), guard = 0, r2 = one(f2);
      while (guard++ < 10 && (f2 === fam && r2.n === rules[0].n)) { f2 = famPick(); r2 = one(f2); }
      if (!(r2.t === rules[0].t && r2.n === rules[0].n)) rules.push(r2);
    }
    return rules;
  }
  const LEVELS_PER_CHAPTER = 10;
  let HARD_K = 1.5;   // strength of hard levels (tuned with tools/simulate.js)
  // goal pattern per level slot in a chapter
  const PATTERN = ['score', 'gems', 'nums', 'gems', 'score', 'gems', 'clear', 'gems', 'score', 'boss'];

  function levelConfig(ch, lv) {
    const C = chapterDef(ch), m = C.mech;
    const tour = C.tour || 1;
    const k = (tour === 2 ? ch - TOUR1 : ch) * LEVELS_PER_CHAPTER + lv; // 0..149 within the tour
    // Tour II starts harder; the endless tour sits near the top and creeps up slowly
    const t = tour === 3 ? Math.min(0.9, 0.5 + 0.004 * C.exp + 0.01 * lv) : tour === 2 ? 0.3 + 0.7 * k / 149 : k / 149;
    const d = Math.round(t * 149);
    let adds = Math.max(2, 5 - Math.floor(d / 40) - (m.lean || 0));
    const kind = (ch === 0 && lv === 1) ? 'gems' : PATTERN[lv];
    let target = m.target || 10;
    const rules = m.fam ? pickRules(m, ch, lv, t) : [{ t: 'sum', n: target }];
    const goals = {};
    const gemN = Math.round(4 + t * 10);
    const scoreN = Math.round((70 + t * 260) / 10) * 10;
    const rowsN = Math.round(3 + t * 3.5);
    if (kind === 'score') goals.score = scoreN;
    if (kind === 'gems') goals.gems = gemN;
    if (kind === 'rows') goals.rows = rowsN;
    if (kind === 'nums') goals.nums = Math.min(7, 4 + Math.round(t * 3));   // fully clear this many numbers (1-9)
    if (kind === 'clear') { goals.clear = 1; adds += t < 0.5 ? 1 : 2; }   // clear every number on the board
    if (kind === 'boss') { goals.gems = gemN + 2; goals.score = Math.round(scoreN * 0.8 / 10) * 10; adds = Math.max(2, adds); }
    // Hard levels: slots 5 and 8 of each city (only 8 in Lisbon, none on breather expeditions).
    // Easy cities get the biggest jump; late cities, already tough, get a smaller one.
    const hard = (lv === 7 || (lv === 4 && ch > 0)) && !C.rest;
    let locks = m.locks ? (m.locks === 2 ? 0.14 + 0.06 * t : 0.07 + 0.05 * t) : 0;
    if (hard) {
      // strongest in the early cities; where extra rows are already scarce, keep the rows and only raise the goal
      const scarce = adds <= 2, h = HARD_K * (1 - 0.9 * t) * (scarce ? 1.2 : 1);
      const cut = scarce ? 0 : t < 0.2 ? 3 : t < 0.4 ? 2 : t < 0.7 ? 1 : 0;
      if (kind === 'score') {
        // score marathon: a 600-point target with a little more room to build it
        goals.score = 600; adds += t < 0.3 ? 1 : t < 0.6 ? 2 : 3;
      } else adds = Math.max(1, adds - cut);
      if (goals.gems) goals.gems = Math.round(goals.gems * (1 + 0.4 * h));
      if (goals.rows) goals.rows = goals.rows + Math.round(2 * h);
      if (goals.nums) goals.nums = Math.min(9, goals.nums + Math.round(h));
      locks = Math.max(locks, 0.1 * h);
    }
    return {
      id: ch + '-' + lv, chapter: ch, level: lv, tour, title: C.name + ' ' + (lv + 1),
      seed: hashStr('tour:' + ch + ':' + lv), rows: 4, exp: C.exp, target, rules, adds,
      locks, hard,
      twins: tour === 1 && ch < 3 && !hard ? 0.08 : 0,
      timer: m.timer ? (hard && kind === 'score' ? 360 : Math.max(120, 300 - lv * 12 - (ch % TOUR1) * 4 - (tour === 2 ? 20 : 0))) : 0,
      goals, boss: kind === 'boss', hints: 3
    };
  }

  // Daily challenge: difficulty climbs Mon -> Sun
  function dailyConfig(dateStr) {
    const dt = new Date(dateStr + 'T12:00:00');
    const wd = (dt.getDay() + 6) % 7; // 0=Mon
    const target = 10;
    return {
      id: 'daily-' + dateStr, daily: dateStr, title: 'Daily · ' + dt.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }),
      seed: hashStr('daily:' + dateStr), rows: 4, target,
      adds: wd >= 5 ? 3 : 4,
      locks: wd >= 2 ? 0.05 + wd * 0.015 : 0,
      timer: wd === 6 ? 240 : 0,
      goals: { gems: 5 + wd * 2 }, hints: 3
    };
  }

  function endlessConfig(seed) {
    return { id: 'endless', endless: true, title: 'Endless', seed, rows: 4, target: 10, adds: 5, locks: 0, timer: 0, goals: {}, hints: 3 };
  }

  // ---------- Board ----------
  function Board(cfg) {
    this.cfg = cfg;
    this.target = cfg.target || 10;
    this.rules = cfg.rules || [{ t: 'sum', n: this.target }];
    this.rng = mulberry32(cfg.seed >>> 0);
    this.cells = [];
    this.addsLeft = cfg.adds;
    this.gemsPending = 0;
    this.gemsGot = 0; this.score = 0; this.rowsCleared = 0; this.pairs = 0; this.numsCleared = 0;
    this.generate();
  }
  Board.prototype.generate = function () {
    // retry until the opening has a fair number of moves
    for (let attempt = 0; attempt < 60; attempt++) {
      this.cells = this.deal(this.cfg.rows * COLS);
      if (this.findMoves(99).length >= 3) break;
    }
    this.placeExtras();
  };
  Board.prototype.deal = function (n) {
    const cells = [];
    // Equal twins are never dealt touching each other (side, above, diagonal, or across a row end),
    // except for a small allowance ("twins") in the very first cities so beginners get a few easy finds.
    const allow = this.cfg.twins || 0;
    for (let i = 0; i < n; i++) {
      const c = i % COLS, near = [i - 1, i - COLS, c > 0 ? i - COLS - 1 : -1, c < COLS - 1 ? i - COLS + 1 : -1].filter(j => j >= 0);
      const taken = new Set(near.map(j => cells[j].v));
      let v = 1 + Math.floor(this.rng() * 9);
      if (taken.has(v) && !(this.rng() < allow)) {
        const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => !taken.has(x));
        v = free[Math.floor(this.rng() * free.length)];
      }
      cells.push({ v, c: false, g: false, l: false });
    }
    return cells;
  };
  Board.prototype.placeExtras = function () {
    const n = this.cells.length;
    // padlocks: never adjacent to another padlock, never on row 0 of the first tiles
    if (this.cfg.locks) {
      for (let i = 0; i < n; i++) {
        if (this.rng() < this.cfg.locks && !this.neighbours(i).some(k => this.cells[k].l)) this.cells[i].l = true;
      }
    }
    // gems: some on the board now, the rest arrive with added rows
    const need = this.cfg.goals && this.cfg.goals.gems;
    if (need) {
      const total = need + 2 + (this.cfg.daily ? 1 : 0);
      const now = Math.min(Math.ceil(total * 0.45), Math.floor(n / 4));
      this.placeGems(0, n, now);
      this.gemsPending = total - now;
    }
  };
  Board.prototype.placeGems = function (from, to, k) {
    const idx = [];
    for (let i = from; i < to; i++) if (!this.cells[i].c && !this.cells[i].g) idx.push(i);
    for (let j = 0; j < k && idx.length; j++) {
      const p = Math.floor(this.rng() * idx.length);
      this.cells[idx[p]].g = true; idx.splice(p, 1);
    }
  };
  Board.prototype.rowsCount = function () { return Math.ceil(this.cells.length / COLS); };
  Board.prototype.neighbours = function (i) {
    const r = Math.floor(i / COLS), c = i % COLS, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (cc < 0 || cc >= COLS || rr < 0) continue;
      const k = rr * COLS + cc;
      if (k < this.cells.length) out.push(k);
    }
    return out;
  };
  Board.prototype.valuesMatch = function (a, b) { return a === b || this.rules.some(r => ruleOk(r, a, b)); };
  Board.prototype.live = function (i) { const x = this.cells[i]; return x && !x.c; };

  // Returns gap (number of cleared tiles skipped) if i and j see each other, else -1
  Board.prototype.lineOfSight = function (i, j) {
    if (i === j) return -1;
    if (i > j) { const t = i; i = j; j = t; }
    const ci = i % COLS, cj = j % COLS, dRow = Math.floor(j / COLS) - Math.floor(i / COLS);
    const steps = [];
    steps.push(1); // reading order (same row, or end of one row to start of next)
    if (ci === cj) steps.push(COLS);
    if (cj - ci === dRow && dRow > 0) steps.push(COLS + 1);
    if (ci - cj === dRow && dRow > 0) steps.push(COLS - 1);
    for (const s of steps) {
      if ((j - i) % s) continue;
      let ok = true, gap = 0;
      for (let k = i + s; k < j; k += s) { if (!this.cells[k].c) { ok = false; break; } gap++; }
      if (ok) return gap;
    }
    return -1;
  };
  Board.prototype.canPair = function (i, j) {
    const a = this.cells[i], b = this.cells[j];
    if (!a || !b || a.c || b.c || a.l || b.l || i === j) return false;
    return this.valuesMatch(a.v, b.v) && this.lineOfSight(i, j) >= 0;
  };
  // From each live tile, look forward in 4 directions to the first live tile.
  Board.prototype.findMoves = function (limit) {
    const out = [], n = this.cells.length;
    for (let i = 0; i < n && out.length < (limit || 1e9); i++) {
      const a = this.cells[i];
      if (a.c || a.l) continue;
      const dirs = [[1, 0], [COLS, 0], [COLS + 1, 1], [COLS - 1, -1]];
      for (const [s, dc] of dirs) {
        let k = i + s, col = i % COLS + dc;
        while (k < n) {
          if (dc && (col < 0 || col >= COLS)) break;
          const b = this.cells[k];
          if (!b.c) {
            if (!b.l && this.valuesMatch(a.v, b.v)) out.push([i, k]);
            break;
          }
          k += s; col += dc;
        }
      }
    }
    return out;
  };
  // Clears the pair. Returns details for the UI; call collapse() afterwards to remove empty rows.
  Board.prototype.match = function (i, j) {
    const gap = this.lineOfSight(i, j);
    const a = this.cells[i], b = this.cells[j];
    a.c = b.c = true;
    this.pairs++;
    // a number is fully cleared when no live tile with that value is left
    const gone = [...new Set([a.v, b.v])].filter(v => !this.cells.some(x => !x.c && x.v === v)).sort();
    this.numsCleared += gone.length;
    let gems = (a.g ? 1 : 0) + (b.g ? 1 : 0);
    this.gemsGot += gems;
    const unlocked = [];
    for (const p of [i, j]) for (const k of this.neighbours(p)) if (this.cells[k].l) { this.cells[k].l = false; unlocked.push(k); }
    const fullRows = [];
    for (const p of new Set([Math.floor(i / COLS), Math.floor(j / COLS)])) {
      let all = true;
      for (let k = p * COLS; k < Math.min((p + 1) * COLS, this.cells.length); k++) if (!this.cells[k].c) { all = false; break; }
      if (all) fullRows.push(p);
    }
    // touching equal twins are the easiest find: 1 point; touching rule pairs 2; across a gap 4 + gap
    let pts = gap > 0 ? 4 + gap : (a.v === b.v ? 1 : 2);
    pts += fullRows.length * 10;
    const empty = this.cells.every(x => x.c);
    if (empty) pts += 150;
    return { gap, gems, unlocked, fullRows, empty, pts, gone };
  };
  Board.prototype.collapse = function (rows) {
    const sorted = rows.slice().sort((a, b) => b - a);
    for (const r of sorted) this.cells.splice(r * COLS, COLS);
    this.rowsCleared += rows.length;
  };
  // Copy every remaining number to the end of the board.
  Board.prototype.addRows = function () {
    if (this.addsLeft <= 0) return false;
    const start = this.cells.length;
    const vals = this.cells.filter(x => !x.c).map(x => x.v);
    for (const v of vals) this.cells.push({ v, c: false, g: false, l: false });
    this.addsLeft--;
    if (this.gemsPending > 0) {
      const k = this.addsLeft > 0 ? Math.ceil(this.gemsPending / (this.addsLeft + 1)) : this.gemsPending;
      this.placeGems(start, this.cells.length, k);
      this.gemsPending -= k;
    }
    return true;
  };
  // Board cleared but the level goes on: deal a fresh set of tiles.
  Board.prototype.refill = function () {
    this.cells = this.deal(this.cfg.rows * COLS);
    if (this.gemsPending > 0) { const k = Math.min(this.gemsPending, 4); this.placeGems(0, this.cells.length, k); this.gemsPending -= k; }
  };
  Board.prototype.isEmpty = function () { return this.cells.every(x => x.c); };
  Board.prototype.gemsOnBoard = function () { return this.cells.filter(x => x.g && !x.c).length; };

  const api = { setHardK: k => { HARD_K = k; }, COLS, CHAPTERS, TOUR1, FIXED, EXP, nextCh, prevCh, chapterDef, rulesLabel, ruleExamples, LEVELS_PER_CHAPTER, levelConfig, dailyConfig, endlessConfig, Board, mulberry32, hashStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tenfold = api;
})(this);
