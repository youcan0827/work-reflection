import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadHistory,
  saveHistory,
  alreadySent,
  recordSend,
} from '../scripts/lib/history.mjs';

function tempLogDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wr-test-logs-'));
}

test('履歴がなければ未送信扱い', () => {
  const dir = tempLogDir();
  try {
    const h = loadHistory(dir);
    assert.equal(alreadySent(h, '2026-07-14'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('送信を記録すると同日は送信済みと判定される（重複送信防止）', () => {
  const dir = tempLogDir();
  try {
    const h = loadHistory(dir);
    recordSend(h, '2026-07-14', { subject: 'テスト', featuredId: 'W001' });
    saveHistory(dir, h);

    const reloaded = loadHistory(dir);
    assert.equal(alreadySent(reloaded, '2026-07-14'), true);
    assert.equal(alreadySent(reloaded, '2026-07-15'), false);
    assert.equal(reloaded.sends['2026-07-14'].featuredId, 'W001');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('壊れた履歴ファイルでもエラーにならず新規扱いになる', () => {
  const dir = tempLogDir();
  try {
    fs.writeFileSync(path.join(dir, 'send-history.json'), '{{{invalid', 'utf8');
    const h = loadHistory(dir);
    assert.deepEqual(h.sends, {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
