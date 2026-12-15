// 数独核心：随机数、求解、出题（保证唯一解）

export const DIFFICULTIES = {
  easy: { label: '简单', givens: 42 },
  medium: { label: '中等', givens: 34 },
  hard: { label: '困难', givens: 27 },
};

// 可设种子的随机数，用于“每日一题”：同一天出同一道题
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

// 每个格子的“同行、同列、同宫”格子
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

const FULL = 0x3fe; // 第 1~9 位

/**
 * 回溯求解。返回 { count, solution }，count 最多数到 limit 就停。
 * 传入 rand 时随机尝试数字（用于生成完整盘面）。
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
 * 出一道题。挖空时每挖一格都检查是否仍然唯一解。
 * 成对（中心对称）挖空，盘面更好看。
 */
export function generatePuzzle(difficulty = 'easy', rand = Math.random) {
  const target = (DIFFICULTIES[difficulty] || DIFFICULTIES.easy).givens;
  const solution = generateSolved(rand);
  const puzzle = solution.slice();
  let givens = 81;
  const order = shuffle(Array.from({ length: 41 }, (_, i) => i), rand); // 0..40，40 是中心格

  for (const i of order) {
    if (givens <= target) break;
    const j = 80 - i;
    const cells = i === j ? [i] : [i, j];
    if (givens - cells.length < target - 1) continue;
    const saved = cells.map((k) => puzzle[k]);
    cells.forEach((k) => (puzzle[k] = 0));
    if (solve(puzzle, 2).count === 1) {
      givens -= cells.length;
    } else {
      cells.forEach((k, n) => (puzzle[k] = saved[n]));
    }
  }

  return { puzzle, solution, difficulty, givens };
}

export function dailySeed(dateKey) {
  return hashString('naini-sudoku-' + dateKey);
}
