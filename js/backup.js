// 进度备份：从 Google 表格恢复，或者保存 / 读取备份文件

import { CONFIG } from './config.js';
import { rebuildProgress } from './progress.js';
import { syncEnabled, getCode, confirmSynced } from './sync.js';
import { saveFamilyMessages } from './messages.js';

// 把两边的记录合在一起（同一局只算一次），再重算进度。
// 表格 / 备份文件里的放前面，它们带 ID，也是大家共用的那份。
export function mergeInto(progress, games) {
  return rebuildProgress([...games, ...progress.games]);
}

export class PasscodeError extends Error {
  constructor() {
    super('同步密码不对');
    this.name = 'PasscodeError';
  }
}

// 从表格读回全部记录，顺便读家人写的鼓励留言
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
