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

test('连续打卡：今天没玩不算断，连漏两天就断', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-10');
  p = play(p, '2026-12-11');
  p = play(p, '2026-12-12');
  assert.equal(currentStreak(p, '2026-12-12'), 3);
  assert.equal(currentStreak(p, '2026-12-13'), 3);
  // 13 号漏了，可以补签，所以 14 号还没玩时不算断
  assert.equal(currentStreak(p, '2026-12-14'), 3);
  // 13、14 连漏两天就断了
  assert.equal(currentStreak(p, '2026-12-15'), 0);
  p = play(p, '2026-12-15');
  assert.equal(currentStreak(p, '2026-12-15'), 1);
  assert.equal(longestStreak(p), 3);
});

test('跨月份也能连上', () => {
  let p = emptyProgress();
  for (let k = 0; k < 5; k++) p = play(p, addDays('2026-11-28', k));
  assert.equal(currentStreak(p, '2026-12-02'), 5);
});

test('第一局拿到“第一次通关”，同一徽章只给一次', () => {
  let r = recordWin(emptyProgress(), { difficulty: 'easy', seconds: 700, hints: 2, mistakes: 0 }, at('2026-12-15'));
  assert.deepEqual(r.newBadges.map((b) => b.id), ['first']);
  r = recordWin(r.progress, { difficulty: 'easy', seconds: 700, hints: 2, mistakes: 0 }, at('2026-12-15'));
  assert.equal(r.newBadges.length, 0);
});

test('无提示无错误：拿到对应徽章和经验加成', () => {
  const r = recordWin(emptyProgress(), { difficulty: 'hard', daily: true, seconds: 900, hints: 0, mistakes: 0 }, at('2026-12-15'));
  const ids = r.newBadges.map((b) => b.id);
  for (const id of ['first', 'nohint', 'perfect', 'hard']) assert.ok(ids.includes(id), id);
  assert.equal(r.xp, 35 + 5 + 10);
});

test('每日一题加成一天只给一次', () => {
  let r = recordWin(emptyProgress(), { difficulty: 'easy', daily: true, seconds: 300, hints: 1, mistakes: 0 }, at('2026-12-15'));
  assert.equal(r.xp, 20);
  r = recordWin(r.progress, { difficulty: 'easy', daily: true, seconds: 300, hints: 1, mistakes: 0 }, at('2026-12-15', 20));
  assert.equal(r.xp, 10);
});

test('连续 7 天拿到徽章', () => {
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

test('等级', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(39).level, 1);
  assert.equal(levelInfo(40).level, 2);
  assert.equal(levelInfo(40 + 60).level, 3);
  assert.equal(levelInfo(40).title, '初出茅庐');
});

test('本周局数从周一算起', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-13'); // 周日
  p = play(p, '2026-12-14'); // 周一
  p = play(p, '2026-12-15');
  assert.equal(weekCount(p, '2026-12-15'), 2);
});

test('统计和时间格式', () => {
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

test('恢复：重放记录得到同样的经验和徽章，重复的只算一次', async () => {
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

test('恢复：跳过坏数据', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const r = rebuildProgress([null, { time: 'x', difficulty: 'easy' }, { time: '2026-12-10T02:00:00Z' }]);
  assert.equal(r.games.length, 0);
});

test('恢复：表格丢了毫秒的同一局不会算两次', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const local = { time: '2026-12-16T03:00:00.654Z', difficulty: 'easy', seconds: 300, hints: 0, mistakes: 0 };
  const sheet = { ...local, time: '2026-12-16T03:00:00.000Z' };
  assert.equal(rebuildProgress([local, sheet]).games.length, 1);
});

test('同步：iPad 的场景，本机旧记录 + 表格记录（时间差了几小时）合起来还是 3 局', async () => {
  const { rebuildProgress } = await import('../js/progress.js');
  const g = (time, seconds, extra = {}) => ({ time, difficulty: 'easy', seconds, hints: 0, mistakes: 1, ...extra });
  // 表格里的 3 局（带 ID，时间被时区偏移了 13 小时）
  const sheet = [
    g('2026-12-15T17:10:24Z', 352, { daily: true, id: 'a' }),
    g('2026-12-15T18:08:47Z', 377, { daily: true, id: 'b' }),
    g('2026-12-15T20:58:38Z', 363, { id: 'c', mistakes: 3 }),
  ];
  // iPad 本机：自己的 2 局（没 ID，时间准确）+ 上次错误合并进来的 3 局
  const local = [
    g('2026-12-16T07:08:47.300Z', 377, { daily: true }),
    g('2026-12-16T09:58:38.100Z', 363, { mistakes: 3 }),
    ...sheet.map((x) => ({ ...x, time: '2026-12-16T01:00:00Z' })),
  ];
  const p = rebuildProgress([...sheet, ...local]);
  assert.equal(p.games.length, 3);
  assert.deepEqual(p.games.map((x) => x.id).sort(), ['a', 'b', 'c']);
});

test('同步：新记录带上 ID，重放后 ID 还在', () => {
  const r = recordWin(emptyProgress(), { id: 'xyz', difficulty: 'easy', seconds: 100, hints: 0, mistakes: 0 }, at('2026-12-16'));
  assert.equal(r.record.id, 'xyz');
});

test('补签：漏一天不清零，每周只能补一次，连漏两天会断', async () => {
  const { streakInfo, freezeUsedThisWeek } = await import('../js/progress.js');
  let p = emptyProgress();
  // 2026-12-14 是周一
  p = play(p, '2026-12-14');
  p = play(p, '2026-12-15');
  // 16 号没玩
  p = play(p, '2026-12-17');
  let s = streakInfo(p, '2026-12-17');
  assert.equal(s.streak, 3);
  assert.deepEqual(s.frozen, ['2026-12-16']);
  assert.ok(freezeUsedThisWeek(p, '2026-12-17'));
  // 18 号又没玩：同一周的补签只能用一次，于是 18 号补上、16 号那次就断了
  p = play(p, '2026-12-19');
  assert.equal(currentStreak(p, '2026-12-19'), 2);
  // 连漏两天（20、21）一定会断
  p = play(p, '2026-12-22');
  assert.equal(currentStreak(p, '2026-12-22'), 1);
  // 下周（21 号起）还能补一次
  p = play(p, '2026-12-24'); // 23 号没玩
  assert.equal(currentStreak(p, '2026-12-24'), 2);
});

test('补签：今天还没玩、昨天漏了，前天玩过，不算断', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-14');
  p = play(p, '2026-12-15');
  assert.equal(currentStreak(p, '2026-12-17'), 2);
  assert.equal(currentStreak(p, '2026-12-18'), 0);
});

test('补签：最长连续也算', () => {
  let p = emptyProgress();
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05']) p = play(p, d);
  assert.equal(longestStreak(p), 4);
});
