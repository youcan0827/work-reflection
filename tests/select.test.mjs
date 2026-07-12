import test from 'node:test';
import assert from 'node:assert/strict';
import { selectFocus } from '../scripts/lib/select.mjs';

const weaknesses = [
  { id: 'W001', category: '確認', content: 'A', priority: 5, lastOccurred: '2026-07-09' },
  { id: 'W002', category: '思考', content: 'B', priority: 5, lastOccurred: '2026-06-19' },
  { id: 'W003', category: '共有', content: 'C', priority: 4, lastOccurred: '2026-07-07' },
  { id: 'W004', category: '品質', content: 'D', priority: 3, lastOccurred: '2026-05-23' },
];

test('週間重点課題が指定されていればそれを重点表示する', () => {
  const { featured } = selectFocus({
    weaknesses,
    weeklyFocusId: 'W004',
    sends: {},
    dateIso: '2026-07-14',
  });
  assert.equal(featured.id, 'W004');
});

test('重点課題は1件、継続課題は最大3件', () => {
  const { featured, continuing } = selectFocus({
    weaknesses,
    weeklyFocusId: null,
    sends: {},
    dateIso: '2026-07-14',
  });
  assert.ok(featured);
  assert.ok(continuing.length <= 3);
  assert.ok(!continuing.some((w) => w.id === featured.id));
});

test('前日に表示した課題は翌日ローテーションされる（週間指定なしの場合）', () => {
  const first = selectFocus({
    weaknesses,
    weeklyFocusId: null,
    sends: {},
    dateIso: '2026-07-14',
  });
  const second = selectFocus({
    weaknesses,
    weeklyFocusId: null,
    sends: { '2026-07-14': { featuredId: first.featured.id } },
    dateIso: '2026-07-15',
  });
  assert.notEqual(second.featured.id, first.featured.id);
});

test('課題が1件しかなくてもエラーにならない', () => {
  const { featured, continuing } = selectFocus({
    weaknesses: [weaknesses[0]],
    weeklyFocusId: null,
    sends: {},
    dateIso: '2026-07-14',
  });
  assert.equal(featured.id, 'W001');
  assert.deepEqual(continuing, []);
});

test('課題が0件なら featured は null', () => {
  const { featured, continuing } = selectFocus({
    weaknesses: [],
    weeklyFocusId: null,
    sends: {},
    dateIso: '2026-07-14',
  });
  assert.equal(featured, null);
  assert.deepEqual(continuing, []);
});
