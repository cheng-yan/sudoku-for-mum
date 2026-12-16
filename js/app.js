import { CONFIG } from './config.js';
import {
  DIFFICULTIES, PEERS, generatePuzzle, mulberry32, dailySeed, rowOf, colOf,
} from './sudoku.js';
import {
  BADGES, WEEKLY_GOAL, dateKey, emptyProgress, recordWin, levelInfo, currentStreak,
  longestStreak, statsByDifficulty, weekCount, playedDays, dailyDays, formatTime,
  streakInfo, weekOf, allFrozenDays, addDays,
} from './progress.js';
import { pickMessage } from './messages.js';
import { candidates } from './grader.js';
import { enqueue, flush, syncEnabled, pendingCount, getCode, setCode } from './sync.js';
import { mergeInto, fetchSheetGames, downloadBackup, readBackupFile, PasscodeError } from './backup.js';

const APP_VERSION = '2026-12-16g';

const KEYS = {
  current: 'sudoku.current',
  progress: 'sudoku.progress',
  settings: 'sudoku.settings',
};

const $ = (id) => document.getElementById(id);

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Don't crash the game if storage is full
  }
}

let settings = { showErrors: true, showTimer: true, autoNotes: true, size: 'normal', theme: 'warm', ...load(KEYS.settings, {}) };
let progress = { ...emptyProgress(), ...load(KEYS.progress, {}) };
let game = load(KEYS.current, null);
let selected = -1;
let noteMode = false;


// ---------------- Screens ----------------

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
  if (id === 'home') renderHome();
  if (id === 'progress') renderProgress();
  if (id === 'settings') renderSettings();
}

// ---------------- Home ----------------

function greeting() {
  const h = new Date().getHours();
  const part = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  return `${part}，${CONFIG.playerName}！`;
}

function renderHome() {
  const today = dateKey();
  $('greeting').textContent = greeting();
  const d = new Date();
  const weekday = '日一二三四五六'[d.getDay()];
  $('today-text').textContent = `今天是 ${d.getMonth() + 1} 月 ${d.getDate()} 日，星期${weekday}`;

  const info = streakInfo(progress, today);
  $('streak-num').textContent = info.streak;
  const week = weekOf(today);
  const usedNow = info.frozen.find((k) => weekOf(k) === week);
  let freeze = '';
  if (info.frozen.includes(addDays(today, -1)) && !playedDays(progress).has(today)) {
    freeze = '🛡 昨天没玩，已经用本周的补签补上了，今天玩一局就能接上！';
  } else if (usedNow) {
    freeze = '🛡 本周的补签已经用过了，下周一再送一次';
  } else if (info.streak > 0) {
    freeze = '🛡 本周还有 1 次补签：漏玩一天，连续天数也不会断';
  }
  $('freeze-text').textContent = freeze;
  $('total-num').textContent = progress.games.length;

  const lv = levelInfo(progress.xp || 0);
  $('level-name').textContent = `第 ${lv.level} 级 · ${lv.title}`;
  $('level-xp').textContent = `还差 ${lv.need - lv.current} 经验升级`;
  $('level-bar').style.width = `${(lv.current / lv.need) * 100}%`;

  const wk = weekCount(progress, today);
  $('week-goal').textContent = WEEKLY_GOAL;
  $('week-text').textContent = wk >= WEEKLY_GOAL ? `已完成 ${wk} 局 🎉` : `${wk} / ${WEEKLY_GOAL}`;
  $('week-bar').style.width = `${Math.min(1, wk / WEEKLY_GOAL) * 100}%`;

  const hasCurrent = game && !game.done;
  const continueBtn = $('btn-continue');
  continueBtn.classList.toggle('hidden', !hasCurrent);
  if (hasCurrent) {
    const label = game.daily ? '今日一题' : DIFFICULTIES[game.difficulty].label;
    continueBtn.textContent = `▶ 继续上一局（${label}）`;
  }

  const dailyDone = dailyDays(progress).has(today);
  const dailyBtn = $('btn-daily');
  dailyBtn.classList.toggle('done', dailyDone);
  const dl = DIFFICULTIES[CONFIG.dailyDifficulty]?.label || '简单';
  dailyBtn.textContent = dailyDone ? '✅ 今日一题已完成' : `📰 今日一题（${dl}）`;
}

// ---------------- New game ----------------

function newGame(difficulty, daily = false) {
  const today = dateKey();
  const rand = daily ? mulberry32(dailySeed(today)) : Math.random;
  const diff = daily ? CONFIG.dailyDifficulty : difficulty;
  const p = generatePuzzle(diff, rand);
  game = {
    puzzle: p.puzzle,
    solution: p.solution,
    values: p.puzzle.slice(),
    notes: new Array(81).fill(0),
    difficulty: diff,
    daily,
    dateKey: today,
    seconds: 0,
    hints: 0,
    mistakes: 0,
    history: [],
    done: false,
  };
  selected = -1;
  noteMode = false;
  saveGame();
  openGame();
}

function startGame(difficulty, daily = false) {
  if (game && !game.done) {
    const sameDaily = daily && game.daily && game.dateKey === dateKey();
    if (sameDaily) return openGame();
    askConfirm('上一局还没做完，要放弃它开新的一局吗？', () => newGame(difficulty, daily));
    return;
  }
  newGame(difficulty, daily);
}

function openGame() {
  show('game');
  $('game-title').textContent = game.daily ? '今日一题' : DIFFICULTIES[game.difficulty].label;
  if (selected < 0) {
    selected = game.values.findIndex((v) => v === 0);
  }
  renderGame();
}

function saveGame() {
  save(KEYS.current, game);
}

// ---------------- Board ----------------

const boardEl = $('board');
const cells = [];
for (let i = 0; i < 81; i++) {
  const b = document.createElement('button');
  b.className = `cell r${rowOf(i)} c${colOf(i)}`;
  b.setAttribute('role', 'gridcell');
  b.addEventListener('click', () => {
    selected = i;
    renderGame();
  });
  boardEl.appendChild(b);
  cells.push(b);
}

const numpadEl = $('numpad');
const numBtns = [];
for (let d = 1; d <= 9; d++) {
  const b = document.createElement('button');
  b.className = 'num';
  b.addEventListener('click', () => input(d));
  numpadEl.appendChild(b);
  numBtns.push(b);
}

function isWrong(i) {
  return game.values[i] !== 0 && game.values[i] !== game.solution[i];
}

function renderGame() {
  if (!game) return;
  const selVal = selected >= 0 ? game.values[selected] : 0;
  const peers = selected >= 0 ? new Set(PEERS[selected]) : new Set();

  for (let i = 0; i < 81; i++) {
    const c = cells[i];
    const v = game.values[i];
    const given = game.puzzle[i] !== 0;
    c.classList.toggle('given', given);
    c.classList.toggle('selected', i === selected);
    c.classList.toggle('peer', peers.has(i));
    c.classList.toggle('same', selVal !== 0 && v === selVal && i !== selected);
    c.classList.toggle('error', settings.showErrors && !given && isWrong(i));

    if (v) {
      c.textContent = v;
      c.setAttribute('aria-label', `第${rowOf(i) + 1}行第${colOf(i) + 1}列 ${v}`);
    } else if (game.notes[i]) {
      let html = '<div class="notes">';
      for (let d = 1; d <= 9; d++) {
        const on = game.notes[i] & (1 << d);
        html += `<span class="${on && d === selVal ? 'hl' : ''}">${on ? d : ''}</span>`;
      }
      c.innerHTML = html + '</div>';
      c.setAttribute('aria-label', `第${rowOf(i) + 1}行第${colOf(i) + 1}列 笔记`);
    } else {
      c.textContent = '';
      c.setAttribute('aria-label', `第${rowOf(i) + 1}行第${colOf(i) + 1}列 空`);
    }
  }

  // Show how many of each digit are left on the number pad
  const counts = new Array(10).fill(0);
  game.values.forEach((v, i) => {
    if (v && v === game.solution[i]) counts[v]++;
  });
  numBtns.forEach((b, k) => {
    const d = k + 1;
    const left = 9 - counts[d];
    b.innerHTML = `${d}<small>${left > 0 ? '剩' + left : '✓'}</small>`;
    b.classList.toggle('done', left === 0);
  });

  numpadEl.classList.toggle('notes-mode', noteMode);
  $('tool-notes').classList.toggle('on', noteMode);
  $('notes-state').textContent = noteMode ? '开' : '关';
  $('timer').classList.toggle('hidden', !settings.showTimer);
  $('timer-text').textContent = formatTime(game.seconds);
  $('game-msg').textContent = noteMode ? '笔记模式：点数字记下候选数，再点一次去掉' : '';
}

function pushHistory() {
  game.history.push({ values: game.values.slice(), notes: game.notes.slice() });
  if (game.history.length > 200) game.history.shift();
}

function input(d) {
  if (!game || game.done || selected < 0) return;
  const i = selected;
  if (game.puzzle[i] !== 0) return;

  if (noteMode) {
    if (game.values[i] !== 0) return;
    pushHistory();
    game.notes[i] ^= 1 << d;
  } else {
    if (game.values[i] === d) return;
    pushHistory();
    game.values[i] = d;
    game.notes[i] = 0;
    if (d !== game.solution[i]) {
      game.mistakes++;
    } else if (settings.autoNotes) {
      for (const p of PEERS[i]) game.notes[p] &= ~(1 << d);
    }
  }
  saveGame();
  renderGame();
  checkWin();
}

function erase() {
  if (!game || game.done || selected < 0) return;
  const i = selected;
  if (game.puzzle[i] !== 0) return;
  if (!game.values[i] && !game.notes[i]) return;
  pushHistory();
  game.values[i] = 0;
  game.notes[i] = 0;
  saveGame();
  renderGame();
}

function undo() {
  if (!game || game.done) return;
  const prev = game.history.pop();
  if (!prev) {
    flashMsg('已经退回到开头了');
    return;
  }
  game.values = prev.values;
  game.notes = prev.notes;
  saveGame();
  renderGame();
}

function hint() {
  if (!game || game.done) return;
  let i = selected;
  if (i < 0 || game.puzzle[i] !== 0 || game.values[i] === game.solution[i]) {
    // The selected cell needs no hint: pick an empty or wrong cell instead
    const wrong = game.values.findIndex((v, k) => isWrong(k));
    if (wrong >= 0) {
      i = wrong;
    } else {
      // Prefer the empty cell with the fewest candidates; that hint helps most
      let best = -1;
      let bestN = 10;
      for (let k = 0; k < 81; k++) {
        if (game.values[k]) continue;
        const used = new Set(PEERS[k].map((p) => game.values[p]));
        const n = 9 - [...used].filter((x) => x).length;
        if (n < bestN) {
          bestN = n;
          best = k;
        }
      }
      i = best;
    }
  }
  if (i < 0) return;
  pushHistory();
  const d = game.solution[i];
  game.values[i] = d;
  game.notes[i] = 0;
  game.hints++;
  if (settings.autoNotes) for (const p of PEERS[i]) game.notes[p] &= ~(1 << d);
  selected = i;
  saveGame();
  renderGame();
  cells[i].classList.remove('flash');
  void cells[i].offsetWidth;
  cells[i].classList.add('flash');
  checkWin();
}

// Fill notes for every empty cell from the current board
function autoNotes() {
  if (!game || game.done) return;
  const cand = candidates(game.values);
  if (cand.every((c, i) => game.values[i] || c === game.notes[i])) {
    flashMsg('笔记已经是最新的了');
    return;
  }
  pushHistory();
  for (let i = 0; i < 81; i++) game.notes[i] = game.values[i] ? 0 : cand[i];
  saveGame();
  renderGame();
  flashMsg('已填好所有候选数，不想要可以点“撤销”');
}

let msgTimer = null;
function flashMsg(text) {
  $('game-msg').textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => renderGame(), 2000);
}

// ---------------- Timer ----------------

setInterval(() => {
  if (!game || game.done) return;
  if (!$('game').classList.contains('active')) return;
  if (document.hidden) return;
  if (!$('celebrate').classList.contains('hidden')) return;
  if (!$('paused').classList.contains('hidden')) return;
  game.seconds++;
  if (settings.showTimer) $('timer-text').textContent = formatTime(game.seconds);
  if (game.seconds % 5 === 0) saveGame();
}, 1000);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game) saveGame();
});

// ---------------- Win ----------------

function checkWin() {
  if (!game.values.every((v, i) => v === game.solution[i])) return;
  game.done = true;
  saveGame();

  // A daily puzzle started yesterday and finished today counts as a normal game
  const id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const result = recordWin(progress, { ...game, id, daily: game.daily && game.dateKey === dateKey() });
  progress = result.progress;
  save(KEYS.progress, progress);

  const lv = levelInfo(progress.xp);
  enqueue(result.record, {
    streak: result.streak,
    total: progress.games.length,
    level: lv.level,
  });

  setTimeout(() => celebrate(result), 350);
  // Read the sheet back shortly to confirm the game was written
  setTimeout(() => pullFromSheet(true), 5000);
}

function celebrate(result) {
  const { record, xp, newBadges, levelUp, streak } = result;
  $('cele-title').textContent = record.daily ? '今日一题完成！' : '太棒了！';
  const msg = pickMessage();
  $('cele-msg').textContent = msg.fromFamily ? `💌 ${msg.text}` : msg.text;

  const items = [
    `⏱ 用时 ${formatTime(record.seconds)}`,
    `⭐ 经验 +${xp}`,
    `🔥 连续 ${streak} 天`,
  ];
  if (record.hints === 0) items.push('💡 没用提示');
  const best = statsByDifficulty(progress)[record.difficulty].best;
  const count = statsByDifficulty(progress)[record.difficulty].count;
  if (count > 1 && best === record.seconds) items.push('🏁 新纪录！');
  $('cele-stats').innerHTML = items.map((t) => `<span>${t}</span>`).join('');

  let html = '';
  if (levelUp) {
    html += `<div class="new-title">⬆️ 升到第 ${levelUp.level} 级：${levelUp.title}！</div>`;
  }
  if (newBadges.length) {
    html += '<div class="new-title">获得新徽章</div>';
    html += newBadges.map((b) => badgeHtml(b)).join('');
  }
  $('cele-badges').innerHTML = html;

  $('celebrate').classList.remove('hidden');
  confetti();
}

function badgeHtml(b, locked = false) {
  return `<div class="badge${locked ? ' locked' : ''}">
    <div class="b-icon">${b.icon}</div>
    <div class="b-name">${b.name}</div>
    <div class="b-desc">${b.desc}</div>
  </div>`;
}

function confetti() {
  const canvas = $('confetti');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#c2562b', '#f2b134', '#3c8a4a', '#2f6f9f', '#d94f8a', '#8a5cc2'];
  const parts = Array.from({ length: 160 }, () => ({
    x: Math.random() * innerWidth,
    y: -20 - Math.random() * innerHeight * 0.6,
    vx: (Math.random() - 0.5) * 3,
    vy: 2 + Math.random() * 3,
    r: 5 + Math.random() * 6,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.2,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.03;
      p.a += p.va;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - start < 4500 && !$('celebrate').classList.contains('hidden')) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
  }
  requestAnimationFrame(frame);
}

// ---------------- Progress screen ----------------

let calMonth = new Date();
calMonth.setDate(1);

function renderProgress() {
  renderCalendar();

  const stats = statsByDifficulty(progress);
  $('summary').innerHTML = [
    `🔥 当前连续 <b>${currentStreak(progress)}</b> 天`,
    `🏅 最长连续 <b>${longestStreak(progress)}</b> 天`,
    `📆 玩过 <b>${playedDays(progress).size}</b> 天`,
    `✅ 完成 <b>${progress.games.length}</b> 局`,
  ].map((t) => `<span>${t}</span>`).join('');

  $('stats-body').innerHTML = Object.entries(DIFFICULTIES).map(([k, d]) => `
    <tr><td>${d.label}</td><td>${stats[k].count}</td>
    <td>${formatTime(stats[k].best)}</td><td>${formatTime(stats[k].average)}</td></tr>`).join('');

  const earned = BADGES.filter((b) => progress.badges[b.id]);
  $('badge-count').textContent = `${earned.length} / ${BADGES.length}`;
  $('badges').innerHTML = BADGES.map((b) => badgeHtml(b, !progress.badges[b.id])).join('');
}

function renderCalendar() {
  const y = calMonth.getFullYear();
  const m = calMonth.getMonth();
  $('cal-title').textContent = `${y} 年 ${m + 1} 月`;
  const played = playedDays(progress);
  const daily = dailyDays(progress);
  const frozen = allFrozenDays(progress);
  const today = dateKey();
  let html = '一二三四五六日'.split('').map((d) => `<div class="dow">${d}</div>`).join('');
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
  for (let k = 0; k < firstDow; k++) html += '<div></div>';
  const days = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const key = dateKey(new Date(y, m, d));
    const p = played.has(key);
    const mark = daily.has(key) ? '⭐' : p ? '✓' : frozen.has(key) ? '🛡' : '';
    html += `<div class="day${p ? ' played' : ''}${key === today ? ' today' : ''}">
      <span>${d}</span><span class="mark">${mark}</span></div>`;
  }
  $('calendar').innerHTML = html;
}

$('cal-prev').addEventListener('click', () => {
  calMonth.setMonth(calMonth.getMonth() - 1);
  renderCalendar();
});
$('cal-next').addEventListener('click', () => {
  calMonth.setMonth(calMonth.getMonth() + 1);
  renderCalendar();
});

// ---------------- Settings ----------------

const THEME_COLOR = { warm: '#c2562b', green: '#3f7d3a', dark: '#1b1916', contrast: '#0b4fa8' };

function applySettings() {
  const root = document.documentElement;
  root.classList.toggle('size-large', settings.size === 'large');
  root.classList.toggle('size-xlarge', settings.size === 'xlarge');
  if (settings.theme && settings.theme !== 'warm') root.dataset.theme = settings.theme;
  else delete root.dataset.theme;
  document.querySelector('meta[name="theme-color"]').content = THEME_COLOR[settings.theme] || THEME_COLOR.warm;
  save(KEYS.settings, settings);
}

function renderSettings() {
  $('set-errors').checked = settings.showErrors;
  $('set-timer').checked = settings.showTimer;
  $('set-autonotes').checked = settings.autoNotes;
  document.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.size === settings.size));
  document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('on', b.dataset.theme === (settings.theme || 'warm')));
  const n = progress.games.length;
  if (syncEnabled()) {
    const pending = pendingCount();
    $('sync-status').textContent = pending
      ? `本机有 ${n} 局记录。已连接 Google 表格，还有 ${pending} 局等有网时上传。`
      : `本机有 ${n} 局记录，都已备份到 Google 表格。iPad、iPhone 等设备打开时会自动同步。`;
  } else {
    $('sync-status').textContent = `本机有 ${n} 局记录。可以保存一个备份文件，换手机时用它恢复。`;
  }
  $('btn-restore').classList.toggle('hidden', !syncEnabled());
  $('btn-passcode').classList.toggle('hidden', !syncEnabled());
  $('btn-passcode').textContent = getCode() ? '🔒 修改同步密码' : '🔒 输入同步密码';
  renderInstall();
  $('app-version').textContent = `版本 ${APP_VERSION}`;
}

$('set-errors').addEventListener('change', (e) => { settings.showErrors = e.target.checked; applySettings(); });
$('set-timer').addEventListener('change', (e) => { settings.showTimer = e.target.checked; applySettings(); });
$('set-autonotes').addEventListener('change', (e) => { settings.autoNotes = e.target.checked; applySettings(); });
document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
  settings.size = b.dataset.size;
  applySettings();
  renderSettings();
}));
document.querySelectorAll('.theme-btn').forEach((b) => b.addEventListener('click', () => {
  settings.theme = b.dataset.theme;
  applySettings();
  renderSettings();
}));

// ---------------- Toast ----------------

let toastTimer = null;
function toast(text, action = null, ms = 4000) {
  const el = $('toast');
  el.textContent = text;
  if (action) {
    const btn = document.createElement('button');
    btn.textContent = action.label;
    btn.addEventListener('click', action.onClick);
    el.appendChild(btn);
  }
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

// ---------------- Backup and restore ----------------

function applyRestored(next, source, found) {
  const added = next.games.length - progress.games.length;
  if (added < 0) {
    progress = next;
    save(KEYS.progress, progress);
    renderSettings();
    toast(`去掉了 ${-added} 局重复记录，现在一共 ${progress.games.length} 局 ✅`, null, 6000);
    return;
  }
  progress = next;
  save(KEYS.progress, progress);
  renderSettings();
  if (added > 0) toast(`已从${source}恢复 ${added} 局记录 🎉`);
  else toast(`${source}里读到 ${found} 局，本机已有 ${progress.games.length} 局，没有新的记录`, null, 6000);
}

$('btn-restore').addEventListener('click', async () => {
  const btn = $('btn-restore');
  btn.disabled = true;
  btn.textContent = '☁️ 正在读取表格……';
  try {
    const games = await fetchSheetGames();
    applyRestored(mergeInto(progress, games), '表格', games.length);
  } catch (e) {
    if (e instanceof PasscodeError) askPasscode(true);
    else toast(navigator.onLine ? `恢复失败：${e.message}` : '没有网络，连上网再试试', null, 6000);
  } finally {
    btn.disabled = false;
    btn.textContent = '☁️ 从 Google 表格恢复进度';
  }
});

$('btn-export').addEventListener('click', () => {
  downloadBackup(progress);
  toast('备份文件已保存，可以发到微信或存到网盘里');
});
$('btn-import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const games = await readBackupFile(file);
    applyRestored(mergeInto(progress, games), '备份文件', games.length);
  } catch (err) {
    toast(err.message, null, 6000);
  }
});

// ---------------- Sync passcode ----------------

let passcodeSkipped = false;

function askPasscode(wrongBefore) {
  $('passcode-input').value = '';
  $('passcode-error').textContent = wrongBefore && getCode() ? '密码不对，再试一次' : '';
  $('passcode').classList.remove('hidden');
  setTimeout(() => $('passcode-input').focus(), 50);
}

async function submitPasscode() {
  const code = $('passcode-input').value.trim();
  if (!code) return;
  setCode(code);
  const btn = $('passcode-ok');
  btn.disabled = true;
  btn.textContent = '检查中…';
  try {
    await fetchSheetGames();
    $('passcode').classList.add('hidden');
    toast('密码正确，已经连上家里的表格 ☁️');
    await flush();
    pullFromSheet(true);
  } catch (e) {
    if (e instanceof PasscodeError) {
      $('passcode-error').textContent = '密码不对，再试一次';
      $('passcode-input').value = '';
    } else {
      $('passcode-error').textContent = navigator.onLine ? `出错了：${e.message}` : '没有网络，连上网再试';
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '确定';
  }
}

$('passcode-ok').addEventListener('click', submitPasscode);
$('passcode-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPasscode(); });
$('passcode-skip').addEventListener('click', () => {
  passcodeSkipped = true;
  $('passcode').classList.add('hidden');
});
$('btn-passcode').addEventListener('click', () => askPasscode(false));

// Several devices (e.g. iPad and iPhone) share one progress:
// on open and when returning to the app, merge in games from the sheet
let lastPull = 0;
let pulling = false;

async function pullFromSheet(force = false) {
  if (!syncEnabled() || !navigator.onLine || pulling) return;
  if (!force && Date.now() - lastPull < 60 * 1000) return;
  pulling = true;
  lastPull = Date.now();
  try {
    const games = await fetchSheetGames();
    flush();
    const before = progress.games.length;
    const merged = mergeInto(progress, games);
    const added = merged.games.length - before;
    if (added < 0 || merged.xp !== progress.xp) {
      // Duplicates counted earlier were removed: fix silently
      progress = merged;
      save(KEYS.progress, progress);
      if ($('home').classList.contains('active')) renderHome();
    }
    if (added <= 0) return;
    progress = merged;
    save(KEYS.progress, progress);
    if ($('home').classList.contains('active')) renderHome();
    if ($('progress').classList.contains('active')) renderProgress();
    if ($('settings').classList.contains('active')) renderSettings();
    toast(`已同步其他设备上的 ${added} 局记录 ☁️`);
  } catch (e) {
    // Passcode needed: ask once (not again this session after Skip); other errors fail quietly and retry later
    if (e instanceof PasscodeError && !passcodeSkipped) askPasscode(false);
  } finally {
    pulling = false;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pullFromSheet();
});
window.addEventListener('online', () => pullFromSheet(true));

// ---------------- Add to home screen (PWA) ----------------

let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  renderInstall();
});
window.addEventListener('appinstalled', () => {
  installEvent = null;
  renderInstall();
});

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

function renderInstall() {
  const card = $('install-card');
  if (isStandalone()) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let steps;
  if (ios) {
    steps = ['用 <b>Safari</b> 打开这个网页', '点屏幕下方的分享按钮（方框带向上箭头）', '往下找，点 <b>“添加到主屏幕”</b>', '点右上角 <b>“添加”</b>'];
  } else if (installEvent) {
    steps = ['点下面的按钮', '在弹出的框里点 <b>“安装”</b>'];
  } else {
    steps = ['用 <b>Chrome</b> 打开这个网页', '点右上角的 <b>⋮</b>', '点 <b>“添加到主屏幕”</b> 或 <b>“安装应用”</b>'];
  }
  $('install-steps').innerHTML = steps.map((t) => `<li>${t}</li>`).join('');
  $('btn-install').classList.toggle('hidden', !installEvent);
}

$('btn-install').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  renderInstall();
});

// ---------------- Confirm dialog ----------------

let confirmYes = null;
function askConfirm(text, onYes) {
  $('confirm-text').textContent = text;
  confirmYes = onYes;
  $('confirm').classList.remove('hidden');
}
$('confirm-no').addEventListener('click', () => $('confirm').classList.add('hidden'));
$('confirm-yes').addEventListener('click', () => {
  $('confirm').classList.add('hidden');
  if (confirmYes) confirmYes();
});

// ---------------- Buttons ----------------

document.querySelectorAll('.diff').forEach((b) => b.addEventListener('click', () => startGame(b.dataset.diff)));
$('btn-daily').addEventListener('click', () => {
  if (dailyDays(progress).has(dateKey())) {
    askConfirm('今日一题已经做完啦！要再来一局简单的吗？', () => newGame('easy'));
    return;
  }
  startGame(CONFIG.dailyDifficulty, true);
});
$('btn-continue').addEventListener('click', () => openGame());
$('btn-progress').addEventListener('click', () => show('progress'));
$('btn-settings').addEventListener('click', () => show('settings'));
document.querySelectorAll('.back-home').forEach((b) => b.addEventListener('click', () => show('home')));
$('btn-back').addEventListener('click', () => {
  if (game) saveGame();
  show('home');
});
$('tool-undo').addEventListener('click', undo);
$('tool-erase').addEventListener('click', erase);
$('tool-hint').addEventListener('click', hint);
$('tool-autonotes').addEventListener('click', autoNotes);
$('timer').addEventListener('click', () => {
  if (!game || game.done) return;
  saveGame();
  $('paused').classList.remove('hidden');
});
$('btn-resume').addEventListener('click', () => $('paused').classList.add('hidden'));
$('tool-notes').addEventListener('click', () => {
  noteMode = !noteMode;
  renderGame();
});
$('cele-home').addEventListener('click', () => {
  $('celebrate').classList.add('hidden');
  show('home');
});

// Keyboard support on computers
document.addEventListener('keydown', (e) => {
  if (!$('game').classList.contains('active') || !game) return;
  if (e.key >= '1' && e.key <= '9') input(Number(e.key));
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') erase();
  else if (e.key === 'n' || e.key === 'N') { noteMode = !noteMode; renderGame(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z') undo();
  else if (e.key.startsWith('Arrow')) {
    if (selected < 0) selected = 0;
    const r = rowOf(selected), c = colOf(selected);
    if (e.key === 'ArrowUp') selected = ((r + 8) % 9) * 9 + c;
    if (e.key === 'ArrowDown') selected = ((r + 1) % 9) * 9 + c;
    if (e.key === 'ArrowLeft') selected = r * 9 + ((c + 8) % 9);
    if (e.key === 'ArrowRight') selected = r * 9 + ((c + 1) % 9);
    e.preventDefault();
    renderGame();
  }
});

// ---------------- Startup ----------------

applySettings();
show('home');

pullFromSheet(true);

// Ask the browser not to evict our progress when storage is tight
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Offer a refresh when a new version is active (not mid-game)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (game && !game.done && $('game').classList.contains('active')) return;
    toast('数独有新版本了', { label: '刷新', onClick: () => location.reload() }, 0);
  });
}
