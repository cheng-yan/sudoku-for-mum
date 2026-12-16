import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePuzzle, solve, mulberry32, dailySeed, PEERS } from '../js/sudoku.js';

function validSolution(g) {
  if (g.some((v) => v < 1 || v > 9)) return false;
  return g.every((v, i) => PEERS[i].every((p) => g[p] !== v));
}

for (const diff of ['easy', 'medium', 'hard']) {
  test(`${diff}: unique solution that matches`, () => {
    for (let n = 0; n < 10; n++) {
      const rand = mulberry32(1000 + n);
      const { puzzle, solution, givens } = generatePuzzle(diff, rand);
      assert.ok(validSolution(solution));
      assert.equal(puzzle.filter(Boolean).length, givens);
      puzzle.forEach((v, i) => v && assert.equal(v, solution[i]));
      const r = solve(puzzle, 2);
      assert.equal(r.count, 1);
      assert.deepEqual(r.solution, solution);
    }
  });
}

test('harder difficulties give fewer clues', () => {
  const avg = (d) => {
    let s = 0;
    for (let n = 0; n < 8; n++) s += generatePuzzle(d, mulberry32(n)).givens;
    return s / 8;
  };
  const e = avg('easy'), m = avg('medium'), h = avg('hard');
  assert.ok(e > m && m > h, `${e} ${m} ${h}`);
  assert.ok(h <= 32, `hard averages ${h} clues`);
});

test('daily puzzle: same day same puzzle, different days differ', () => {
  const a = generatePuzzle('easy', mulberry32(dailySeed('2026-12-15')));
  const b = generatePuzzle('easy', mulberry32(dailySeed('2026-12-15')));
  const c = generatePuzzle('easy', mulberry32(dailySeed('2026-12-16')));
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.notDeepEqual(a.puzzle, c.puzzle);
});

test('solver detects multiple and no solutions', () => {
  assert.equal(solve(new Array(81).fill(0), 2).count, 2);
  const bad = new Array(81).fill(0);
  bad[0] = 5;
  bad[1] = 5;
  assert.equal(solve(bad, 2).count, 0);
});
