import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

/**
 * .env ファイルを読み込み、process.env とマージした環境変数を返す。
 * process.env に既に存在するキーが優先される。
 */
export function loadEnv(envPath = path.join(repoRoot, '.env')) {
  const env = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) env[key] = value;
    }
  }
  return env;
}

export function getConfig(env = loadEnv()) {
  return {
    vaultPath: env.VAULT_PATH || '',
    emailTo: env.REFLECTION_EMAIL_TO || '',
    tenantId: env.MICROSOFT_TENANT_ID || '',
    clientId: env.MICROSOFT_CLIENT_ID || '',
    logDir: env.REFLECTION_LOG_DIR || path.join(repoRoot, 'logs'),
    tokenPath: path.join(repoRoot, '.tokens', 'graph-token.json'),
  };
}

/** メール送信に必要な設定が揃っているか検証し、不足キー一覧を返す */
export function validateForSend(config) {
  const missing = [];
  if (!config.vaultPath) missing.push('VAULT_PATH');
  if (!config.emailTo) missing.push('REFLECTION_EMAIL_TO');
  if (!config.tenantId) missing.push('MICROSOFT_TENANT_ID');
  if (!config.clientId) missing.push('MICROSOFT_CLIENT_ID');
  return missing;
}
