import fs from 'node:fs';
import path from 'node:path';

/**
 * 送信履歴（重複送信防止＋重点課題ローテーション用）。
 * logs/send-history.json に保存する。形式:
 * { "sends": { "2026-07-13": { "sentAt": ISO8601, "subject": "...", "featuredId": "W006" } } }
 */
export function historyPath(logDir) {
  return path.join(logDir, 'send-history.json');
}

export function loadHistory(logDir) {
  const p = historyPath(logDir);
  try {
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (data && typeof data === 'object' && data.sends) return data;
    }
  } catch (e) {
    // 壊れた履歴ファイルは無視して新規作成する（送信自体は止めない）
    console.warn(`警告: 送信履歴の読み込みに失敗しました（${e.message}）。新規に作成します。`);
  }
  return { sends: {} };
}

export function alreadySent(history, dateIso) {
  return Boolean(history.sends && history.sends[dateIso]);
}

export function recordSend(history, dateIso, { subject, featuredId, sentAt }) {
  history.sends[dateIso] = {
    sentAt: sentAt || new Date().toISOString(),
    subject,
    featuredId: featuredId || null,
  };
  return history;
}

export function saveHistory(logDir, history) {
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(historyPath(logDir), JSON.stringify(history, null, 2), 'utf8');
}
