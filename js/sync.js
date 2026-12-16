// 把每局通关记录同步到 Google Sheet（Apps Script 网页应用）。
// 先进队列，存在本机；发送后先留在队列里，等从表格读回来确认真的写进去了才删掉。
// 这样断网、密码不对的时候都不会丢记录。

import { CONFIG } from './config.js';

const QUEUE_KEY = 'sudoku.syncQueue';
const CODE_KEY = 'sudoku.syncCode';

function loadQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveQueue(q) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export function syncEnabled() {
  return /^https:\/\/script\.google\.com\//.test(CONFIG.sheetUrl || '');
}

export function pendingCount() {
  return loadQueue().length;
}

// 同步密码：在 Apps Script 的“脚本属性”里设置，每台设备输入一次就记住
export function getCode() {
  return localStorage.getItem(CODE_KEY) || '';
}

export function setCode(code) {
  if (code) localStorage.setItem(CODE_KEY, String(code).trim());
  else localStorage.removeItem(CODE_KEY);
}

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function enqueue(record, extra = {}) {
  if (!syncEnabled()) return;
  const q = loadQueue();
  q.push({ id: newId(), player: CONFIG.playerName, ...record, ...extra });
  saveQueue(q);
  flush();
}

// 表格里已经有的 ID，从队列里去掉
export function confirmSynced(ids) {
  const have = new Set(ids.filter(Boolean));
  saveQueue(loadQueue().filter((x) => !have.has(x.id)));
}

let flushing = false;

export async function flush() {
  if (!syncEnabled() || flushing || !navigator.onLine) return;
  flushing = true;
  try {
    for (const item of loadQueue()) {
      // text/plain 不会触发跨域预检；Apps Script 用 id 去重，所以重发也不会多写一行
      await fetch(CONFIG.sheetUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...item, code: getCode() }),
      });
    }
  } catch {
    // 断网或出错：留在队列里，下次再发
  } finally {
    flushing = false;
  }
}
