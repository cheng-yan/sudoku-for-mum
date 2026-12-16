// Encouragement shown when a game is won.
// Messages the family writes in the sheet's 留言 tab come first; these are the defaults.

export const DEFAULT_MESSAGES = [
  '奶妮，又做完一局，真厉害！',
  '奶妮，你的脑子比我们都灵光！',
  '每天动动脑，奶妮越来越年轻啦！',
  '奶妮，这局做得太漂亮了，给你点个大大的赞！',
  '慢慢来也没关系，奶妮每天坚持就是最棒的！',
  '奶妮，你认真的样子最好看！',
  '又进步了一点点，我们都为你骄傲！',
  '奶妮，今天辛苦啦，做完数独记得喝口水歇一歇～',
  '数独高手非你莫属！',
  '奶妮，你比上个月又快了，真不简单！',
  '一格一格填满，就像日子一天天过得踏实，奶妮真好！',
  '奶妮，明天的每日一题也等着你哦！',
  '好记性、好眼力、好心情，奶妮全都有！',
  '奶妮，你坚持的样子给我们做了好榜样！',
  '今天也是元气满满的一天，奶妮加油！',
  '想你啦奶妮！看到你又通关，我们都很开心！',
  '奶妮，你说难的题你都做出来了，太牛了！',
  '一局完成！奖励自己一杯热茶吧～',
  '奶妮，下次见面咱们比一比谁更快！',
  '坚持就是胜利，奶妮是我们家的数独冠军！',
];

const KEY = 'sudoku.familyMessages';

export function saveFamilyMessages(list) {
  if (!Array.isArray(list)) return;
  const clean = list.map((s) => String(s).trim()).filter(Boolean).slice(0, 200);
  localStorage.setItem(KEY, JSON.stringify(clean));
}

export function familyMessages() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

const LAST_KEY = 'sudoku.lastMessage';

// Pick one at random, mostly from the family's messages when there are any, avoiding an immediate repeat.
export function pickMessage(rand = Math.random) {
  const family = familyMessages();
  const pool = family.length && rand() < 0.75 ? family : [...family, ...DEFAULT_MESSAGES];
  const last = localStorage.getItem(LAST_KEY);
  let msg = pool[Math.floor(rand() * pool.length)];
  if (pool.length > 1 && msg === last) msg = pool[(pool.indexOf(msg) + 1) % pool.length];
  localStorage.setItem(LAST_KEY, msg);
  return { text: msg, fromFamily: family.includes(msg) };
}
