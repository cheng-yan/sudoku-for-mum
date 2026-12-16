// 进度：打卡、经验等级、统计、徽章。这里都是纯函数，方便测试。

export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function emptyProgress() {
  return { games: [], badges: {}, xp: 0 };
}

export const XP_BY_DIFFICULTY = { easy: 10, medium: 20, hard: 35 };

export const LEVEL_TITLES = [
  '数独新手', '初出茅庐', '渐入佳境', '小有所成', '数独熟手',
  '数独能手', '数独高手', '数独达人', '数独大师', '数独宗师',
];

// 第 n 级升到 n+1 级需要 40 + 20*(n-1) 经验
export function levelInfo(xp) {
  let level = 1;
  let need = 40;
  let rest = xp;
  while (rest >= need) {
    rest -= need;
    level++;
    need = 40 + 20 * (level - 1);
  }
  const title = LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
  return { level, title, current: rest, need };
}

export function playedDays(progress) {
  return new Set(progress.games.map((g) => g.date));
}

export function dailyDays(progress) {
  return new Set(progress.games.filter((g) => g.daily).map((g) => g.date));
}

// 这一天所在那周的周一（每周一次补签，按周一到周日算）
export function weekOf(key) {
  const offset = (parseKey(key).getDay() + 6) % 7;
  return addDays(key, -offset);
}

/**
 * 从 endKey 往回数连续天数。
 * 漏了一天（前一天玩过）可以用“补签”补上，每周最多补一次。补上的那天不算进天数。
 * 返回 { streak, frozen }，frozen 是补签补上的日期。
 */
function chainBack(days, endKey) {
  let key = endKey;
  let n = 0;
  const frozen = [];
  const usedWeeks = new Set();
  for (;;) {
    if (days.has(key)) {
      n++;
      key = addDays(key, -1);
      continue;
    }
    const prev = addDays(key, -1);
    if (n > 0 && days.has(prev) && !usedWeeks.has(weekOf(key))) {
      usedWeeks.add(weekOf(key));
      frozen.push(key);
      key = prev;
      continue;
    }
    break;
  }
  return { streak: n, frozen };
}

// 连续打卡：今天还没玩时，从昨天开始往回数，不算断
export function streakInfo(progress, today = dateKey()) {
  const days = playedDays(progress);
  const start = days.has(today) ? today : addDays(today, -1);
  // 昨天也没玩：如果前天玩过，昨天可以补签
  if (!days.has(start) && days.has(addDays(start, -1))) {
    const r = chainBack(days, addDays(start, -1));
    const w = weekOf(start);
    if (!r.frozen.some((k) => weekOf(k) === w)) {
      return { streak: r.streak, frozen: [start, ...r.frozen] };
    }
    return { streak: 0, frozen: [] };
  }
  return chainBack(days, start);
}

export function currentStreak(progress, today = dateKey()) {
  return streakInfo(progress, today).streak;
}

// 本周的补签有没有用掉（只看当前这串连续里的）
export function freezeUsedThisWeek(progress, today = dateKey()) {
  const w = weekOf(today);
  return streakInfo(progress, today).frozen.some((k) => weekOf(k) === w);
}

// 历史上补签补上的所有日期（日历上显示）
export function allFrozenDays(progress) {
  const days = [...playedDays(progress)].sort();
  const out = new Set();
  for (const d of days) chainBack(new Set(days), d).frozen.forEach((k) => out.add(k));
  return out;
}

export function longestStreak(progress) {
  const days = playedDays(progress);
  let best = 0;
  for (const d of days) best = Math.max(best, chainBack(days, d).streak);
  return best;
}

export function statsByDifficulty(progress) {
  const out = {};
  for (const diff of Object.keys(XP_BY_DIFFICULTY)) {
    const games = progress.games.filter((g) => g.difficulty === diff);
    const times = games.map((g) => g.seconds);
    out[diff] = {
      count: games.length,
      best: times.length ? Math.min(...times) : null,
      average: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
    };
  }
  return out;
}

// 本周（周一开始）完成的局数
export function weekCount(progress, today = dateKey()) {
  const d = parseKey(today);
  const offset = (d.getDay() + 6) % 7;
  const monday = addDays(today, -offset);
  return progress.games.filter((g) => g.date >= monday && g.date <= today).length;
}

export const WEEKLY_GOAL = 5;

export const BADGES = [
  { id: 'first', icon: '🎉', name: '第一次通关', desc: '完成第一局', test: (p) => p.games.length >= 1 },
  { id: 'games10', icon: '🌱', name: '十全十美', desc: '累计完成 10 局', test: (p) => p.games.length >= 10 },
  { id: 'games50', icon: '🌳', name: '五十局', desc: '累计完成 50 局', test: (p) => p.games.length >= 50 },
  { id: 'games100', icon: '🏆', name: '百局达人', desc: '累计完成 100 局', test: (p) => p.games.length >= 100 },
  { id: 'streak3', icon: '🔥', name: '连续 3 天', desc: '连续 3 天都玩了', test: (p, c) => c.streak >= 3 },
  { id: 'streak7', icon: '📅', name: '坚持一周', desc: '连续 7 天都玩了', test: (p, c) => c.streak >= 7 },
  { id: 'streak30', icon: '🌙', name: '坚持一个月', desc: '连续 30 天都玩了', test: (p, c) => c.streak >= 30 },
  { id: 'nohint', icon: '💡', name: '自己做出来', desc: '不用提示完成一局', test: (p, c) => c.game && c.game.hints === 0 },
  { id: 'perfect', icon: '✨', name: '一次都没错', desc: '不填错、不用提示完成一局', test: (p, c) => c.game && c.game.hints === 0 && c.game.mistakes === 0 },
  { id: 'medium', icon: '⭐', name: '挑战中等', desc: '完成一局中等', test: (p) => p.games.some((g) => g.difficulty === 'medium') },
  { id: 'hard', icon: '🌟', name: '挑战困难', desc: '完成一局困难', test: (p) => p.games.some((g) => g.difficulty === 'hard') },
  { id: 'fast', icon: '⚡', name: '手快', desc: '10 分钟内完成一局简单', test: (p) => p.games.some((g) => g.difficulty === 'easy' && g.seconds <= 600) },
  { id: 'daily7', icon: '📰', name: '每日一题 ×7', desc: '累计完成 7 次每日一题', test: (p) => dailyDays(p).size >= 7 },
  { id: 'week', icon: '🎯', name: '完成周目标', desc: `一周内完成 ${WEEKLY_GOAL} 局`, test: (p, c) => c.week >= WEEKLY_GOAL },
];

/**
 * 记录一局通关。返回新的进度和这局的奖励（经验、新徽章、是否升级）。
 * game: { difficulty, daily, seconds, hints, mistakes }
 */
export function recordWin(progress, game, now = new Date()) {
  const today = dateKey(now);
  const alreadyDaily = game.daily && dailyDays(progress).has(today);
  let xp = XP_BY_DIFFICULTY[game.difficulty] || 10;
  if (game.hints === 0) xp += 5;
  if (game.daily && !alreadyDaily) xp += 10;

  const record = {
    ...(game.id ? { id: game.id } : {}),
    date: today,
    time: now.toISOString(),
    difficulty: game.difficulty,
    daily: !!game.daily,
    seconds: game.seconds,
    hints: game.hints,
    mistakes: game.mistakes,
    xp,
  };

  const before = levelInfo(progress.xp || 0);
  const next = {
    ...progress,
    games: [...progress.games, record],
    xp: (progress.xp || 0) + xp,
    badges: { ...progress.badges },
  };
  const after = levelInfo(next.xp);

  const ctx = { game: record, streak: currentStreak(next, today), week: weekCount(next, today) };
  const newBadges = [];
  for (const b of BADGES) {
    if (!next.badges[b.id] && b.test(next, ctx)) {
      next.badges[b.id] = today;
      newBadges.push(b);
    }
  }

  return {
    progress: next,
    record,
    xp,
    newBadges,
    levelUp: after.level > before.level ? after : null,
    streak: ctx.streak,
  };
}

export function formatTime(sec) {
  if (sec == null) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// 两条记录是不是同一局：都有 ID 就比 ID；否则比“难度、用时、提示、填错、每日一题”。
// 不比完成时间，因为表格读回来的时间可能因为时区差几个小时。
function sameGame(a, b) {
  if (a.id && b.id) return a.id === b.id;
  return a.difficulty === b.difficulty
    && Number(a.seconds) === Number(b.seconds)
    && Number(a.hints) === Number(b.hints)
    && Number(a.mistakes) === Number(b.mistakes)
    && !!a.daily === !!b.daily;
}

/**
 * 去掉重复的局。排在前面的优先保留，但有 ID 的记录会替换掉没 ID 的同一局。
 */
export function uniqueGames(games) {
  const out = [];
  for (const g of games) {
    if (!g || !g.time || !g.difficulty || Number.isNaN(Date.parse(g.time))) continue;
    const k = out.findIndex((o) => sameGame(o, g));
    if (k === -1) out.push(g);
    else if (g.id && !out[k].id) out[k] = g;
  }
  return out;
}

/**
 * 用一组通关记录重新算出全部进度（经验、徽章）。
 * 用于同步和恢复：去重后按时间顺序重放一遍。
 */
export function rebuildProgress(games) {
  const list = uniqueGames(games).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  let p = emptyProgress();
  for (const g of list) {
    p = recordWin(p, {
      id: g.id,
      difficulty: g.difficulty,
      daily: !!g.daily,
      seconds: Number(g.seconds) || 0,
      hints: Number(g.hints) || 0,
      mistakes: Number(g.mistakes) || 0,
    }, new Date(g.time)).progress;
  }
  return p;
}
