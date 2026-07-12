import { dayOfYear } from './jdate.mjs';

// 今日の目標が未登録のときに表示する問い（目標をAIが勝手に確定しない）
const DAILY_GOAL_QUESTIONS = [
  '今日、何を達成できれば良い1日と言えるか？',
  '今日の最重要成果は何か？',
  '今日、必ず終わらせるべきことは何か？',
];

// 週間目標が未登録のときに表示する問い
const WEEKLY_GOAL_QUESTIONS = [
  '今週、何ができるようになっていたいか？',
  '今週、どの課題を改善するか？',
  '金曜日に何が変わっていれば、成長したと言えるか？',
  '今週、何回実践すれば改善したと言えるか？',
];

// 週間目標が抽象的な場合に具体化を促す問い（AIが詳細を確定しない）
const WEEKLY_ACTION_QUESTIONS = [
  '今週実践する行動は何か？どの場面で実践するか？',
  '目標とする実践回数は何回か？',
  '金曜日に何を確認できれば達成と言えるか？途中確認はいつ行うか？',
];

// 今日の問いのローテーション用バンク
const QUESTION_BANK = [
  'この仕事の目的は何か？',
  '相手は何を判断するために、この成果物を必要としているか？',
  'どこまでできれば完了なのか？',
  '着手前の自分の仮説は何か？',
  '今の時点で不足している判断材料は何か？',
  '途中で誰に、何を共有する必要があるか？',
  'このタスクで失敗するとしたら、何が原因か？',
];

// 毎日必ず入れる実践判断の問い
const PRACTICE_JUDGE_QUESTION =
  '今日の重点課題を実践できたか、何をもって判断するか？';

// 金曜日の週間振り返り（3問に絞る）
const FRIDAY_REVIEW_QUESTIONS = [
  '今週、重点課題を何回実践したか？',
  '実践によって、行動や成果にどのような変化があったか？',
  'どの課題を来週の重点課題にするか？',
];

const FRIDAY_REVIEW_NOTICE =
  '今日の業務終了前に、今週の実践回数・変化・来週の改善点を記録してください。';

const REPLY_PROMPT_NORMAL = '今日、重点課題をどのタスク・場面で実践しますか？';
const REPLY_PROMPT_MONDAY =
  '今週の重点課題を、今日のどのタスクで最初に実践しますか？';
const REPLY_INSTRUCTION =
  'このメールに返信して、今日実践する場面を一言で宣言してください。';

/** 日替わりで問いを2件選ぶ（日付から決定的に選ぶので再実行しても同じ） */
export function pickDailyQuestions(dateIso) {
  const n = QUESTION_BANK.length;
  const base = dayOfYear(dateIso);
  const first = base % n;
  const second = (base + 3) % n;
  const picks = [QUESTION_BANK[first]];
  if (second !== first) picks.push(QUESTION_BANK[second]);
  picks.push(PRACTICE_JUDGE_QUESTION);
  return picks;
}

export function buildSubject(dateInfo) {
  if (dateInfo.isMonday) {
    return `【週初めのリフレクション】今週の目標と今日の実践｜${dateInfo.labelJa}`;
  }
  if (dateInfo.isFriday) {
    return `【朝のリフレクション】今日の実践と今週の振り返り｜${dateInfo.labelJa}`;
  }
  return `【朝のリフレクション】今日意識すること｜${dateInfo.labelJa}`;
}

/** 課題が生まれた背景を patterns から1〜3行で組み立てる（記録がなければ null。推測で作らない） */
export function buildBackground(featured, patterns) {
  if (!featured) return null;
  const p = patterns[featured.id];
  if (!p) return null;
  const lines = [];
  if (p.episodes.length > 0) lines.push(p.episodes[0]);
  if (p.scenes.length > 0) lines.push(`起きやすい場面: ${p.scenes.slice(0, 2).join('、')}`);
  return lines.length > 0 ? lines.slice(0, 3) : null;
}

/**
 * メール本文を組み立てる。
 * 戻り値: { subject, sections, html, text, meta }
 * sections は [{ title, lines, note }] の配列（テスト・dry-run 表示用の構造データ）。
 */
export function composeEmail({ dateInfo, vault, selection }) {
  const subject = buildSubject(dateInfo);
  const sections = [];
  const meta = {
    date: dateInfo.iso,
    weekday: dateInfo.weekdayJa,
    dayType: dateInfo.isMonday ? 'monday' : dateInfo.isFriday ? 'friday' : 'normal',
    todayGoalSource: null,
    weeklyGoalSource: null,
    featuredId: selection.featured ? selection.featured.id : null,
    continuingIds: selection.continuing.map((w) => w.id),
    questions: [],
  };

  // ■ 今日の日付
  sections.push({ title: '今日の日付', lines: [dateInfo.labelJa] });

  // データが完全に空の場合の案内
  if (!vault.vaultExists || vault.weaknesses.length === 0) {
    sections.push({
      title: 'データが見つかりません',
      lines: [
        '課題データ（weakness-index.md）がまだ登録されていません。',
        'Claude Code で「work-reflection start」を実行すると初期設定が始まります。',
        '課題を登録すると、翌朝からこのメールに今日の重点課題が表示されます。',
      ],
    });
    sections.push({
      title: '今日の実践宣言',
      lines: [
        REPLY_PROMPT_NORMAL,
        REPLY_INSTRUCTION,
      ],
    });
    meta.empty = true;
    return finalize(subject, sections, meta, dateInfo);
  }

  // ■ 月曜日: 週間ブロック（本文上部）
  if (dateInfo.isMonday) {
    if (vault.weekly && vault.weekly.goals.length > 0) {
      sections.push({ title: '今週の目標', lines: vault.weekly.goals });
      meta.weeklyGoalSource = vault.weeklyFileName;
    } else {
      const lines = [
        '今週の目標はまだ登録されていません。次の問いで決めましょう。',
        ...WEEKLY_GOAL_QUESTIONS.map((q) => `・${q}`),
      ];
      if (vault.monthlyGoal) {
        lines.push(`（参考）今月の目標: ${vault.monthlyGoal}`);
      }
      sections.push({ title: '今週の目標', lines });
      meta.weeklyGoalSource = null;
    }

    const weeklyFocus =
      vault.weekly && vault.weekly.focusId && selection.featured &&
      vault.weekly.focusId === selection.featured.id
        ? selection.featured
        : selection.featured;
    if (weeklyFocus) {
      sections.push({
        title: '今週の重点課題',
        lines: [
          `[${weeklyFocus.id}] ${weeklyFocus.content}（重要度${weeklyFocus.priority}）`,
        ],
      });
    }

    if (vault.weekly && vault.weekly.actions.length > 0) {
      sections.push({ title: '今週行うこと', lines: vault.weekly.actions });
    } else {
      sections.push({
        title: '今週行うこと',
        lines: [
          '今週の行動はまだ具体化されていません。次の問いで決めましょう。',
          ...WEEKLY_ACTION_QUESTIONS.map((q) => `・${q}`),
        ],
      });
    }
  }

  // ■ 今日の目標
  if (vault.todayGoal) {
    sections.push({ title: '今日の目標', lines: [vault.todayGoal] });
    meta.todayGoalSource = `daily/${dateInfo.iso}.md`;
  } else {
    sections.push({
      title: '今日の目標',
      lines: [
        '今日の目標はまだ登録されていません。次の問いで決めましょう。',
        ...DAILY_GOAL_QUESTIONS.map((q) => `・${q}`),
      ],
    });
  }

  // ■ 今日特に意識する課題（1件のみ）
  const featured = selection.featured;
  sections.push({
    title: '今日特に意識する課題',
    lines: [
      `[${featured.id}] ${featured.content}（${featured.category}／重要度${featured.priority}）`,
    ],
  });

  // ■ 課題が生まれた背景（記録がある場合のみ）
  const background = buildBackground(featured, vault.patterns);
  if (background) {
    sections.push({ title: '課題が生まれた背景', lines: background });
  }

  // ■ 継続して意識する課題（最大3件）
  if (selection.continuing.length > 0) {
    sections.push({
      title: '継続して意識する課題',
      lines: selection.continuing.map(
        (w) => `[${w.id}] ${w.content}（重要度${w.priority}）`,
      ),
    });
  }

  // ■ 火〜木: 前営業日からの引き継ぎ（記録がある場合のみ・短く）
  if (
    !dateInfo.isMonday &&
    !dateInfo.isFriday &&
    vault.prevHandoff.length > 0
  ) {
    sections.push({
      title: `前回（${vault.prevDate}）からの引き継ぎ`,
      lines: vault.prevHandoff,
    });
  }

  // ■ 今日の問い（対策の型があれば1行添える）
  const questions = pickDailyQuestions(dateInfo.iso);
  meta.questions = questions;
  const questionLines = questions.map((q) => `・${q}`);
  const pattern = vault.patterns[featured.id];
  if (pattern && pattern.countermeasures.length > 0) {
    questionLines.push(
      `（${featured.id}の対策の型）${pattern.countermeasures[0]}`,
    );
  }
  sections.push({ title: '今日の問い', lines: questionLines });

  // ■ 金曜日: 週間振り返り（本文下部・実践宣言の前）
  if (dateInfo.isFriday) {
    sections.push({
      title: '今週の振り返り',
      lines: [
        ...FRIDAY_REVIEW_QUESTIONS.map((q) => `・${q}`),
        FRIDAY_REVIEW_NOTICE,
      ],
    });
  }

  // ■ 今日の実践宣言（返信を促す問いは必ず1つだけ）
  sections.push({
    title: '今日の実践宣言',
    lines: [
      dateInfo.isMonday ? REPLY_PROMPT_MONDAY : REPLY_PROMPT_NORMAL,
      REPLY_INSTRUCTION,
    ],
  });

  return finalize(subject, sections, meta, dateInfo);
}

function escapeHtml(s) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function finalize(subject, sections, meta, dateInfo) {
  // プレーンテキスト版（dry-run 表示にも使用）
  const text = sections
    .map((sec) => `■ ${sec.title}\n${sec.lines.join('\n')}`)
    .join('\n\n');

  // Outlook で崩れにくいシンプルな HTML（インラインスタイルのみ・装飾控えめ）
  const htmlSections = sections
    .map((sec) => {
      const body = sec.lines
        .map((l) => `<p style="margin:2px 0 2px 12px;">${escapeHtml(l)}</p>`)
        .join('\n');
      return `<p style="margin:18px 0 6px 0; font-weight:bold; border-left:4px solid #2b6cb0; padding-left:8px;">■ ${escapeHtml(sec.title)}</p>\n${body}`;
    })
    .join('\n');
  const html = `<div style="font-family:'Segoe UI',Meiryo,sans-serif; font-size:14px; line-height:1.7; color:#222222; max-width:640px;">
${htmlSections}
<p style="margin-top:24px; color:#888888; font-size:12px;">work-reflection 朝のリフレクションメール（${escapeHtml(dateInfo.labelJa)}）</p>
</div>`;

  return { subject, sections, html, text, meta };
}
