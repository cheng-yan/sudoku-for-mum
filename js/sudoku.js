// Sudoku core: seeded RNG, solver and puzzle generator (unique solutions)

import { grade } from './grader.js';

// givens: target clue count; minLevel..maxLevel: required technique level (see grader.js); prefLevel: level to aim for
export const DIFFICULTIES = {
  easy: { label: '简单', givens: 38, maxLevel: 1, minLevel: 1 },
  medium: { label: '中等', givens: 31, maxLevel: 2, minLevel: 2 },
  hard: { label: '困难', givens: 25, maxLevel: 3, minLevel: 2, prefLevel: 3 },
};

// Seeded RNG for the daily puzzle: same day, same puzzle
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffle(arr, rand = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const rowOf = (i) => Math.floor(i / 9);
export const colOf = (i) => i % 9;
export const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

// Cells sharing a row, column or box with each cell
export const PEERS = Array.from({ length: 81 }, (_, i) => {
  const out = [];
  for (let j = 0; j < 81; j++) {
    if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) {
      out.push(j);
    }
  }
  return out;
});

function popcount(n) {
  let c = 0;
  while (n) {
    n &= n - 1;
    c++;
  }
  return c;
}

const FULL = 0x3fe; // bits 1-9

/**
 * Backtracking solver. Returns { count, solution }, counting up to limit.
 * With rand, digits are tried in random order (used to build a full grid).
 */
export function solve(grid, limit = 2, rand = null) {
  const g = grid.slice();
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const d = g[i];
    if (!d) continue;
    const bit = 1 << d;
    const r = rowOf(i), c = colOf(i), b = boxOf(i);
    if ((rows[r] | cols[c] | boxes[b]) & bit) return { count: 0, solution: null };
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[b] |= bit;
  }

  let count = 0;
  let solution = null;

  function rec() {
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const mask = FULL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
      const n = popcount(mask);
      if (n === 0) return;
      if (n < bestN) {
        bestN = n;
        best = i;
        bestMask = mask;
        if (n === 1) break;
      }
    }
    if (best === -1) {
      count++;
      if (!solution) solution = g.slice();
      return;
    }
    const digits = [];
    for (let d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
    if (rand) shuffle(digits, rand);
    const r = rowOf(best), c = colOf(best), b = boxOf(best);
    for (const d of digits) {
      const bit = 1 << d;
      g[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      rec();
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      g[best] = 0;
      if (count >= limit) return;
    }
  }

  rec();
  return { count, solution };
}

export function generateSolved(rand = Math.random) {
  return solve(new Array(81).fill(0), 1, rand).solution;
}

/**
 * Generates a puzzle. Each removal must keep a unique solution and stay within the difficulty's technique level.
 * Cells are removed in symmetric pairs for a nicer layout.
 * If the result is easier than required (e.g. a hard puzzle solvable with singles), retry a few times.
 */
export function generatePuzzle(difficulty = 'easy', rand = Math.random) {
  const cfg = DIFFICULTIES[difficulty] || DIFFICULTIES.easy;
  let best = null;
  const want = cfg.prefLevel || cfg.minLevel;
  const tries = cfg.minLevel > 1 ? 40 : 1;
  const score = (p) => (p.level >= cfg.minLevel ? 1000 : 0) + Math.min(p.level, want) * 100 - p.givens;
  for (let attempt = 0; attempt < tries; attempt++) {
    const p = carve(cfg, rand);
    if (!best || score(p) > score(best)) best = p;
    if (p.level >= want && p.givens <= cfg.givens + 2) break;
  }
  return { ...best, difficulty };
}

function carve(cfg, rand) {
  const solution = generateSolved(rand);
  const puzzle = solution.slice();
  let givens = 81;
  let level = 1;
  const order = shuffle(Array.from({ length: 41 }, (_, i) => i), rand); // 0..40, 40 is the centre cell

  for (const i of order) {
    // Stop once there are few enough clues and the required technique level is reached
    if (givens <= cfg.givens && level >= cfg.minLevel) break;
    const j = 80 - i;
    const cells = i === j ? [i] : [i, j];
    // May remove a few more cells to reach the technique level, down to a floor
    const floor = level >= cfg.minLevel ? cfg.givens - 1 : cfg.givens - 4;
    if (givens - cells.length < floor) continue;
    const saved = cells.map((k) => puzzle[k]);
    cells.forEach((k) => (puzzle[k] = 0));
    let ok = solve(puzzle, 2).count === 1;
    let g = level;
    if (ok) {
      g = grade(puzzle);
      ok = g <= cfg.maxLevel;
    }
    if (ok) {
      givens -= cells.length;
      level = g;
    } else {
      cells.forEach((k, n) => (puzzle[k] = saved[n]));
    }
  }

  return { puzzle, solution, givens, level };
}

export function dailySeed(dateKey) {
  return hashString('naini-sudoku-' + dateKey);
}
