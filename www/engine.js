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

  function newGame(rng = Math.random) {
    let board = emptyBoard();
    for (let i = 0; i < 5; i++) {
      const [p] = deal(board, rng), s = spots(board, p.shape);
      const res = place(board, p, ...s[Math.floor(rng() * s.length)]);
      if (!res.lines) board = res.board;
    }
    return { board, pieces: deal(board, rng), score: 0, streak: 0, misses: 0, over: false, revived: false };
  }

  const isOver = (board, pieces) => !pieces.some(p => p && spots(board, p.shape).length);

  // One move. Returns null if illegal, else { state, result, gained }.
  // The streak grows with each clearing move and ends after three moves without one.
  function move(state, slot, r, c, rng = Math.random) {
    const piece = state.pieces[slot];
    if (state.over || !piece || !canPlace(state.board, piece.shape, r, c)) return null;
    const result = place(state.board, piece, r, c), n = result.lines;
    let { streak, misses } = state;
    if (n) { streak++; misses = 0; } else if (++misses >= 3) streak = 0;
    const swept = n > 0 && result.board.every(v => v < 0);
    const gained = SHAPES[piece.shape].cells.length + 5 * n * (n + 1) * Math.max(1, streak) + (swept ? 200 : 0);
    let pieces = state.pieces.map((p, i) => i === slot ? null : p);
    if (pieces.every(p => !p)) pieces = deal(result.board, rng);
    return {
      gained, swept, result,
      state: { board: result.board, pieces, streak, misses, score: state.score + gained, over: isOver(result.board, pieces), revived: Boolean(state.revived) },
    };
  }

  // A second chance, once per game: clears the three fullest rows and deals a set that fits.
  function revive(state, rng = Math.random) {
    if (!state.over || state.revived) return null;
    const count = y => range.filter(x => state.board[at(y, x)] >= 0).length;
    const rows = [...range].sort((a, b) => count(b) - count(a)).slice(0, 3);
    const board = state.board.map((v, i) => rows.includes(Math.floor(i / SIZE)) ? -1 : v);
    return { ...state, board, pieces: deal(board, rng), streak: 0, misses: 0, over: false, revived: true };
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
  // Progress through the bunting order (0..5) as blocks are poked; COLORS means done.
  const choirStep = (progress, color) => color === progress ? progress + 1 : color === 0 ? 1 : 0;

  // Accepts only a well-formed saved game.
  function validState(s) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v < hi;
    return !!s && Array.isArray(s.board) && s.board.length === SIZE * SIZE && s.board.every(v => int(v, -1, COLORS)) &&
      Array.isArray(s.pieces) && s.pieces.length === 3 && s.pieces.some(Boolean) &&
      s.pieces.every(p => p === null || (int(p?.shape, 0, SHAPES.length) && int(p.color, 0, COLORS))) &&
      [s.score, s.streak, s.misses].every(v => int(v, 0, Infinity)) && typeof s.over === 'boolean';
  }

  const api = { SIZE, COLORS, SHAPES, at, emptyBoard, canPlace, spots, place, deal, newGame, isOver, move, revive, isConga, isPizza, choirStep, validState };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(globalThis);
