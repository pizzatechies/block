// Pure game rules: no DOM, no timers. Loaded by index.html and by the tests.
(function (root) {
  const SIZE = 8, COLORS = 6;

  // [picture, weight]. Every distinct rotation/mirror is generated, sharing the weight.
  const BASE = [
    ['#', 1.5], ['##', 3], ['###', 4], ['####', 4], ['#####', 2.5],
    ['##/##', 5], ['###/###', 4], ['###/###/###', 2.5],
    ['#./##', 4], ['#../###', 6], ['#../#../###', 3.5],
    ['.#./###', 4], ['.##/##.', 4], ['#./.#', 1.5], ['#../.#./..#', 1],
  ];
  const norm = cells => {
    const r0 = Math.min(...cells.map(c => c[0])), c0 = Math.min(...cells.map(c => c[1]));
    return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  const SHAPES = [];
  for (const [pic, weight] of BASE) {
    let cells = pic.split('/').flatMap((row, r) => [...row].flatMap((ch, c) => ch === '#' ? [[r, c]] : []));
    const seen = new Map();
    for (let i = 0; i < 8; i++) {
      cells = norm(cells.map(([r, c]) => i === 4 ? [r, -c] : [c, -r]));
      seen.set(JSON.stringify(cells), cells);
    }
    for (const v of seen.values()) SHAPES.push({
      cells: v, weight: weight / seen.size,
      h: 1 + Math.max(...v.map(c => c[0])), w: 1 + Math.max(...v.map(c => c[1])),
    });
  }

  const emptyBoard = () => Array(SIZE * SIZE).fill(-1);
  const at = (r, c) => r * SIZE + c;
  const range = [...Array(SIZE).keys()];

  function canPlace(board, shape, r, c) {
    const s = SHAPES[shape];
    return r >= 0 && c >= 0 && r + s.h <= SIZE && c + s.w <= SIZE &&
      s.cells.every(([y, x]) => board[at(r + y, c + x)] < 0);
  }
  function spots(board, shape) {
    const out = [];
    for (const r of range) for (const c of range) if (canPlace(board, shape, r, c)) out.push([r, c]);
    return out;
  }

  // Places a piece and clears full lines. `board` is not modified.
  function place(board, piece, r, c) {
    const filled = board.slice();
    for (const [y, x] of SHAPES[piece.shape].cells) filled[at(r + y, c + x)] = piece.color;
    const rows = range.filter(y => range.every(x => filled[at(y, x)] >= 0));
    const cols = range.filter(x => range.every(y => filled[at(y, x)] >= 0));
    const cleared = [...new Set([
      ...rows.flatMap(y => range.map(x => at(y, x))),
      ...cols.flatMap(x => range.map(y => at(y, x))),
    ])];
    const next = filled.slice();
    for (const i of cleared) next[i] = -1;
    return { filled, board: next, rows, cols, cleared, lines: rows.length + cols.length };
  }

  function pick(list, weight, rng) {
    let n = rng() * list.reduce((t, x) => t + weight(x), 0);
    for (const x of list) if ((n -= weight(x)) < 0) return x;
    return list[list.length - 1];
  }

  // Deals three pieces by playing them out on a copy of the board, so at least one
  // order and set of positions always fits all three. (A single square always fits.)
  function deal(board, rng = Math.random) {
    let sim = board;
    const colors = [...Array(COLORS).keys()], out = [];
    for (let i = 0; i < 3; i++) {
      const fits = SHAPES.map((_, s) => s).filter(s => spots(sim, s).length);
      const shape = pick(fits, s => SHAPES[s].weight, rng);
      const color = colors.splice(Math.floor(rng() * colors.length), 1)[0];
      const piece = { shape, color };
      const best = spots(sim, shape).map(([r, c]) => ({ n: rng(), res: place(sim, piece, r, c) }))
        .sort((a, b) => b.res.lines - a.res.lines || a.n - b.n)[0];
      sim = best.res.board;
      out.splice(Math.floor(rng() * (out.length + 1)), 0, piece);
    }
    return out;
  }

  // A Classic game starts with five shapes already on the board, or on an empty one when `empty`.
  function newGame(rng = Math.random, empty = false) {
    let board = emptyBoard();
    for (let i = 0; i < (empty ? 0 : 5); i++) {
      const [p] = deal(board, rng), s = spots(board, p.shape);
      const res = place(board, p, ...s[Math.floor(rng() * s.length)]);
      if (!res.lines) board = res.board;
    }
    return { board, pieces: deal(board, rng), score: 0, streak: 0, misses: 0, over: false, revived: false };
  }

  /* ---------- Adventure ----------
     Six pizzas of eight slices; a slice is a level. A level starts from its own fixed board and
     is won when nothing is `left` of its goal: toppings to collect, lines to clear, or points.
     `tops` lies over the board (0 is nothing, 1 to 4 a topping). A piece can carry one topping
     too, as `top: [which of its cells, kind]`. */
  const TOPPINGS = 4, SLICES = 8;
  const PIZZAS = [[4], [1], [3], [2], [4, 2, 3], [1, 2, 3, 4]]; // the toppings each one starts with
  const LEVELS = PIZZAS.length * SLICES;
  const KINDS = ['toppings', 'points', 'toppings', 'lines', 'toppings', 'points', 'toppings', 'toppings'];

  function level(n) {
    const slice = (n - 1) % SLICES, home = PIZZAS[Math.floor((n - 1) / SLICES)], kind = KINDS[slice];
    if (kind === 'points') return { kind, need: [Math.round((60 + n * 11) / 10) * 10] };
    if (kind === 'lines') return { kind, need: [2 + Math.round(n * .42)] };
    const others = [1, 2, 3, 4].filter(k => !home.includes(k));
    const kinds = [...home, ...others].slice(0, Math.min(TOPPINGS, 1 + Math.floor((n + slice) / 11)));
    const need = [0, 0, 0, 0], total = 2 + Math.round(n * .34) + (slice === SLICES - 1 ? 2 : 0);
    for (let i = 0; i < total; i++) need[kinds[i % kinds.length] - 1]++;
    return { kind, need };
  }

  // Small seeded generator, so a level looks the same every time it is played.
  const seeded = a => () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Puts toppings that are still needed, but not in play yet, on some of the new pieces.
  function dress(pieces, tops, goal, left, rng) {
    if (goal.kind !== 'toppings') return pieces;
    const short = left.map((v, k) => v - tops.filter(t => t === k + 1).length);
    return pieces.map(p => {
      const kinds = [1, 2, 3, 4].filter(k => short[k - 1] > 0);
      if (!kinds.length || rng() > .65) return p;
      const kind = kinds[Math.floor(rng() * kinds.length)];
      short[kind - 1]--;
      return { ...p, top: [Math.floor(rng() * SHAPES[p.shape].cells.length), kind] };
    });
  }

  function newLevel(n, rng = Math.random) {
    const own = seeded(n * 7919), goal = level(n), board = emptyBoard(), tops = Array(SIZE * SIZE).fill(0);
    // A mirrored pattern, with at least two gaps left in every row and column.
    const blocks = Math.min(28, 4 + Math.round(n * .5)), flip = own() < .5, paint = seeded(n)() * COLORS | 0;
    for (let tries = 0, set = 0; set < blocks && tries < 400; tries++) {
      const a = Math.floor(own() * SIZE), b = Math.floor(own() * SIZE / 2);
      const pair = [[a, b], [a, SIZE - 1 - b]].map(([y, x]) => flip ? [x, y] : [y, x]);
      const room = ([y, x]) => board[at(y, x)] < 0 && range.filter(i => board[at(y, i)] >= 0).length < 5 && range.filter(i => board[at(i, x)] >= 0).length < 5;
      if (!pair.every(room)) continue;
      for (const [y, x] of pair) board[at(y, x)] = (paint + (flip ? x : y)) % COLORS;
      set += 2;
    }
    if (goal.kind === 'toppings') {
      const free = board.flatMap((v, i) => v >= 0 ? [i] : []);
      const wanted = goal.need.flatMap((v, k) => Array(v).fill(k + 1));
      for (const kind of wanted.slice(0, Math.min(8, Math.ceil(wanted.length * .7))))
        if (free.length) tops[free.splice(Math.floor(own() * free.length), 1)[0]] = kind;
    }
    const left = goal.need.slice();
    return { level: n, left, tops, won: false, board, pieces: dress(deal(board, rng), tops, goal, left, rng),
      score: 0, streak: 0, misses: 0, over: false, revived: false };
  }

  const isOver = (board, pieces) => !pieces.some(p => p && spots(board, p.shape).length);

  // One move. Returns null if illegal, else { state, result, gained }.
  // The streak grows with each clearing move and ends after three moves without one.
  function move(state, slot, r, c, rng = Math.random) {
    const piece = state.pieces[slot];
    if (state.over || state.won || !piece || !canPlace(state.board, piece.shape, r, c)) return null;
    const result = place(state.board, piece, r, c), n = result.lines;
    let { streak, misses } = state;
    if (n) { streak++; misses = 0; } else if (++misses >= 3) streak = 0;
    const swept = n > 0 && result.board.every(v => v < 0);
    const gained = SHAPES[piece.shape].cells.length + 5 * n * (n + 1) * Math.max(1, streak) + (swept ? 200 : 0);
    let pieces = state.pieces.map((p, i) => i === slot ? null : p);
    const next = { board: result.board, pieces, streak, misses, score: state.score + gained, over: false, revived: Boolean(state.revived) };
    const picked = []; // toppings collected by this move, as [cell, kind]
    let goal, tops;
    if (state.level) {
      goal = level(state.level); tops = state.tops.slice();
      if (piece.top) { const [y, x] = SHAPES[piece.shape].cells[piece.top[0]]; tops[at(r + y, c + x)] = piece.top[1]; }
      for (const i of result.cleared) if (tops[i]) { picked.push([i, tops[i]]); tops[i] = 0; }
      const got = goal.kind === 'points' ? [gained] : goal.kind === 'lines' ? [n] : [1, 2, 3, 4].map(k => picked.filter(p => p[1] === k).length);
      const left = state.left.map((v, k) => Math.max(0, v - got[k]));
      Object.assign(next, { level: state.level, left, tops, won: left.every(v => !v) });
    }
    if (pieces.every(p => !p)) next.pieces = goal ? dress(deal(result.board, rng), tops, goal, next.left, rng) : deal(result.board, rng);
    next.over = !next.won && isOver(next.board, next.pieces);
    return { gained, swept, result, picked, state: next };
  }

  // A second chance, once per game: clears the three fullest rows and deals a set that fits.
  function revive(state, rng = Math.random) {
    if (!state.over || state.revived) return null;
    const count = y => range.filter(x => state.board[at(y, x)] >= 0).length;
    const rows = [...range].sort((a, b) => count(b) - count(a)).slice(0, 3);
    const board = state.board.map((v, i) => rows.includes(Math.floor(i / SIZE)) ? -1 : v);
    const next = { ...state, board, pieces: deal(board, rng), streak: 0, misses: 0, over: false, revived: true };
    if (state.level) {
      next.tops = state.tops.map((t, i) => board[i] < 0 ? 0 : t);
      next.pieces = dress(next.pieces, next.tops, level(state.level), state.left, rng);
    }
    return next;
  }

  // Easter egg triggers that depend on a move.
  const CONGA = 5;
  function isConga({ filled, rows, cols }) {
    const run = line => {
      let n = 0, last = -1;
      return line.some(v => { n = v === last ? n + 1 : 1; last = v; return n >= CONGA; });
    };
    return rows.some(y => run(range.map(x => filled[at(y, x)]))) ||
      cols.some(x => run(range.map(y => filled[at(y, x)])));
  }
  const isPizza = ({ rows, cols }) => rows.length > 0 && cols.length > 0;
  // Three or more of the last colour (white) standing on each other, where this move's piece landed on one already there.
  function isSnowman({ filled }, before, cells) {
    const white = COLORS - 1;
    return range.some(x => range.some(y => {
      const run = [0, 1, 2].map(d => y + d < SIZE ? at(y + d, x) : -1);
      return run.every(i => i >= 0 && filled[i] === white) && run.some(i => cells.includes(i)) && run.some(i => before[i] === white);
    }));
  }
  // Progress through the bunting order (0..5) as blocks are poked; COLORS means done.
  const choirStep = (progress, color) => color === progress ? progress + 1 : color === 0 ? 1 : 0;

  // Accepts only a well-formed saved game, classic or adventure.
  function validState(s) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v < hi;
    return !!s && Array.isArray(s.board) && s.board.length === SIZE * SIZE && s.board.every(v => int(v, -1, COLORS)) &&
      Array.isArray(s.pieces) && s.pieces.length === 3 && s.pieces.some(Boolean) &&
      s.pieces.every(p => p === null || (int(p?.shape, 0, SHAPES.length) && int(p.color, 0, COLORS))) &&
      [s.score, s.streak, s.misses].every(v => int(v, 0, Infinity)) && typeof s.over === 'boolean' &&
      (s.level === undefined ? s.pieces.every(p => !p?.top) : int(s.level, 1, LEVELS + 1) && typeof s.won === 'boolean' &&
        Array.isArray(s.left) && s.left.length === level(s.level).need.length && s.left.every(v => int(v, 0, Infinity)) &&
        Array.isArray(s.tops) && s.tops.length === SIZE * SIZE && s.tops.every((t, i) => int(t, 0, TOPPINGS + 1) && (!t || s.board[i] >= 0)) &&
        s.pieces.every(p => !p?.top || (int(p.top[0], 0, SHAPES[p.shape].cells.length) && int(p.top[1], 1, TOPPINGS + 1))));
  }

  const api = { SIZE, COLORS, SHAPES, at, emptyBoard, canPlace, spots, place, deal, newGame, isOver, move, revive, isConga, isPizza, isSnowman, choirStep, validState,
    PIZZAS, SLICES, LEVELS, level, newLevel };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(globalThis);
