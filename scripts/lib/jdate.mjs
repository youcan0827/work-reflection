const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

/** Asia/Tokyo での今日の日付を YYYY-MM-DD で返す（実行環境のタイムゾーンに依存しない） */
export function todayInTokyo(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** YYYY-MM-DD 文字列を UTC Date に変換する。形式・実在チェックつき */
export function parseDateString(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) {
    throw new Error(`日付形式が不正です（YYYY-MM-DD で指定してください）: ${s}`);
  }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`存在しない日付です: ${s}`);
  }
  return dt;
}

function toIso(dt) {
  return dt.toISOString().slice(0, 10);
}

/** 日付文字列から曜日情報などをまとめて返す */
export function dateInfo(dateStr) {
  const dt = parseDateString(dateStr);
  const dow = dt.getUTCDay();
  return {
    iso: dateStr,
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    dow,
    weekdayJa: WEEKDAYS_JA[dow],
    isWeekend: dow === 0 || dow === 6,
    isMonday: dow === 1,
    isFriday: dow === 5,
    labelJa: `${dt.getUTCFullYear()}年${dt.getUTCMonth() + 1}月${dt.getUTCDate()}日（${WEEKDAYS_JA[dow]}）`,
  };
}

export function addDays(dateStr, n) {
  const dt = parseDateString(dateStr);
  dt.setUTCDate(dt.getUTCDate() + n);
  return toIso(dt);
}

/** 前営業日（土日を飛ばして遡る。祝日は未対応） */
export function previousBusinessDay(dateStr) {
  let d = addDays(dateStr, -1);
  while ([0, 6].includes(parseDateString(d).getUTCDay())) {
    d = addDays(d, -1);
  }
  return d;
}

/** その週の月曜日の日付（週間目標ファイルのキーに使う） */
export function mondayOfWeek(dateStr) {
  const dow = parseDateString(dateStr).getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, diff);
}

/** 2つの日付の差（日数、a - b） */
export function daysBetween(a, b) {
  return Math.round(
    (parseDateString(a).getTime() - parseDateString(b).getTime()) / 86400000,
  );
}

/** 年初からの通算日（問いのローテーションに使う決定的な値） */
export function dayOfYear(dateStr) {
  const dt = parseDateString(dateStr);
  const start = Date.UTC(dt.getUTCFullYear(), 0, 1);
  return Math.floor((dt.getTime() - start) / 86400000) + 1;
}
