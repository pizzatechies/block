const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../www/engine.js');

const rngFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shapeOf = cells => E.SHAPES.findIndex(s => JSON.stringify(s.cells) === JSON.stringify(cells));
const DOT = shapeOf([[0, 0]]), DUO = shapeOf([[0, 0], [0, 1]]);
const fill = (b, list, v = 0) => { for (const [r, c] of list) b[E.at(r, c)] = v; return b; };
const seq = (n, f) => [...Array(n).keys()].map(f);
const state = (board, pieces, extra) => ({ board, pieces, score: 0, streak: 0, misses: 0, over: false, ...extra });

test('shapes are unique', () => {
  assert.equal(new Set(E.SHAPES.map(s => JSON.stringify(s.cells))).size, E.SHAPES.length);
});
test('pieces cannot overlap or leave the board', () => {
  const b = fill(E.emptyBoard(), [[0, 0]]);
  assert.equal(E.canPlace(b, DOT, 0, 0), false);
  assert.equal(E.canPlace(b, DUO, 0, 7), false);
  assert.equal(E.canPlace(b, DUO, -1, 0), false);
  assert.equal(E.canPlace(b, DUO, 0, 1), true);
});
test('a full row and column clear together, and count as pizza', () => {
  const b = fill(E.emptyBoard(), [...seq(7, i => [0, i + 1]), ...seq(7, i => [i + 1, 0])]);
  const res = E.place(b, { shape: DOT, color: 1 }, 0, 0);
  assert.equal(res.lines, 2);
  assert.equal(res.cleared.length, 15);
  assert.ok(res.board.every(v => v < 0));
  assert.ok(E.isPizza(res));
  assert.equal(b[E.at(0, 0)], -1, 'input is untouched');
});
test('scoring: cells, lines, streak and sweep bonus', () => {
  const row = seq(7, i => [0, i]);
  const m = E.move(state(fill(E.emptyBoard(), [...row, [5, 5]]), [{ shape: DOT, color: 0 }, null, null], { streak: 1 }), 0, 0, 7);
  assert.equal(m.gained, 1 + 10 * 2);
  const s = E.move(state(fill(E.emptyBoard(), row), [{ shape: DOT, color: 0 }, null, null]), 0, 0, 7);
  assert.equal(s.gained, 1 + 10 + 200);
});
test('streak ends after three moves without a clear', () => {
  let s = state(E.emptyBoard(), seq(3, () => ({ shape: DOT, color: 0 })), { streak: 4 });
  s = E.move(s, 0, 0, 0).state; s = E.move(s, 1, 2, 2).state;
  assert.equal(s.streak, 4);
  s = E.move(s, 2, 4, 4).state;
  assert.equal(s.streak, 0);
  assert.ok(s.pieces.every(Boolean), 'a new set is dealt');
});
test('illegal moves are refused', () => {
  const s = state(fill(E.emptyBoard(), [[0, 0]]), [{ shape: DOT, color: 0 }, null, null]);
  assert.equal(E.move(s, 0, 0, 0), null);
  assert.equal(E.move(s, 1, 3, 3), null);
});
test('game over when nothing fits', () => {
  const b = E.emptyBoard().map((_, i) => ((i >> 3) + i) % 2 ? 0 : -1);
  assert.equal(E.isOver(b, [{ shape: DUO, color: 0 }, null, null]), true);
  assert.equal(E.isOver(b, [{ shape: DUO, color: 0 }, { shape: DOT, color: 0 }, null]), false);
});
test('a second chance clears three rows, deals a fitting set, and works once', () => {
  const b = E.emptyBoard().map((_, i) => ((i >> 3) + i) % 2 ? 0 : -1);
  const s = state(b, [{ shape: DUO, color: 0 }, null, null], { over: true, score: 90 });
  assert.equal(E.revive({ ...s, over: false }), null);
  const r = E.revive(s, rngFrom(5));
  assert.equal(r.board.filter(v => v >= 0).length, 32 - 12);
  assert.equal(r.score, 90);
  assert.ok(E.validState(r) && !r.over && !E.isOver(r.board, r.pieces));
  const [y, x] = E.spots(r.board, r.pieces[0].shape)[0];
  const next = E.move(r, 0, y, x).state;
  assert.equal(E.revive({ ...next, over: true }), null, 'still used up after a move');
});
test('every deal can be fully placed in some order', () => {
  const solve = (b, ps) => !ps.length || ps.some((p, i) => E.spots(b, p.shape)
    .some(([r, c]) => solve(E.place(b, p, r, c).board, ps.filter((_, j) => j !== i))));
  const rng = rngFrom(7);
  for (let i = 0; i < 60; i++) {
    let b = E.emptyBoard().map(() => rng() < .68 ? 0 : -1);
    b = E.place(b, { shape: DOT, color: 0 }, ...E.spots(b, DOT)[0]).board;
    assert.ok(solve(b, E.deal(b, rng)));
  }
});
test('random games keep valid state until they end', () => {
  const rng = rngFrom(42);
  for (let g = 0; g < 40; g++) {
    let s = E.newGame(rng), n = 0;
    while (!s.over && n++ < 500) {
      const slot = s.pieces.findIndex(p => p && E.spots(s.board, p.shape).length);
      const o = E.spots(s.board, s.pieces[slot].shape);
      s = E.move(s, slot, ...o[Math.floor(rng() * o.length)], rng).state;
      assert.ok(E.validState(s));
    }
  }
});
test('conga needs five of one colour side by side in a cleared line', () => {
  const line = colors => { const b = E.emptyBoard(); colors.forEach((v, i) => b[i] = v); return E.place(b, { shape: DOT, color: 2 }, 0, 7); };
  assert.equal(E.isConga(line([0, 1, 0, 2, 2, 2, 2])), true);
  assert.equal(E.isConga(line([2, 2, 0, 1, 2, 2, 2])), false);
  assert.equal(E.isConga(line([2, 2, 2, 2, 2, 2, -1])), false);
});
test('choir follows the bunting order and restarts on a wrong note', () => {
  const run = list => list.reduce((p, c) => E.choirStep(p, c), 0);
  assert.equal(run([0, 1, 2, 3, 4, 5]), E.COLORS);
  assert.equal(run([0, 1, 0, 1, 2]), 3);
  assert.equal(run([0, 1, 3]), 0);
});
test('broken saves are rejected', () => {
  assert.ok(E.validState(E.newGame(rngFrom(3))));
  for (const bad of [null, {}, { ...E.newGame(rngFrom(3)), board: [1] }, { ...E.newGame(rngFrom(3)), pieces: [{ shape: 999, color: 0 }, null, null] }])
    assert.equal(E.validState(bad), false);
});

/* ---------- Adventure ---------- */
const topsAt = o => { const t = Array(64).fill(0); for (const i in o) t[i] = o[i]; return t; };
const inLevel = (n, left, board, pieces, tops, extra) => state(board, pieces, { level: n, left, tops: topsAt(tops), won: false, revived: false, ...extra });

test('every level has a goal, a fixed start and a valid state', () => {
  assert.equal(E.LEVELS, 48);
  for (let n = 1; n <= E.LEVELS; n++) {
    const { kind, need } = E.level(n), a = E.newLevel(n, rngFrom(3)), b = E.newLevel(n, rngFrom(99));
    assert.equal(need.length, kind === 'toppings' ? 4 : 1);
    assert.ok(need.some(v => v > 0), `level ${n}`);
    assert.deepEqual([a.board, a.tops], [b.board, b.tops], 'the same board every time');
    assert.ok(E.validState(a) && !a.over && !a.won);
    assert.equal(E.place(a.board, a.pieces[0], ...E.spots(a.board, a.pieces[0].shape)[0]).lines <= 1, true);
    if (kind === 'toppings') need.forEach((v, k) => assert.ok(a.tops.filter(t => t === k + 1).length <= v));
  }
});
test('clearing a line collects its toppings, and the last one wins', () => {
  const b = fill(E.emptyBoard(), [...seq(7, i => [0, i]), [5, 5]]);
  const s = inLevel(1, [0, 1, 0, 1], b, [{ shape: DOT, color: 0, top: [0, 4] }, { shape: DOT, color: 1 }, null], { 3: 2, 45: 1 });
  const m = E.move(s, 0, 0, 7);
  assert.deepEqual(m.picked.map(p => p[1]).sort(), [2, 4]);
  assert.deepEqual(m.state.left, [0, 0, 0, 0]);
  assert.equal(m.state.tops[45], 1, 'others stay');
  assert.ok(m.state.won && !m.state.over);
  assert.equal(E.move(m.state, 1, 2, 2), null, 'a won level is finished');
});
test('line and point levels count down', () => {
  const b = fill(E.emptyBoard(), [...seq(7, i => [0, i]), [5, 5]]), dot = [{ shape: DOT, color: 0 }, { shape: DOT, color: 1 }, null];
  assert.deepEqual(E.move(inLevel(4, [4], b, dot, {}), 0, 0, 7).state.left, [3]);
  assert.deepEqual(E.move(inLevel(2, [80], b, dot, {}), 0, 0, 7).state.left, [69]);
  assert.ok(E.move(inLevel(2, [11], b, dot, {}), 0, 0, 7).state.won);
});
test('toppings that are still needed keep arriving, never more than needed', () => {
  const rng = rngFrom(11);
  for (let n = 1; n <= E.LEVELS; n += 3) {
    let s = E.newLevel(n, rng), moves = 0;
    while (!s.over && !s.won && moves++ < 200) {
      const slot = s.pieces.findIndex(p => p && E.spots(s.board, p.shape).length), o = E.spots(s.board, s.pieces[slot].shape);
      s = E.move(s, slot, ...o[Math.floor(rng() * o.length)], rng).state;
      assert.ok(E.validState(s), `level ${n}`);
      if (E.level(n).kind === 'toppings') s.left.forEach((v, k) => assert.ok(
        s.tops.filter(t => t === k + 1).length + s.pieces.filter(p => p?.top?.[1] === k + 1).length <= v));
    }
  }
  const bare = inLevel(1, [0, 0, 0, 2], E.emptyBoard(), [{ shape: DOT, color: 0 }, null, null], {});
  const got = seq(40, () => E.move(bare, 0, 0, 0, rng).state.pieces.filter(p => p.top).length);
  assert.ok(got.some(v => v > 0) && got.every(v => v <= 2));
});
test('a second chance works in a level and drops the toppings it sweeps away', () => {
  const b = E.emptyBoard().map((_, i) => ((i >> 3) + i) % 2 ? 0 : -1);
  const s = inLevel(1, [0, 0, 0, 2], b, [{ shape: DUO, color: 0 }, null, null], { 1: 4, 62: 4 }, { over: true });
  const r = E.revive(s, rngFrom(5));
  assert.ok(E.validState(r) && r.level === 1 && !r.over);
  assert.ok(r.tops.every((t, i) => !t || r.board[i] >= 0));
  assert.deepEqual(r.left, [0, 0, 0, 2]);
});
test('broken level saves are rejected, and classic saves carry no toppings', () => {
  const ok = E.newLevel(9, rngFrom(3));
  for (const bad of [{ level: 0 }, { level: 49 }, { left: [1] }, { tops: [1] }, { won: 1 }, { pieces: [{ shape: DOT, color: 0, top: [5, 1] }, null, null] }])
    assert.equal(E.validState({ ...ok, ...bad }), false, JSON.stringify(bad));
  assert.equal(E.validState({ ...E.newGame(rngFrom(3)), pieces: [{ shape: DOT, color: 0, top: [0, 1] }, null, null] }), false);
});
test('a snowman needs three whites standing, built from more than one piece', () => {
  const white = E.COLORS - 1, run = (list, p, r, c) => {
    const b = fill(E.emptyBoard(), list, white);
    return E.isSnowman(E.place(b, p, r, c), b, E.SHAPES[p.shape].cells.map(([y, x]) => E.at(r + y, c + x)));
  };
  assert.equal(run([[6, 2], [7, 2]], { shape: DOT, color: white }, 5, 2), true);
  assert.equal(run([[6, 2], [7, 2]], { shape: DOT, color: 0 }, 5, 2), false);
  assert.equal(run([[7, 1], [7, 2]], { shape: DOT, color: white }, 7, 3), false, 'lying down');
  assert.equal(run([], { shape: shapeOf([[0, 0], [1, 0], [2, 0]]), color: white }, 0, 0), false, 'one piece');
});

test('a Classic game can start on an empty board', () => {
  const s = E.newGame(rngFrom(3), true);
  assert.ok(E.validState(s));
  assert.ok(s.board.every(v => v === -1));
  assert.equal(s.pieces.filter(Boolean).length, 3);
  assert.ok(E.newGame(rngFrom(3)).board.some(v => v !== -1), 'the usual start still has shapes on it');
});
