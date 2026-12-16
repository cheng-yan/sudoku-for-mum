// Syncs each finished game to the Google Sheet (Apps Script web app).
// Games are queued locally and stay queued after sending until a sheet export confirms them,
// so nothing is lost when offline or when the passcode is wrong.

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

// Sync passcode: set in the Apps Script properties; each device enters it once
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

// Drop queued games whose IDs are already in the sheet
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
      // text/plain avoids a CORS preflight; Apps Script dedupes by id, so resending is safe
      await fetch(CONFIG.sheetUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...item, code: getCode() }),
      });
    }
  } catch {
    // Offline or failed: keep it queued and retry later
  } finally {
    flushing = false;
  }
}
