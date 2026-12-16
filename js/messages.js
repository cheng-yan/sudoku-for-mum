// 通关时显示的鼓励话。
// 家人在 Google 表格的“留言”工作表里写的话会优先显示；没有的时候用下面这些。

export const DEFAULT_MESSAGES = [
  '妈，又做完一局，真厉害！',
  '妈，你的脑子比我们都灵光！',
  '每天动动脑，妈越来越年轻啦！',
  '妈，这局做得太漂亮了，给你点个大大的赞！',
  '慢慢来也没关系，妈每天坚持就是最棒的！',
  '妈，你认真的样子最好看！',
  '又进步了一点点，我们都为你骄傲！',
  '妈，今天辛苦啦，做完数独记得喝口水歇一歇～',
  '数独高手非你莫属！',
  '妈，你比上个月又快了，真不简单！',
  '一格一格填满，就像日子一天天过得踏实，妈真好！',
  '妈，明天的每日一题也等着你哦！',
  '好记性、好眼力、好心情，妈全都有！',
  '妈，你坚持的样子给我们做了好榜样！',
  '今天也是元气满满的一天，妈加油！',
  '想你啦妈！看到你又通关，我们都很开心！',
  '妈，你说难的题你都做出来了，太牛了！',
  '一局完成！奖励自己一杯热茶吧～',
  '妈，下次见面咱们比一比谁更快！',
  '坚持就是胜利，妈是我们家的数独冠军！',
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

// 随机挑一句。家人写的话有的话，大多数时候用家人写的；尽量不和上一次重复。
export function pickMessage(rand = Math.random) {
  const family = familyMessages();
  const pool = family.length && rand() < 0.75 ? family : [...family, ...DEFAULT_MESSAGES];
  const last = localStorage.getItem(LAST_KEY);
  let msg = pool[Math.floor(rand() * pool.length)];
  if (pool.length > 1 && msg === last) msg = pool[(pool.indexOf(msg) + 1) % pool.length];
  localStorage.setItem(LAST_KEY, msg);
  return { text: msg, fromFamily: family.includes(msg) };
}
