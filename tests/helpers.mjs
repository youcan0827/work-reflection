import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * テスト用のダミー Vault を一時ディレクトリに作成する。
 * 実在の個人情報は含めない。
 */
export function makeFixtureVault({
  withIndex = true,
  withPatterns = true,
  withWeekly = false,
  withTodayGoal = false,
  withPrevHandoff = false,
  weaknessCount = 4,
} = {}) {
  const vaultPath = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-test-vault-'));
  const base = path.join(vaultPath, '仕事弱点克服ログ');
  fs.mkdirSync(path.join(base, 'daily'), { recursive: true });
  fs.mkdirSync(path.join(base, 'patterns'), { recursive: true });
  fs.mkdirSync(path.join(base, 'weekly'), { recursive: true });

  if (withIndex) {
    const rows = [
      '| W001 | 確認 | 前提を確認せずに進める | 5 | - | 2026-07-09 |',
      '| W002 | 思考 | 仮説を持たずに動く | 5 | - | 2026-06-19 |',
      '| W003 | 共有 | 途中共有が遅れる | 4 | - | 2026-07-07 |',
      '| W004 | 品質 | AI出力をそのまま使う | 3 | - | 2026-05-23 |',
    ].slice(0, weaknessCount);
    fs.writeFileSync(
      path.join(base, 'weakness-index.md'),
      `# 仕事弱点マスター

## 弱点一覧

| ID | カテゴリ | 内容 | 重要度(1-5) | 直近30日の発生回数 | 最終発生日 |
|---|---|---|---|---|---|
${rows.join('\n')}
`,
      'utf8',
    );
  }

  if (withPatterns) {
    fs.writeFileSync(
      path.join(base, 'patterns', 'mistake-patterns.md'),
      `# ミスパターン詳細

## W001 - 前提を確認せずに進める

**カテゴリ**: 確認
**重要度**: 5

### どんな場面で起きるか
- 期限が迫っているとき
- 依頼があいまいなとき

### 具体的なエピソード
- 調査タスクで目的を確認せず進め、手戻りが発生した

### 対策
- 着手前に「この理解で合っていますか？」と確認を入れる
`,
      'utf8',
    );
  }

  fs.writeFileSync(
    path.join(base, '2026-07-goal.md'),
    `# 7月目標

**目標**: FBを取りこぼさず吸収し、できることを増やす
`,
    'utf8',
  );

  if (withWeekly) {
    // 2026-07-13 は月曜日
    fs.writeFileSync(
      path.join(base, 'weekly', '2026-07-13.md'),
      `# 週間目標 2026-07-13の週

## 今週の目標
- 依頼前に前提を渡す型を3回実践する

## 今週の重点課題
- W001

## 今週行うこと
- 依頼メッセージを送る前に前提・見てほしい点をセットで書く
- 金曜に実践回数を数える
`,
      'utf8',
    );
  }

  if (withTodayGoal) {
    fs.writeFileSync(
      path.join(base, 'daily', '2026-07-14.md'),
      `# 振り返り 2026-07-14

## 今日の目標
入札リスト10件を区間共有つきで作成する
`,
      'utf8',
    );
  }

  if (withPrevHandoff) {
    fs.writeFileSync(
      path.join(base, 'daily', '2026-07-13.md'),
      `# 振り返り 2026-07-13

## 明日への引き継ぎ
- 依頼前に前提を渡す（W001）
- 量目標と目的の両立を意識する
`,
      'utf8',
    );
  }

  return vaultPath;
}

export function cleanupVault(vaultPath) {
  fs.rmSync(vaultPath, { recursive: true, force: true });
}
