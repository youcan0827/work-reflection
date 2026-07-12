import fs from 'node:fs';
import path from 'node:path';
import { mondayOfWeek, previousBusinessDay } from './jdate.mjs';

export const LOG_DIR_NAME = '仕事弱点克服ログ';

function readIfExists(filePath) {
  try {
    if (fs.existsSync(filePath)) return fs.readFileSync(filePath, 'utf8');
    return null;
  } catch {
    return null;
  }
}

/**
 * weakness-index.md の弱点一覧テーブルをパースする。
 * 行例: | W001 | カテゴリ | 内容 | 5 | - | 2026-06-08 |
 */
export function parseWeaknessIndex(text) {
  const weaknesses = [];
  if (!text) return weaknesses;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').map((c) => c.trim());
    // cells[0] と末尾は空文字。cells[1] が ID 列
    if (!/^W\d+$/.test(cells[1] || '')) continue;
    const priority = Number.parseInt(cells[4], 10);
    const lastOccurred = /^\d{4}-\d{2}-\d{2}$/.test(cells[6] || '')
      ? cells[6]
      : null;
    weaknesses.push({
      id: cells[1],
      category: cells[2] || '',
      content: (cells[3] || '').replace(/\*\*/g, ''),
      priority: Number.isNaN(priority) ? 3 : priority,
      lastOccurred,
    });
  }
  return weaknesses;
}

/**
 * patterns/mistake-patterns.md をパースし、弱点IDごとの背景情報を返す。
 * セクション形式: ## W001 - タイトル / ### どんな場面で起きるか / ### 具体的なエピソード / ### 対策
 */
export function parsePatterns(text) {
  const patterns = {};
  if (!text) return patterns;
  const sections = text.split(/^## /m).slice(1);
  for (const section of sections) {
    const idMatch = /^(W\d+)/.exec(section.trim());
    if (!idMatch) continue;
    const id = idMatch[1];
    const sub = (name) => {
      const re = new RegExp(`### ${name}\\s*\\n([\\s\\S]*?)(?=\\n###\\s|\\n##\\s|$)`);
      const m = re.exec(section);
      if (!m) return [];
      return m[1]
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*]\s*/, '').trim())
        .filter(Boolean);
    };
    patterns[id] = {
      scenes: sub('どんな場面で起きるか'),
      episodes: sub('具体的なエピソード'),
      countermeasures: sub('対策'),
    };
  }
  return patterns;
}

/** 月間目標ファイル（YYYY-MM-goal.md）から目標の1行サマリを抜き出す */
export function parseMonthlyGoal(text) {
  if (!text) return null;
  const m = /\*\*目標\*\*[:：]\s*(.+)/.exec(text);
  if (m) return m[1].trim();
  // フォールバック: 最初の見出しの次の非空行
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return lines.length > 1 ? lines[1].replace(/^#+\s*/, '').trim() : null;
}

/** Markdown から「## 見出し」セクションの本文を取り出す */
export function extractSection(text, heading) {
  if (!text) return null;
  // m フラグは使わない（$ を文字列末尾のみにマッチさせるため）
  const re = new RegExp(
    `(?:^|\\n)##\\s*${heading}[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|$)`,
  );
  const m = re.exec(text);
  if (!m) return null;
  const body = m[1].trim();
  return body || null;
}

/** セクション本文から箇条書き・行を最大 n 行取り出す */
export function sectionLines(body, n = 5) {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*]\s*/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('|'))
    .slice(0, n);
}

/**
 * 週間目標ファイル（weekly/<その週の月曜日>.md）をパースする。
 * 存在しない場合は null。
 */
export function parseWeeklyFile(text) {
  if (!text) return null;
  const goalBody = extractSection(text, '今週の目標');
  const focusBody = extractSection(text, '今週の重点課題');
  const actionsBody = extractSection(text, '今週行うこと');
  const focusId = focusBody ? (/W\d+/.exec(focusBody) || [null])[0] : null;
  return {
    goals: sectionLines(goalBody, 5),
    focusId,
    focusText: sectionLines(focusBody, 3),
    actions: sectionLines(actionsBody, 8),
  };
}

/**
 * Vault から当日のメール生成に必要な情報をすべて読み込む。
 * ファイルが無い項目は null / 空配列（エラーにしない）。
 */
export function loadVault(vaultPath, dateIso) {
  const base = path.join(vaultPath, LOG_DIR_NAME);
  const result = {
    vaultExists: fs.existsSync(base),
    weaknesses: [],
    patterns: {},
    monthlyGoal: null,
    weekly: null,
    weeklyFileName: null,
    todayGoal: null,
    prevHandoff: [],
    prevDate: null,
  };
  if (!result.vaultExists) return result;

  result.weaknesses = parseWeaknessIndex(
    readIfExists(path.join(base, 'weakness-index.md')),
  );
  result.patterns = parsePatterns(
    readIfExists(path.join(base, 'patterns', 'mistake-patterns.md')),
  );

  const yearMonth = dateIso.slice(0, 7);
  result.monthlyGoal = parseMonthlyGoal(
    readIfExists(path.join(base, `${yearMonth}-goal.md`)),
  );

  const monday = mondayOfWeek(dateIso);
  result.weeklyFileName = path.join('weekly', `${monday}.md`);
  result.weekly = parseWeeklyFile(
    readIfExists(path.join(base, 'weekly', `${monday}.md`)),
  );

  const todayDaily = readIfExists(path.join(base, 'daily', `${dateIso}.md`));
  result.todayGoal = extractSection(todayDaily, '今日の目標');

  const prevDate = previousBusinessDay(dateIso);
  const prevDaily = readIfExists(path.join(base, 'daily', `${prevDate}.md`));
  const handoffBody = extractSection(prevDaily, '明日への引き継ぎ');
  result.prevHandoff = sectionLines(handoffBody, 3);
  result.prevDate = prevDate;

  return result;
}
