// 把每局通关记录同步到 Google Sheet（Apps Script 网页应用）。
// 先进队列，存在本机；有网时再发送，发不出去下次再试，不会丢。

import { CONFIG } from './config.js';

const QUEUE_KEY = 'sudoku.syncQueue';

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

let flushing = false;

export async function flush() {
  if (!syncEnabled() || flushing || !navigator.onLine) return;
  flushing = true;
  try {
    let q = loadQueue();
    while (q.length) {
      const item = q[0];
      // text/plain 不会触发跨域预检；Apps Script 用 id 去重，所以重发也不会多写一行
      await fetch(CONFIG.sheetUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(item),
      });
      q = loadQueue().filter((x) => x.id !== item.id);
      saveQueue(q);
    }
  } catch {
    // 断网或出错：留在队列里，下次再发
  } finally {
    flushing = false;
  }
}

window.addEventListener('online', () => flush());
