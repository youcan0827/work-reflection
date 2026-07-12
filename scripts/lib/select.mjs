import { daysBetween } from './jdate.mjs';

/**
 * 今日の重点課題1件と継続課題（最大3件）を選定する。
 *
 * 選定ロジック:
 * - 週間目標に重点課題IDが指定されていれば、その週は毎日その課題を重点表示する
 *   （重要課題を一定期間繰り返すため）
 * - それ以外は、重要度・直近の発生・前回表示からの経過でスコアリングし、
 *   直前の日に表示した課題にはペナルティをかけてローテーションさせる
 *
 * @param {object} params
 * @param {Array} params.weaknesses parseWeaknessIndex の結果
 * @param {string|null} params.weeklyFocusId 週間重点課題ID（W006 など）
 * @param {object} params.sends send-history の sends マップ（date -> {featuredId}）
 * @param {string} params.dateIso 対象日
 */
export function selectFocus({ weaknesses, weeklyFocusId, sends = {}, dateIso }) {
  if (!weaknesses || weaknesses.length === 0) {
    return { featured: null, continuing: [] };
  }

  // 直近の表示履歴: 日付降順で featuredId を並べる
  const featuredHistory = Object.entries(sends)
    .filter(([d, v]) => v && v.featuredId && d < dateIso)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([d, v]) => ({ date: d, id: v.featuredId }));

  const lastFeaturedDate = (id) => {
    const hit = featuredHistory.find((h) => h.id === id);
    return hit ? hit.date : null;
  };

  let featured = null;
  if (weeklyFocusId) {
    featured = weaknesses.find((w) => w.id === weeklyFocusId) || null;
  }

  const score = (w) => {
    let s = w.priority * 10;
    if (w.lastOccurred) {
      const ago = daysBetween(dateIso, w.lastOccurred);
      if (ago >= 0 && ago <= 7) s += 6;
      else if (ago <= 14) s += 3;
    }
    const lastShown = lastFeaturedDate(w.id);
    if (lastShown) {
      const shownAgo = daysBetween(dateIso, lastShown);
      if (shownAgo <= 1) s -= 8;
      else if (shownAgo <= 2) s -= 4;
      else if (shownAgo >= 7) s += 2;
    } else {
      s += 2; // 一度も表示していない課題を少し優先
    }
    return s;
  };

  const ranked = [...weaknesses].sort((a, b) => {
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.id < b.id ? -1 : 1;
  });

  if (!featured) featured = ranked[0];

  // 継続課題: 重点課題を除き、重要度と直近発生を基準に最大3件
  const continuing = weaknesses
    .filter((w) => w.id !== featured.id)
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const ad = a.lastOccurred || '0000-00-00';
      const bd = b.lastOccurred || '0000-00-00';
      if (ad !== bd) return ad < bd ? 1 : -1;
      return a.id < b.id ? -1 : 1;
    })
    .slice(0, 3);

  return { featured, continuing };
}
