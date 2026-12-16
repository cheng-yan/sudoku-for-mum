// Grades a puzzle by the human solving techniques it needs:
//   1 = naked and hidden singles only
//   2 = also locked candidates and pairs
//   3 = also triples and X-Wing
//   4 = not solvable with the above (needs harder techniques or guessing)

import { PEERS, rowOf, colOf, boxOf } from './sudoku.js';

export const UNITS = (() => {
  const units = [];
  for (let r = 0; r < 9; r++) units.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) units.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = Math.floor(b / 3) * 3, c0 = (b % 3) * 3;
    const u = [];
    for (let k = 0; k < 9; k++) u.push((r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3));
    units.push(u);
  }
  return units;
})();

const ROWS = UNITS.slice(0, 9);
const COLS = UNITS.slice(9, 18);
const BOXES = UNITS.slice(18);
const FULL = 0x3fe;

function popcount(n) {
  let c = 0;
  while (n) { n &= n - 1; c++; }
  return c;
}

/** Candidate bitmask (bits 1-9) for every empty cell, from the current values */
export function candidates(values) {
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (values[i]) continue;
    let used = 0;
    for (const p of PEERS[i]) if (values[p]) used |= 1 << values[p];
    cand[i] = FULL & ~used;
  }
  return cand;
}

function combos(arr, k) {
  const out = [];
  const pick = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i < arr.length; i++) { acc.push(arr[i]); pick(i + 1, acc); acc.pop(); }
  };
  pick(0, []);
  return out;
}

export function grade(puzzle, out = null) {
  const v = puzzle.slice();
  const cand = candidates(v);
  let level = 1;
  let left = v.filter((x) => !x).length;

  const place = (i, d) => {
    v[i] = d;
    cand[i] = 0;
    left--;
    for (const p of PEERS[i]) cand[p] &= ~(1 << d);
  };

  function singles() {
    let progress = false;
    for (let i = 0; i < 81; i++) {
      if (!v[i] && popcount(cand[i]) === 1) {
        place(i, 31 - Math.clz32(cand[i]));
        progress = true;
      }
    }
    for (const u of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let where = -1, n = 0;
        for (const i of u) if (cand[i] & bit) { n++; where = i; }
        if (n === 1) { place(where, d); progress = true; }
      }
    }
    return progress;
  }

  // Level 2: locked candidates (pointing and claiming), naked and hidden pairs
  function level2() {
    let changed = false;
    const elim = (cells, mask) => {
      for (const i of cells) if (cand[i] & mask) { cand[i] &= ~mask; changed = true; }
    };
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      for (const box of BOXES) {
        const cells = box.filter((i) => cand[i] & bit);
        if (cells.length < 2) continue;
        const rs = new Set(cells.map(rowOf)), cs = new Set(cells.map(colOf));
        if (rs.size === 1) elim(ROWS[rowOf(cells[0])].filter((i) => boxOf(i) !== boxOf(cells[0])), bit);
        if (cs.size === 1) elim(COLS[colOf(cells[0])].filter((i) => boxOf(i) !== boxOf(cells[0])), bit);
      }
      for (const line of [...ROWS, ...COLS]) {
        const cells = line.filter((i) => cand[i] & bit);
        if (cells.length < 2) continue;
        const bs = new Set(cells.map(boxOf));
        if (bs.size === 1) elim(BOXES[boxOf(cells[0])].filter((i) => !line.includes(i)), bit);
      }
    }
    if (changed) return true;
    changed = subsets(2);
    return changed;
  }

  // Naked / hidden subsets of size n
  function subsets(n) {
    let changed = false;
    for (const u of UNITS) {
      const empty = u.filter((i) => !v[i]);
      if (empty.length <= n) continue;
      for (const group of combos(empty.filter((i) => popcount(cand[i]) <= n), n)) {
        const mask = group.reduce((m, i) => m | cand[i], 0);
        if (popcount(mask) !== n) continue;
        for (const i of empty) {
          if (!group.includes(i) && (cand[i] & mask)) { cand[i] &= ~mask; changed = true; }
        }
      }
      const digits = [];
      for (let d = 1; d <= 9; d++) {
        const c = empty.filter((i) => cand[i] & (1 << d)).length;
        if (c >= 2 && c <= n) digits.push(d);
      }
      for (const ds of combos(digits, n)) {
        const mask = ds.reduce((m, d) => m | (1 << d), 0);
        const cells = empty.filter((i) => cand[i] & mask);
        if (cells.length !== n) continue;
        for (const i of cells) {
          if (cand[i] & ~mask) { cand[i] &= mask; changed = true; }
        }
      }
    }
    return changed;
  }

  // Level 3: triples and X-Wing
  function level3() {
    if (subsets(3)) return true;
    let changed = false;
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      for (const [lines, cross, pos] of [[ROWS, COLS, colOf], [COLS, ROWS, rowOf]]) {
        const pairs = lines
          .map((line, k) => ({ k, at: line.filter((i) => cand[i] & bit).map(pos) }))
          .filter((x) => x.at.length === 2);
        for (let a = 0; a < pairs.length; a++) {
          for (let b = a + 1; b < pairs.length; b++) {
            if (pairs[a].at[0] !== pairs[b].at[0] || pairs[a].at[1] !== pairs[b].at[1]) continue;
            for (const c of pairs[a].at) {
              for (const i of cross[c]) {
                const lineIdx = lines === ROWS ? rowOf(i) : colOf(i);
                if (lineIdx !== pairs[a].k && lineIdx !== pairs[b].k && (cand[i] & bit)) {
                  cand[i] &= ~bit;
                  changed = true;
                }
              }
            }
          }
        }
      }
    }
    return changed;
  }

  while (left > 0) {
    if (singles()) continue;
    if (level2()) { level = Math.max(level, 2); continue; }
    if (level3()) { level = Math.max(level, 3); continue; }
    return 4;
  }
  if (out) out.values = v;
  return level;
}
