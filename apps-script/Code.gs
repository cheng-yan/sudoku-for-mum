/**
 * 奶妮数独 → Google 表格
 * 把这段代码贴到表格的“扩展程序 → Apps Script”里，部署成“网页应用”。
 * 每完成一局，app 会发来一条记录，这里写成表格的一行。
 */

const SHEET_NAME = '记录';
const HEADERS = ['日期', '完成时间', '难度', '每日一题', '用时', '用时（秒）', '提示次数', '填错次数', '经验', '连续天数', '累计局数', '等级', '玩家', 'ID'];
const DIFF_LABEL = { easy: '简单', medium: '中等', hard: '困难' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    const sheet = getSheet_();

    // 同一条记录重发时不重复写
    const last = sheet.getLastRow();
    if (data.id && last > 1) {
      const from = Math.max(2, last - 300);
      const ids = sheet.getRange(from, HEADERS.length, last - from + 1, 1).getValues().flat();
      if (ids.indexOf(data.id) !== -1) return json_({ ok: true, duplicate: true });
    }

    const finished = data.time ? new Date(data.time) : new Date();
    sheet.appendRow([
      data.date || '',
      finished,
      DIFF_LABEL[data.difficulty] || data.difficulty || '',
      data.daily ? '是' : '',
      formatSeconds_(data.seconds),
      Number(data.seconds) || 0,
      Number(data.hints) || 0,
      Number(data.mistakes) || 0,
      Number(data.xp) || 0,
      Number(data.streak) || 0,
      Number(data.total) || 0,
      Number(data.level) || 0,
      String(data.player || '').slice(0, 40),
      String(data.id || '').slice(0, 64),
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// 用浏览器打开网页应用网址时显示“正常”，方便确认部署成功。
// 加上 ?action=export 时，把全部记录发回给 app，用来换手机后恢复进度。
function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action !== 'export') {
    return ContentService.createTextOutput('奶妮数独同步接口正常 ✅');
  }
  const sheet = getSheet_();
  const last = sheet.getLastRow();
  const games = [];
  if (last > 1) {
    const rows = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    const diffKey = {};
    Object.keys(DIFF_LABEL).forEach(function (k) { diffKey[DIFF_LABEL[k]] = k; });
    rows.forEach(function (r) {
      const finished = r[1];
      if (!(finished instanceof Date) || isNaN(finished.getTime())) return;
      if (r[12] === '测试') return;
      games.push({
        time: finished.toISOString(),
        difficulty: diffKey[r[2]] || r[2],
        daily: r[3] === '是',
        seconds: Number(r[5]) || 0,
        hints: Number(r[6]) || 0,
        mistakes: Number(r[7]) || 0,
        id: String(r[13] || ''),
      });
    });
  }
  return json_({ ok: true, games: games });
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.getRange('B:B').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  return sheet;
}

function formatSeconds_(sec) {
  sec = Number(sec) || 0;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 在 Apps Script 编辑器里选这个函数点“运行”，可以先测一下能不能写进表格
function testWrite() {
  doPost({ postData: { contents: JSON.stringify({
    id: 'test-' + Date.now(), date: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
    time: new Date().toISOString(), difficulty: 'easy', daily: true, seconds: 425, hints: 1, mistakes: 0,
    xp: 20, streak: 1, total: 1, level: 1, player: '测试',
  }) } });
}
