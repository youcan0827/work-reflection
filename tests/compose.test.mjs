import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFixtureVault, cleanupVault } from './helpers.mjs';
import { dateInfo } from '../scripts/lib/jdate.mjs';
import { loadVault } from '../scripts/lib/vault.mjs';
import { selectFocus } from '../scripts/lib/select.mjs';
import { composeEmail, buildSubject } from '../scripts/lib/compose.mjs';

function build(dateIso, vaultOptions = {}) {
  const vaultPath = makeFixtureVault(vaultOptions);
  try {
    const info = dateInfo(dateIso);
    const vault = loadVault(vaultPath, dateIso);
    const selection = selectFocus({
      weaknesses: vault.weaknesses,
      weeklyFocusId: vault.weekly ? vault.weekly.focusId : null,
      sends: {},
      dateIso,
    });
    return composeEmail({ dateInfo: info, vault, selection });
  } finally {
    cleanupVault(vaultPath);
  }
}

const titles = (email) => email.sections.map((s) => s.title);

// ---- 件名 ----

test('件名: 通常日・月曜日・金曜日で切り替わる', () => {
  assert.equal(
    buildSubject(dateInfo('2026-07-14')),
    '【朝のリフレクション】今日意識すること｜2026年7月14日（火）',
  );
  assert.equal(
    buildSubject(dateInfo('2026-07-13')),
    '【週初めのリフレクション】今週の目標と今日の実践｜2026年7月13日（月）',
  );
  assert.equal(
    buildSubject(dateInfo('2026-07-17')),
    '【朝のリフレクション】今日の実践と今週の振り返り｜2026年7月17日（金）',
  );
});

// ---- 通常日 ----

test('通常日: 月曜・金曜専用セクションが表示されない', () => {
  const email = build('2026-07-14');
  const t = titles(email);
  assert.ok(!t.includes('今週の目標'));
  assert.ok(!t.includes('今週行うこと'));
  assert.ok(!t.includes('今週の振り返り'));
  assert.ok(t.includes('今日の日付'));
  assert.ok(t.includes('今日特に意識する課題'));
  assert.ok(t.includes('今日の問い'));
});

test('通常日: 重点課題は1件だけ表示される', () => {
  const email = build('2026-07-14');
  const focus = email.sections.find((s) => s.title === '今日特に意識する課題');
  assert.equal(focus.lines.length, 1);
  assert.match(focus.lines[0], /^\[W\d+\]/);
});

test('継続課題は最大3件', () => {
  const email = build('2026-07-14');
  const cont = email.sections.find((s) => s.title === '継続して意識する課題');
  assert.ok(cont.lines.length <= 3);
});

test('返信を促す案内は本文全体で1回だけ・最後のセクションにある', () => {
  for (const d of ['2026-07-13', '2026-07-14', '2026-07-17']) {
    const email = build(d, { withWeekly: d !== '2026-07-14' });
    const count = (email.text.match(/このメールに返信して/g) || []).length;
    assert.equal(count, 1, `${d} の返信案内が1回ではない`);
    const last = email.sections[email.sections.length - 1];
    assert.equal(last.title, '今日の実践宣言');
  }
});

test('今日の問いは2〜3件表示される', () => {
  const email = build('2026-07-14');
  assert.ok(email.meta.questions.length >= 2 && email.meta.questions.length <= 3);
});

// ---- 月曜日 ----

test('月曜日: 週間セクションが本文上部に表示される', () => {
  const email = build('2026-07-13', { withWeekly: true });
  const t = titles(email);
  assert.ok(t.includes('今週の目標'));
  assert.ok(t.includes('今週の重点課題'));
  assert.ok(t.includes('今週行うこと'));
  // 通常日の内容も表示される
  assert.ok(t.includes('今日の目標'));
  assert.ok(t.includes('今日特に意識する課題'));
  // 週間ブロックが「今日の目標」より上にある
  assert.ok(t.indexOf('今週の目標') < t.indexOf('今日の目標'));
  // 週間重点課題(W001)が反映される
  assert.equal(email.meta.featuredId, 'W001');
});

test('月曜日: 週間目標が未登録なら問いを表示し、目標を勝手に確定しない', () => {
  const email = build('2026-07-13', { withWeekly: false });
  const sec = email.sections.find((s) => s.title === '今週の目標');
  assert.ok(sec.lines[0].includes('登録されていません'));
  assert.ok(sec.lines.some((l) => l.includes('今週、何ができるようになっていたいか')));
});

// ---- 金曜日 ----

test('金曜日: 週間振り返りが表示され、問いは3件に絞られる', () => {
  const email = build('2026-07-17');
  const sec = email.sections.find((s) => s.title === '今週の振り返り');
  assert.ok(sec);
  const questionLines = sec.lines.filter((l) => l.startsWith('・'));
  assert.equal(questionLines.length, 3);
  assert.ok(sec.lines.some((l) => l.includes('業務終了前に')));
  // 振り返りは実践宣言より前
  const t = titles(email);
  assert.ok(t.indexOf('今週の振り返り') < t.indexOf('今日の実践宣言'));
});

// ---- データ不足 ----

test('今日の目標がない場合は問いを表示し、目標を勝手に確定しない', () => {
  const email = build('2026-07-14', { withTodayGoal: false });
  const sec = email.sections.find((s) => s.title === '今日の目標');
  assert.ok(sec.lines[0].includes('登録されていません'));
  assert.equal(email.meta.todayGoalSource, null);
});

test('今日の目標が登録されていれば表示される', () => {
  const email = build('2026-07-14', { withTodayGoal: true });
  const sec = email.sections.find((s) => s.title === '今日の目標');
  assert.ok(sec.lines[0].includes('入札リスト10件'));
  assert.equal(email.meta.todayGoalSource, 'daily/2026-07-14.md');
});

test('背景の記録がない場合はセクション自体を表示しない（推測で作らない）', () => {
  const email = build('2026-07-14', { withPatterns: false });
  assert.ok(!titles(email).includes('課題が生まれた背景'));
});

test('背景の記録がある場合は1〜3行で表示される', () => {
  // W001 を週間重点にして背景データがある課題を確実に選ぶ
  const email = build('2026-07-14', { withPatterns: true, withWeekly: true });
  const sec = email.sections.find((s) => s.title === '課題が生まれた背景');
  assert.ok(sec);
  assert.ok(sec.lines.length >= 1 && sec.lines.length <= 3);
});

test('課題が1件しかなくてもエラーにならない', () => {
  const email = build('2026-07-14', { weaknessCount: 1 });
  assert.ok(!titles(email).includes('継続して意識する課題'));
  assert.equal(email.meta.featuredId, 'W001');
});

test('データが完全に空の場合は案内を表示する', () => {
  const email = build('2026-07-14', { withIndex: false, withPatterns: false });
  assert.equal(email.meta.empty, true);
  assert.ok(email.text.includes('work-reflection start'));
  // 返信案内は1回
  assert.equal((email.text.match(/このメールに返信して/g) || []).length, 1);
});

// ---- 火〜木の引き継ぎ ----

test('火曜日: 前営業日の引き継ぎが表示される', () => {
  const email = build('2026-07-14', { withPrevHandoff: true });
  const sec = email.sections.find((s) => s.title.includes('引き継ぎ'));
  assert.ok(sec);
  assert.ok(sec.title.includes('2026-07-13'));
});

test('月曜日: 引き継ぎセクションは表示されない', () => {
  const email = build('2026-07-13', { withPrevHandoff: true });
  assert.ok(!titles(email).some((t) => t.includes('引き継ぎ')));
});

// ---- HTML ----

test('HTML にすべてのセクション見出しが含まれる', () => {
  const email = build('2026-07-14');
  for (const s of email.sections) {
    assert.ok(email.html.includes(`■ ${s.title}`));
  }
});
