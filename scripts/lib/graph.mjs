import fs from 'node:fs';
import path from 'node:path';

/**
 * Microsoft Graph API（デバイスコードフロー・公開クライアント）でのメール送信。
 *
 * - クライアントシークレット不要（委任アクセス許可 Mail.Send + offline_access）
 * - 初回のみ `--login` で対話ログインし、リフレッシュトークンを .tokens/ に保存
 * - 以降はリフレッシュトークンでアクセストークンを取得して非対話で送信
 * - トークン・シークレットは絶対にログへ出力しない
 */

const SCOPE = 'offline_access https://graph.microsoft.com/Mail.Send';

function tokenEndpoint(tenantId) {
  return `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
}

function saveTokenCache(tokenPath, data) {
  fs.mkdirSync(path.dirname(tokenPath), { recursive: true });
  fs.writeFileSync(tokenPath, JSON.stringify(data, null, 2), 'utf8');
}

function loadTokenCache(tokenPath) {
  if (!fs.existsSync(tokenPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
  } catch {
    return null;
  }
}

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

/** 初回の対話ログイン（デバイスコードフロー）。ターミナルで実行する */
export async function deviceCodeLogin(config, log = console.log) {
  const { tenantId, clientId, tokenPath } = config;
  const dc = await postForm(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/devicecode`,
    { client_id: clientId, scope: SCOPE },
  );
  if (!dc.ok) {
    throw new Error(
      `デバイスコードの取得に失敗しました（HTTP ${dc.status}: ${dc.body.error || '不明'}）。` +
        'MICROSOFT_TENANT_ID / MICROSOFT_CLIENT_ID とアプリ登録を確認してください。',
    );
  }
  log('');
  log('=== Microsoft アカウントへのログイン ===');
  log(dc.body.message); // 「https://microsoft.com/devicelogin を開き、コード XXXX を入力…」
  log('');

  const interval = (dc.body.interval || 5) * 1000;
  const expiresAt = Date.now() + dc.body.expires_in * 1000;
  while (Date.now() < expiresAt) {
    await new Promise((r) => setTimeout(r, interval));
    const tok = await postForm(tokenEndpoint(tenantId), {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: clientId,
      device_code: dc.body.device_code,
    });
    if (tok.ok) {
      saveTokenCache(tokenPath, {
        refresh_token: tok.body.refresh_token,
        obtained_at: new Date().toISOString(),
      });
      log('ログインに成功しました。認証情報を保存しました（.tokens/）。');
      return;
    }
    if (tok.body.error === 'authorization_pending') continue;
    if (tok.body.error === 'slow_down') continue;
    throw new Error(
      `ログインに失敗しました: ${tok.body.error || `HTTP ${tok.status}`}。` +
        `${tok.body.error_description ? '詳細: ' + String(tok.body.error_description).split('\n')[0] : ''}`,
    );
  }
  throw new Error('ログインがタイムアウトしました。もう一度 --login を実行してください。');
}

/** リフレッシュトークンからアクセストークンを取得する（非対話） */
export async function getAccessToken(config) {
  const { tenantId, clientId, tokenPath } = config;
  const cache = loadTokenCache(tokenPath);
  if (!cache || !cache.refresh_token) {
    throw new Error(
      '認証情報が見つかりません。先に `node scripts/morning-reflection.mjs --login` を実行してください。',
    );
  }
  const tok = await postForm(tokenEndpoint(tenantId), {
    grant_type: 'refresh_token',
    client_id: clientId,
    scope: SCOPE,
    refresh_token: cache.refresh_token,
  });
  if (!tok.ok) {
    throw new Error(
      `アクセストークンの更新に失敗しました（${tok.body.error || `HTTP ${tok.status}`}）。` +
        'リフレッシュトークンが失効している可能性があります。--login で再ログインしてください。',
    );
  }
  // リフレッシュトークンはローテーションされるため毎回保存し直す
  if (tok.body.refresh_token) {
    saveTokenCache(tokenPath, {
      refresh_token: tok.body.refresh_token,
      obtained_at: new Date().toISOString(),
    });
  }
  return tok.body.access_token;
}

/** ログイン中のアカウントから自分宛て（config.emailTo）に HTML メールを送信する */
export async function sendMail(config, { subject, html }) {
  const accessToken = await getAccessToken(config);
  const res = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'HTML', content: html },
        toRecipients: [{ emailAddress: { address: config.emailTo } }],
      },
      saveToSentItems: true,
    }),
  });
  if (!res.ok) {
    // レスポンス本文にトークンは含まれないが、念のためエラーコードのみ抽出する
    const body = await res.json().catch(() => ({}));
    const code = body.error && body.error.code ? body.error.code : `HTTP ${res.status}`;
    throw new Error(
      `メール送信に失敗しました（${code}）。Mail.Send 権限と送信先アドレスを確認してください。`,
    );
  }
}
