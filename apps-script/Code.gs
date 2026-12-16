/**
 * 奶妮数独 → Google Sheet sync endpoint
 * Paste into the sheet's Extensions → Apps Script and deploy as a web app.
 * Each finished game is POSTed here and appended as one row.
 */

const SHEET_NAME = '记录';
const MESSAGE_SHEET = '留言';
const HEADERS = ['日期', '完成时间', '难度', '每日一题', '用时', '用时（秒）', '提示次数', '填错次数', '经验', '连续天数', '累计局数', '等级', '玩家', 'ID'];
const DIFF_LABEL = { easy: '简单', medium: '中等', hard: '困难' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    if (!checkCode_(data.code)) return json_({ ok: false, error: 'passcode' });
    const sheet = getSheet_();

    // Skip records that were already written (retries)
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

// Opening the web app URL in a browser shows an OK message, to confirm the deployment.
// With ?action=export it returns all records so the app can sync and restore progress.
function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action !== 'export') {
    return ContentService.createTextOutput('奶妮数独同步接口正常 ✅');
  }
  if (!checkCode_(e.parameter.code)) return json_({ ok: false, error: 'passcode' });
  const sheet = getSheet_();
  const last = sheet.getLastRow();
  const games = [];
  if (last > 1) {
    const range = sheet.getRange(2, 1, last - 1, HEADERS.length);
    const rows = range.getValues();
    // Read times from the displayed text in the sheet's time zone, so a different script time zone can't shift them
    const shown = range.getDisplayValues();
    const diffKey = {};
    Object.keys(DIFF_LABEL).forEach(function (k) { diffKey[DIFF_LABEL[k]] = k; });
    rows.forEach(function (r, i) {
      if (r[12] === '测试') return;
      const finished = toDate_(shown[i][1], shown[i][0], i) || toDate_(r[1], r[0], i);
      if (!finished) return;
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
  return json_({ ok: true, games: games, messages: getMessages_() });
}

// The finish time may come back as a Date or as text (depends on the sheet locale); accept both
function toDate_(value, dateCell, rowIndex) {
  const d = asDate_(value);
  if (d) return d;
  // Fall back to noon on the date column, plus the row index in seconds to keep rows distinct
  const day = asDate_(dateCell);
  if (!day) return null;
  day.setHours(12, 0, rowIndex % 60, 0);
  return day;
}

// Interpret text times in the spreadsheet's own time zone
function mk_(y, mon, d, h, mi, sec) {
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  const text = y + '-' + p(mon) + '-' + p(d) + ' ' + p(h) + ':' + p(mi) + ':' + p(sec);
  if (typeof Utilities !== 'undefined') {
    return Utilities.parseDate(text, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  return new Date(y, mon - 1, d, h, mi, sec);
}

function asDate_(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (Object.prototype.toString.call(v) === '[object Date]' || typeof v.getTime === 'function') {
    return isNaN(v.getTime()) ? null : new Date(v.getTime());
  }
  const s = String(v).trim();
  // 12/16/2026 14:10:25 or 16/12/2026 14:10:25
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    let mon = Number(m[1]), day = Number(m[2]);
    if (mon > 12) { const t = mon; mon = day; day = t; }
    return mk_(Number(m[3]), mon, day, Number(m[4] || 12), Number(m[5] || 0), Number(m[6] || 0));
  }
  // 2026-12-16 or 2026-12-16 14:10:25
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    return mk_(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 12), Number(m[5] || 0), Number(m[6] || 0));
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// Sync passcode: add a PASSCODE script property under Project Settings → Script properties.
// No property means no check. 20 wrong attempts within 10 minutes lock it for 10 minutes.
function checkCode_(code) {
  const want = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!want) return true;
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('passcode_fails') || 0);
  if (fails >= 20) return false;
  if (String(code || '').trim() === String(want).trim()) return true;
  cache.put('passcode_fails', String(fails + 1), 600);
  return false;
}

// 留言 sheet: one message per row in column A; one is shown at random when mum wins
function getMessages_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(MESSAGE_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(MESSAGE_SHEET);
    sheet.getRange('A1').setValue('留言（从第 2 行开始，每行写一句，妈妈通关时会随机显示一句）').setFontWeight('bold');
    sheet.setColumnWidth(1, 520);
    sheet.setFrozenRows(1);
  }
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, 1).getDisplayValues()
    .map(function (r) { return String(r[0]).trim(); })
    .filter(function (s) { return s; });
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

// Run this from the Apps Script editor to check that writing to the sheet works
function testWrite() {
  doPost({ postData: { contents: JSON.stringify({
    id: 'test-' + Date.now(), date: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
    time: new Date().toISOString(), difficulty: 'easy', daily: true, seconds: 425, hints: 1, mistakes: 0,
    xp: 20, streak: 1, total: 1, level: 1, player: '测试',
    code: PropertiesService.getScriptProperties().getProperty('PASSCODE'),
  }) } });
}
