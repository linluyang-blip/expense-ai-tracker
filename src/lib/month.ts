// 把 "YYYY-MM" 轉成 MongoDB 查詢用的日期範圍 [start, end)
// 日期以 UTC 午夜儲存（由 "YYYY-MM-DD" 轉成 Date），所以範圍也用 UTC。
// 格式不對回傳 null。
export function monthRange(month: string): { start: Date; end: Date } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  return { start: new Date(Date.UTC(y, mo, 1)), end: new Date(Date.UTC(y, mo + 1, 1)) };
}

// 把 "YYYY" 轉成整年的日期範圍 [start, end)，格式不對回傳 null。
export function yearRange(year: string): { start: Date; end: Date } | null {
  if (!/^\d{4}$/.test(year)) return null;
  const y = Number(year);
  return { start: new Date(Date.UTC(y, 0, 1)), end: new Date(Date.UTC(y + 1, 0, 1)) };
}
