#!/usr/bin/env node
/**
 * 朝のリフレクションメール CLI
 *
 * 使い方:
 *   node scripts/morning-reflection.mjs                  # dry-run（今日の内容を表示、送信しない）
 *   node scripts/morning-reflection.mjs --date 2026-07-13  # 日付を指定して dry-run（月曜・金曜のテスト）
 *   node scripts/morning-reflection.mjs --send           # 実際にメールを送信
 *   node scripts/morning-reflection.mjs --send --force   # 同日送信済みでも再送
 *   node scripts/morning-reflection.mjs --login          # 初回のみ: Microsoft アカウントにログイン
 *   node scripts/morning-reflection.mjs --allow-weekend  # 土日でも生成（テスト用）
 *
 * 環境変数（.env）: VAULT_PATH, REFLECTION_EMAIL_TO, MICROSOFT_TENANT_ID, MICROSOFT_CLIENT_ID
 * REFLECTION_DATE でも日付を指定できる（--date が優先）。
 */
import { getConfig, validateForSend, loadEnv } from './lib/config.mjs';
import { todayInTokyo, dateInfo } from './lib/jdate.mjs';
import { loadVault } from './lib/vault.mjs';
import { selectFocus } from './lib/select.mjs';
import { composeEmail } from './lib/compose.mjs';
import {
  loadHistory,
  saveHistory,
  alreadySent,
  recordSend,
} from './lib/history.mjs';
import { deviceCodeLogin, sendMail } from './lib/graph.mjs';

function parseArgs(argv) {
  const args = {
    send: false,
    force: false,
    login: false,
    allowWeekend: false,
    date: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--send') args.send = true;
    else if (a === '--dry-run') args.send = false;
    else if (a === '--force') args.force = true;
    else if (a === '--login') args.login = true;
    else if (a === '--allow-weekend') args.allowWeekend = true;
    else if (a === '--date') args.date = argv[++i];
    else if (a.startsWith('--date=')) args.date = a.slice('--date='.length);
    else {
      console.error(`不明なオプションです: ${a}`);
      process.exit(1);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = loadEnv();
  const config = getConfig(env);

  if (args.login) {
    const missing = [];
    if (!config.tenantId) missing.push('MICROSOFT_TENANT_ID');
    if (!config.clientId) missing.push('MICROSOFT_CLIENT_ID');
    if (missing.length > 0) {
      console.error(`エラー: 環境変数が未設定です: ${missing.join(', ')}（.env を確認してください）`);
      process.exit(1);
    }
    await deviceCodeLogin(config);
    return;
  }

  // 日付の決定（--date > REFLECTION_DATE > Asia/Tokyo の今日）
  const dateIso = args.date || env.REFLECTION_DATE || todayInTokyo();
  const info = dateInfo(dateIso); // 形式不正はここで例外

  console.log(`対象日: ${info.labelJa}`);

  // 土日はスキップ（祝日判定は未対応・READMEに明記）
  if (info.isWeekend && !args.allowWeekend) {
    console.log('土日のため送信をスキップします。');
    return;
  }

  if (!config.vaultPath) {
    console.error('エラー: VAULT_PATH が未設定です。.env に Obsidian Vault のパスを設定してください。');
    process.exit(1);
  }

  // 重複送信の防止（実送信時のみ判定。dry-run は常に実行できる）
  const history = loadHistory(config.logDir);
  if (args.send && alreadySent(history, dateIso) && !args.force) {
    console.log(
      `本日（${dateIso}）は送信済みです（${history.sends[dateIso].sentAt}）。再送する場合は --force を付けてください。`,
    );
    return;
  }

  // Vault 読み込み → 課題選定 → 本文生成
  const vault = loadVault(config.vaultPath, dateIso);
  const selection = selectFocus({
    weaknesses: vault.weaknesses,
    weeklyFocusId: vault.weekly ? vault.weekly.focusId : null,
    sends: history.sends,
    dateIso,
  });
  const email = composeEmail({ dateInfo: info, vault, selection });

  if (!args.send) {
    // dry-run: 送信せず内容を表示（秘密情報は出力しない）
    console.log('');
    console.log('===== DRY-RUN（メールは送信されません） =====');
    console.log(`件名    : ${email.subject}`);
    console.log(`送信先  : ${config.emailTo || '(REFLECTION_EMAIL_TO 未設定)'}`);
    console.log('送信元  : ログイン中の Microsoft アカウント（Graph API /me/sendMail）');
    console.log(`曜日判定: ${email.meta.dayType}（${info.weekdayJa}曜日）`);
    console.log(`今日の目標: ${email.meta.todayGoalSource || '未登録（問いを表示）'}`);
    if (info.isMonday) {
      console.log(`週間目標: ${email.meta.weeklyGoalSource || '未登録（問いを表示）'}`);
    }
    console.log(`重点課題: ${email.meta.featuredId || 'なし'}`);
    console.log(`継続課題: ${email.meta.continuingIds.join(', ') || 'なし'}`);
    console.log(`今日の問い: ${email.meta.questions.length}件`);
    console.log('');
    console.log('----- 本文（テキスト表示） -----');
    console.log(email.text);
    console.log('=============================================');
    return;
  }

  // 実送信
  const missing = validateForSend(config);
  if (missing.length > 0) {
    console.error(`エラー: 環境変数が未設定です: ${missing.join(', ')}（.env を確認してください）`);
    process.exit(1);
  }
  await sendMail(config, { subject: email.subject, html: email.html });
  recordSend(history, dateIso, {
    subject: email.subject,
    featuredId: email.meta.featuredId,
  });
  saveHistory(config.logDir, history);
  console.log(`送信しました: ${email.subject} -> ${config.emailTo}`);
}

main().catch((err) => {
  console.error(`エラー: ${err.message}`);
  process.exit(1);
});
