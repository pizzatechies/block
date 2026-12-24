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
