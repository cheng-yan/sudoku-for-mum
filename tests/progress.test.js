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

test('连续打卡：今天没玩不算断，隔一天就断', () => {
  let p = emptyProgress();
  p = play(p, '2026-12-10');
  p = play(p, '2026-12-11');
  p = play(p, '2026-12-12');
  assert.equal(currentStreak(p, '2026-12-12'), 3);
  assert.equal(currentStreak(p, '2026-12-13'), 3);
  assert.equal(currentStreak(p, '2026-12-14'), 0);
  p = play(p, '2026-12-14');
  assert.equal(currentStreak(p, '2026-12-14'), 1);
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
