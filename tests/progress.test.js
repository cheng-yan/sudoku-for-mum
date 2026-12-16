import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyProgress, recordWin, currentStreak, longestStreak, levelInfo, weekCount, addDays, statsByDifficulty, formatTime,
} from '../js/progress.js';

const at = (key, h = 10) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, h);
};

function play(p, key, game = {}) {
  return recordWin(p, { difficulty: 'easy', daily: false, seconds: 500, hints: 1, mistakes: 1, ...game }, at(key)).progress;
}

test('streak: unplayed today does not break it, two missed days do', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-10');
  p = play(p, '2026-12-11');
  p = play(p, '2026-12-12');
  assert.equal(currentStreak(p, '2026-12-12'), 3);
  assert.equal(currentStreak(p, '2026-12-13'), 3);
  // the 13th was missed but can be frozen, so the streak holds on the 14th
  assert.equal(currentStreak(p, '2026-12-14'), 3);
  // missing both the 13th and 14th breaks it
  assert.equal(currentStreak(p, '2026-12-15'), 0);
  p = play(p, '2026-12-15');
  assert.equal(currentStreak(p, '2026-12-15'), 1);
  assert.equal(longestStreak(p), 3);
});

test('streak continues across months', () => {
  let p = emptyProgress();
  for (let k = 0; k < 5; k++) p = play(p, addDays('2026-11-28', k));
  assert.equal(currentStreak(p, '2026-12-02'), 5);
});

test('first win earns the first badge, only once', () => {
  let r = recordWin(emptyProgress(), { difficulty: 'easy', seconds: 700, hints: 2, mistakes: 0 }, at('2026-12-15'));
  assert.deepEqual(r.newBadges.map((b) => b.id), ['first']);
  r = recordWin(r.progress, { difficulty: 'easy', seconds: 700, hints: 2, mistakes: 0 }, at('2026-12-15'));
  assert.equal(r.newBadges.length, 0);
});

test('no hints and no mistakes earn badges and bonus XP', () => {
  const r = recordWin(emptyProgress(), { difficulty: 'hard', daily: true, seconds: 900, hints: 0, mistakes: 0 }, at('2026-12-15'));
  const ids = r.newBadges.map((b) => b.id);
  for (const id of ['first', 'nohint', 'perfect', 'hard']) assert.ok(ids.includes(id), id);
  assert.equal(r.xp, 35 + 5 + 10);
});

test('daily puzzle bonus is given once per day', () => {
  let r = recordWin(emptyProgress(), { difficulty: 'easy', daily: true, seconds: 300, hints: 1, mistakes: 0 }, at('2026-12-15'));
  assert.equal(r.xp, 20);
  r = recordWin(r.progress, { difficulty: 'easy', daily: true, seconds: 300, hints: 1, mistakes: 0 }, at('2026-12-15', 20));
  assert.equal(r.xp, 10);
});

test('7-day streak earns badges', () => {
  let p = emptyProgress();
  let got = [];
  for (let k = 0; k < 7; k++) {
    const r = recordWin(p, { difficulty: 'easy', seconds: 900, hints: 1, mistakes: 1 }, at(addDays('2026-12-01', k)));
    p = r.progress;
    got = got.concat(r.newBadges.map((b) => b.id));
  }
  assert.ok(got.includes('streak3'));
  assert.ok(got.includes('streak7'));
});

test('levels', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(39).level, 1);
  assert.equal(levelInfo(40).level, 2);
  assert.equal(levelInfo(40 + 60).level, 3);
  assert.equal(levelInfo(40).title, '初出茅庐');
});

test('weekly count starts on Monday', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-13'); // Sunday
  p = play(p, '2026-12-14'); // Monday
  p = play(p, '2026-12-15');
  assert.equal(weekCount(p, '2026-12-15'), 2);
});

test('stats and time format', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-14', { seconds: 400 });
  p = play(p, '2026-12-15', { seconds: 200 });
  const s = statsByDifficulty(p);
  assert.equal(s.easy.count, 2);
  assert.equal(s.easy.best, 200);
  assert.equal(s.easy.average, 300);
  assert.equal(s.hard.best, null);
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
});

test('restore: replay gives the same XP and badges, duplicates count once', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  let p = emptyProgress();
  p = play(p, '2026-12-10', { hints: 0, mistakes: 0, daily: true });
  p = play(p, '2026-12-11', { difficulty: 'hard' });
  p = play(p, '2026-12-12');
  const shuffled = [p.games[2], p.games[0], p.games[1], p.games[0]];
  const r = rebuildProgress(shuffled);
  assert.equal(r.games.length, 3);
  assert.equal(r.xp, p.xp);
  assert.deepEqual(r.badges, p.badges);
  assert.equal(currentStreak(r, '2026-12-12'), 3);
});

test('restore: skips bad data', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const r = rebuildProgress([null, { time: 'x', difficulty: 'easy' }, { time: '2026-12-10T02:00:00Z' }]);
  assert.equal(r.games.length, 0);
});

test('restore: same game without milliseconds is not counted twice', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const local = { time: '2026-12-16T03:00:00.654Z', difficulty: 'easy', seconds: 300, hints: 0, mistakes: 0 };
  const sheet = { ...local, time: '2026-12-16T03:00:00.000Z' };
  assert.equal(rebuildProgress([local, sheet]).games.length, 1);
});

test('sync: iPad case, old local games plus time-shifted sheet games still total 3', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const g = (time, seconds, extra = {}) => ({ time, difficulty: 'easy', seconds, hints: 0, mistakes: 1, ...extra });
  // 3 games in the sheet (with IDs, times shifted 13 hours by time zone)
  const sheet = [
    g('2026-12-15T17:10:24Z', 352, { daily: true, id: 'a' }),
    g('2026-12-15T18:08:47Z', 377, { daily: true, id: 'b' }),
    g('2026-12-15T20:58:38Z', 363, { id: 'c', mistakes: 3 }),
  ];
  // iPad: its own 2 games (no IDs, correct times) + 3 games from the earlier bad merge
  const local = [
    g('2026-12-16T07:08:47.300Z', 377, { daily: true }),
    g('2026-12-16T09:58:38.100Z', 363, { mistakes: 3 }),
    ...sheet.map((x) => ({ ...x, time: '2026-12-16T01:00:00Z' })),
  ];
  const p = rebuildProgress([...sheet, ...local]);
  assert.equal(p.games.length, 3);
  assert.deepEqual(p.games.map((x) => x.id).sort(), ['a', 'b', 'c']);
});

test('sync: new records carry an ID that survives replay', () => {
  const r = recordWin(emptyProgress(), { id: 'xyz', difficulty: 'easy', seconds: 100, hints: 0, mistakes: 0 }, at('2026-12-16'));
  assert.equal(r.record.id, 'xyz');
});

test('freeze: one missed day is covered, once per week, two missed days break', async () => {
  const { streakInfo, freezeUsedThisWeek } = await import('../js/progress.js');
  let p = emptyProgress();
  // 2026-12-14 is a Monday
  p = play(p, '2026-12-14');
  p = play(p, '2026-12-15');
  // missed the 16th
  p = play(p, '2026-12-17');
  let s = streakInfo(p, '2026-12-17');
  assert.equal(s.streak, 3);
  assert.deepEqual(s.frozen, ['2026-12-16']);
  assert.ok(freezeUsedThisWeek(p, '2026-12-17'));
  // missed the 18th too: one freeze per week, so the 18th is covered and the chain breaks at the 16th
  p = play(p, '2026-12-19');
  assert.equal(currentStreak(p, '2026-12-19'), 2);
  // missing two days (20th and 21st) always breaks
  p = play(p, '2026-12-22');
  assert.equal(currentStreak(p, '2026-12-22'), 1);
  // the next week (from the 21st) gets a new freeze
  p = play(p, '2026-12-24'); // missed the 23rd
  assert.equal(currentStreak(p, '2026-12-24'), 2);
});

test('freeze: today unplayed, yesterday missed, day before played keeps the streak', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-14');
  p = play(p, '2026-12-15');
  assert.equal(currentStreak(p, '2026-12-17'), 2);
  assert.equal(currentStreak(p, '2026-12-18'), 0);
});

test('freeze: counts toward the longest streak', () => {
  let p = emptyProgress();
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05']) p = play(p, d);
  assert.equal(longestStreak(p), 4);
});
