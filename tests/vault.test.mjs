import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFixtureVault, cleanupVault } from './helpers.mjs';
import {
  loadVault,
  parseWeaknessIndex,
  parsePatterns,
  parseMonthlyGoal,
  extractSection,
} from '../scripts/lib/vault.mjs';

test('weakness-index のテーブルをパースできる', () => {
  const text = `| ID | カテゴリ | 内容 | 重要度(1-5) | 回数 | 最終発生日 |
|---|---|---|---|---|---|
| W001 | 確認 | 前提を確認せずに進める | 5 | - | 2026-07-09 |
| W002 | 思考 | 仮説を持たずに動く | 4 | 2 | - |`;
  const ws = parseWeaknessIndex(text);
  assert.equal(ws.length, 2);
  assert.deepEqual(ws[0], {
    id: 'W001',
    category: '確認',
    content: '前提を確認せずに進める',
    priority: 5,
    lastOccurred: '2026-07-09',
  });
  assert.equal(ws[1].lastOccurred, null);
});

test('mistake-patterns から背景・対策をパースできる', () => {
  const text = `# ミスパターン詳細

## W001 - 前提確認

### どんな場面で起きるか
- 期限が迫っているとき

### 具体的なエピソード
- 手戻りが発生した

### 対策
- 着手前に確認する
`;
  const p = parsePatterns(text);
  assert.deepEqual(p.W001.scenes, ['期限が迫っているとき']);
  assert.deepEqual(p.W001.episodes, ['手戻りが発生した']);
  assert.deepEqual(p.W001.countermeasures, ['着手前に確認する']);
});

test('月間目標の1行サマリを取り出せる', () => {
  assert.equal(
    parseMonthlyGoal('# 7月目標\n\n**目標**: FBを吸収する\n'),
    'FBを吸収する',
  );
  assert.equal(parseMonthlyGoal(null), null);
});

test('セクション抽出: 存在しない見出しは null', () => {
  const text = '# x\n\n## 今日の目標\nリスト10件\n\n## 別の見出し\nzzz';
  assert.equal(extractSection(text, '今日の目標'), 'リスト10件');
  assert.equal(extractSection(text, '存在しない'), null);
});

test('loadVault: ファイル不足でもエラーにならない', () => {
  const vaultPath = makeFixtureVault({
    withIndex: false,
    withPatterns: false,
  });
  try {
    const v = loadVault(vaultPath, '2026-07-14');
    assert.equal(v.vaultExists, true);
    assert.deepEqual(v.weaknesses, []);
    assert.equal(v.todayGoal, null);
    assert.equal(v.weekly, null);
  } finally {
    cleanupVault(vaultPath);
  }
});

test('loadVault: Vault が存在しない場合も例外を投げない', () => {
  const v = loadVault('C:/存在しないパス/xyz', '2026-07-14');
  assert.equal(v.vaultExists, false);
  assert.deepEqual(v.weaknesses, []);
});

test('loadVault: 週間目標・今日の目標・前日引き継ぎを読める', () => {
  const vaultPath = makeFixtureVault({
    withWeekly: true,
    withTodayGoal: true,
    withPrevHandoff: true,
  });
  try {
    const v = loadVault(vaultPath, '2026-07-14'); // 火曜日
    assert.equal(v.weekly.focusId, 'W001');
    assert.ok(v.weekly.goals[0].includes('3回実践'));
    assert.ok(v.todayGoal.includes('入札リスト10件'));
    assert.equal(v.prevDate, '2026-07-13');
    assert.equal(v.prevHandoff.length, 2);
    assert.equal(v.monthlyGoal, 'FBを取りこぼさず吸収し、できることを増やす');
  } finally {
    cleanupVault(vaultPath);
  }
});
