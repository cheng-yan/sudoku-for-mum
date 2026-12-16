import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePuzzle, mulberry32, DIFFICULTIES } from '../js/sudoku.js';
import { grade, candidates } from '../js/grader.js';

for (const diff of ['easy', 'medium', 'hard']) {
  test(`${diff}：解题技巧等级在范围内，技巧解出来的答案就是正确答案`, () => {
    const cfg = DIFFICULTIES[diff];
    for (let n = 0; n < 8; n++) {
      const p = generatePuzzle(diff, mulberry32(500 + n));
      const out = {};
      const level = grade(p.puzzle, out);
      assert.ok(level >= cfg.minLevel && level <= cfg.maxLevel, `${diff} level ${level}`);
      assert.deepEqual(out.values, p.solution);
    }
  });
}

test('候选数', () => {
  const v = new Array(81).fill(0);
  v[0] = 5;
  v[10] = 3;
  const c = candidates(v);
  assert.equal(c[0], 0);
  assert.equal(c[1] & (1 << 5), 0);
  assert.equal(c[1] & (1 << 3), 0);
  assert.ok(c[80] & (1 << 5));
});
