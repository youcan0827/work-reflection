import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixtureVault, cleanupVault } from './helpers.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const cli = path.join(repoRoot, 'scripts', 'morning-reflection.mjs');

function runCli(args, env) {
  return execFileSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      // テストでは実際の .env の値を確実に上書きする
      REFLECTION_EMAIL_TO: 'test@example.com',
      MICROSOFT_TENANT_ID: '',
      MICROSOFT_CLIENT_ID: '',
      ...env,
    },
  });
}

test('dry-run: メールを送信せず内容を表示し、宛先は環境変数から取得される', () => {
  const vaultPath = makeFixtureVault();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-test-logs-'));
  try {
    const out = runCli(['--date', '2026-07-14'], {
      VAULT_PATH: vaultPath,
      REFLECTION_LOG_DIR: logDir,
    });
    assert.ok(out.includes('DRY-RUN'));
    assert.ok(out.includes('test@example.com'));
    assert.ok(out.includes('【朝のリフレクション】今日意識すること'));
    // dry-run では送信履歴が記録されない
    assert.ok(!fs.existsSync(path.join(logDir, 'send-history.json')));
  } finally {
    cleanupVault(vaultPath);
    fs.rmSync(logDir, { recursive: true, force: true });
  }
});

test('dry-run: 秘密情報（トークン・シークレット）がログに出ない', () => {
  const vaultPath = makeFixtureVault();
  try {
    const out = runCli(['--date', '2026-07-14'], {
      VAULT_PATH: vaultPath,
      MICROSOFT_TENANT_ID: 'dummy-tenant-id-value',
      MICROSOFT_CLIENT_ID: 'dummy-client-id-value',
    });
    assert.ok(!out.includes('dummy-tenant-id-value'));
    assert.ok(!out.includes('dummy-client-id-value'));
  } finally {
    cleanupVault(vaultPath);
  }
});

test('土日はスキップされる', () => {
  const vaultPath = makeFixtureVault();
  try {
    const out = runCli(['--date', '2026-07-12'], { VAULT_PATH: vaultPath });
    assert.ok(out.includes('土日のため送信をスキップ'));
    assert.ok(!out.includes('DRY-RUN'));
  } finally {
    cleanupVault(vaultPath);
  }
});

test('不正な日付はエラー終了する', () => {
  const vaultPath = makeFixtureVault();
  try {
    assert.throws(() =>
      runCli(['--date', '2026-13-99'], { VAULT_PATH: vaultPath }),
    );
  } finally {
    cleanupVault(vaultPath);
  }
});

test('--send: 認証未設定なら送信されずエラー終了する', () => {
  const vaultPath = makeFixtureVault();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-test-logs-'));
  try {
    assert.throws(() =>
      runCli(['--date', '2026-07-14', '--send'], {
        VAULT_PATH: vaultPath,
        REFLECTION_LOG_DIR: logDir,
      }),
    );
    // 失敗時は送信履歴に記録されない
    assert.ok(!fs.existsSync(path.join(logDir, 'send-history.json')));
  } finally {
    cleanupVault(vaultPath);
    fs.rmSync(logDir, { recursive: true, force: true });
  }
});

test('--send: 同日送信済みなら再送しない（--force なし）', () => {
  const vaultPath = makeFixtureVault();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-test-logs-'));
  try {
    fs.writeFileSync(
      path.join(logDir, 'send-history.json'),
      JSON.stringify({
        sends: {
          '2026-07-14': { sentAt: '2026-07-14T00:00:05Z', subject: 'x', featuredId: 'W001' },
        },
      }),
      'utf8',
    );
    const out = runCli(['--date', '2026-07-14', '--send'], {
      VAULT_PATH: vaultPath,
      REFLECTION_LOG_DIR: logDir,
    });
    assert.ok(out.includes('送信済み'));
  } finally {
    cleanupVault(vaultPath);
    fs.rmSync(logDir, { recursive: true, force: true });
  }
});
