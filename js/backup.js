// Progress backup: restore from the Google Sheet, or save / load a backup file

import { CONFIG } from './config.js';
import { rebuildProgress } from './progress.js';
import { syncEnabled, getCode, confirmSynced } from './sync.js';
import { saveFamilyMessages } from './messages.js';

// Merge both sides (each game counted once) and rebuild progress.
// Incoming records go first: they carry IDs and are the shared copy.
export function mergeInto(progress, games) {
  return rebuildProgress([...games, ...progress.games]);
}

export class PasscodeError extends Error {
  constructor() {
    super('同步密码不对');
    this.name = 'PasscodeError';
  }
}

// Read all records back from the sheet, plus the family's encouragement messages
export async function fetchSheetGames() {
  if (!syncEnabled()) throw new Error('还没有连接 Google 表格');
  const code = encodeURIComponent(getCode());
  const res = await fetch(`${CONFIG.sheetUrl}?action=export&code=${code}&t=${Date.now()}`);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('表格接口是旧版本，请先按说明更新 Apps Script');
  }
  if (data.error === 'passcode') throw new PasscodeError();
  if (!data.ok || !Array.isArray(data.games)) throw new Error(data.error || '表格返回的数据不对');
  confirmSynced(data.games.map((g) => g.id));
  if (Array.isArray(data.messages)) saveFamilyMessages(data.messages);
  return data.games;
}

export function downloadBackup(progress) {
  const data = {
    app: 'naini-sudoku',
    version: 1,
    exported: new Date().toISOString(),
    games: progress.games,
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  a.href = url;
  a.download = `naini-sudoku-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readBackupFile(file) {
  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('这不是数独的备份文件');
  }
  if (data?.app !== 'naini-sudoku' || !Array.isArray(data.games)) throw new Error('这不是数独的备份文件');
  return data.games;
}
