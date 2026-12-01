"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { CurrencyStats, MonthTotals, StatsResponse } from "@/app/api/stats/route";

type SavedRecord = {
  _id: string;
  type: "expense" | "income";
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: string;
  recordedBy: string; // 記帳人名稱
};

type Tab = "daily" | "stats";
type StatsMode = "month" | "year";
type AppUser = { name: string; email: string };

// 登入過期（API 回 401）時重新整理，伺服器會改顯示登入畫面
function handleUnauthorized(res: Response) {
  if (res.status === 401) window.location.reload();
}

// ── 共用樣式 ─────────────────────────────────────────────
const CARD = "rounded-3xl bg-white shadow-card ring-1 ring-line/70";

// ── 分類外觀（明亮的粉彩底色）──────────────────────────────
const CATEGORY_STYLE: Record<string, { icon: string; tint: string }> = {
  餐飲: { icon: "🍜", tint: "bg-orange-50 ring-orange-100" },
  交通: { icon: "🚇", tint: "bg-sky-50 ring-sky-100" },
  購物: { icon: "🛍️", tint: "bg-pink-50 ring-pink-100" },
  娛樂: { icon: "🎮", tint: "bg-violet-50 ring-violet-100" },
  居住: { icon: "🏠", tint: "bg-amber-50 ring-amber-100" },
  醫療: { icon: "💊", tint: "bg-rose-50 ring-rose-100" },
  教育: { icon: "📚", tint: "bg-indigo-50 ring-indigo-100" },
  薪資: { icon: "💰", tint: "bg-emerald-50 ring-emerald-100" },
  其他: { icon: "📦", tint: "bg-slate-50 ring-slate-100" },
};
const categoryStyle = (c: string) => CATEGORY_STYLE[c] ?? CATEGORY_STYLE["其他"];

function CategoryIcon({ category, size = "md" }: { category: string; size?: "sm" | "md" }) {
  const s = categoryStyle(category);
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-2xl ring-1 ${s.tint} ${
        size === "sm" ? "size-9 text-base" : "size-11 text-xl"
      }`}
    >
      {s.icon}
    </span>
  );
}

// ── 日期工具（全部用 "YYYY-MM-DD" 字串，避免時區問題）─────────
const todayStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

function parseDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const toDay = (d: Date) => d.toISOString().slice(0, 10);

function shiftDay(day: string, delta: number) {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + delta);
  return toDay(d);
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return toDay(new Date(Date.UTC(y, m - 1 + delta, 1))).slice(0, 7);
}

function daysInMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

const WEEKDAYS = "日一二三四五六";
const weekday = (day: string) => WEEKDAYS[parseDay(day).getUTCDay()];

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${y} 年 ${m} 月`;
}

function dayLabel(day: string) {
  const today = todayStr();
  const [, m, d] = day.split("-").map(Number);
  const base = `${m} 月 ${d} 日 星期${weekday(day)}`;
  if (day === today) return `今天・${base}`;
  if (day === shiftDay(today, -1)) return `昨天・${base}`;
  return base;
}

// 切換月份時預設選的日期：當月就選今天，否則選 1 號
function defaultDayFor(month: string) {
  const today = todayStr();
  return today.startsWith(month) ? today : `${month}-01`;
}

// ── 金額工具 ────────────────────────────────────────────
function money(n: number, currency: string) {
  const s = Math.round(Math.abs(n) * 100) / 100;
  return currency === "TWD" ? `$${s.toLocaleString()}` : `${s.toLocaleString()} ${currency}`;
}
const signedMoney = (n: number, currency: string) => `${n < 0 ? "-" : ""}${money(n, currency)}`;

type Totals = { expense: number; income: number; count: number };

// 依幣別分開加總（不把 TWD 和 USD 加在一起）
function totalsByCurrency(records: SavedRecord[]) {
  const map = new Map<string, Totals>();
  for (const r of records) {
    const t = map.get(r.currency) ?? { expense: 0, income: 0, count: 0 };
    t[r.type] += r.amount;
    t.count++;
    map.set(r.currency, t);
  }
  return map;
}

// 主要幣別：有 TWD 就用 TWD，否則用筆數最多的
function mainCurrency(totals: Map<string, Totals>) {
  if (totals.has("TWD") || totals.size === 0) return "TWD";
  return [...totals].sort((a, b) => b[1].count - a[1].count)[0][0];
}

async function fetchMonth(month: string): Promise<SavedRecord[]> {
  const res = await fetch(`/api/expenses?month=${month}`, { cache: "no-store" });
  handleUnauthorized(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "讀取紀錄失敗");
  return data.records;
}

// ── 主畫面 ──────────────────────────────────────────────
export default function ExpenseApp({ user }: { user: AppUser }) {
  const router = useRouter();
  const [loggingOut, startLogout] = useTransition();
  const [tab, setTab] = useState<Tab>("daily");
  const [statsMode, setStatsMode] = useState<StatsMode>("month");
  const [month, setMonth] = useState(() => todayStr().slice(0, 7));
  const [selectedDay, setSelectedDay] = useState(() => todayStr());

  // 以月份為 key 存資料，切換月份時 month 不一致就代表「載入中」
  const [data, setData] = useState<{ month: string; records: SavedRecord[] } | null>(null);
  const [loadError, setLoadError] = useState<{ month: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetchMonth(month)
      .then((records) => {
        if (cancelled) return;
        setData({ month, records });
        setLoadError(null);
      })
      .catch((err) => !cancelled && setLoadError({ month, message: err.message }));
    return () => {
      cancelled = true;
    };
  }, [month, reloadKey]);

  const records = data?.month === month ? data.records : null;
  const error = loadError?.month === month ? loadError.message : null;

  function showToast(msg: string) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }

  function goMonth(delta: number) {
    const m = shiftMonth(month, delta);
    setMonth(m);
    setSelectedDay(defaultDayFor(m));
  }

  // 從年統計點某個月 → 切到該月的月統計
  function openMonthStats(m: string) {
    setMonth(m);
    setSelectedDay(defaultDayFor(m));
    setStatsMode("month");
  }

  function goDay(day: string) {
    setSelectedDay(day);
    if (!day.startsWith(month)) setMonth(day.slice(0, 7));
  }

  function goToday() {
    goDay(todayStr());
  }

  function handleAdded(added: SavedRecord[], message?: string) {
    setSheetOpen(false);
    showToast(message ?? `已記下 ${added.length} 筆`);
    if (added.length === 0) return;
    setNewIds(new Set(added.map((r) => r._id)));
    // 跳到新紀錄所在的日期
    const day = added[0].date.slice(0, 10);
    setTab("daily");
    goDay(day);
    setReloadKey((k) => k + 1);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    startLogout(() => router.refresh());
  }

  const isCurrentMonth = month === todayStr().slice(0, 7);
  const yearMode = tab === "stats" && statsMode === "year";
  const step = yearMode ? 12 : 1; // 年統計時左右箭頭一次跳一年

  return (
    <div className="flex min-h-dvh justify-center bg-[#eef0f7]">
      <div className="relative flex w-full max-w-md flex-col bg-canvas sm:shadow-[0_0_60px_-20px_rgb(22_24_39/0.25)]">
        {/* 頂部的柔和品牌光暈 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(120%_70%_at_50%_0%,rgb(110_91_255/0.14),transparent_70%)]"
        />

        {/* 頂部列 */}
        <header
          className="sticky top-0 z-20 bg-canvas/80 px-4 pb-3 backdrop-blur-xl"
          style={{ paddingTop: "max(env(safe-area-inset-top), 14px)" }}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="bg-brand-gradient grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white shadow-float">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[11px] text-ink-faint">Lin的AI家庭記帳本</p>
                <p className="truncate text-sm font-semibold" title={user.email}>
                  嗨，{user.name}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              disabled={loggingOut}
              className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink-soft shadow-card ring-1 ring-line transition hover:text-ink active:scale-95 disabled:opacity-40"
            >
              {loggingOut ? "登出中…" : "登出"}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <NavArrow dir="left" label={yearMode ? "前一年" : "上個月"} onClick={() => goMonth(-step)} />
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight">
                {yearMode ? `${month.slice(0, 4)} 年` : monthLabel(month)}
              </h1>
              {(!isCurrentMonth || selectedDay !== todayStr()) && (
                <button
                  onClick={goToday}
                  className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600 ring-1 ring-brand-100 transition active:scale-95"
                >
                  今天
                </button>
              )}
            </div>
            <NavArrow dir="right" label={yearMode ? "下一年" : "下個月"} onClick={() => goMonth(step)} />
          </div>
        </header>

        <main className="relative flex-1 px-4 pb-36">
          {error && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-danger ring-1 ring-rose-100">
              <span>{error}</span>
              <button onClick={() => setReloadKey((k) => k + 1)} className="shrink-0 font-semibold underline">
                重試
              </button>
            </div>
          )}

          {tab === "daily" ? (
            <DailyView
              month={month}
              records={records}
              selectedDay={selectedDay}
              onSelectDay={goDay}
              newIds={newIds}
              onAdd={() => setSheetOpen(true)}
            />
          ) : (
            <StatsView
              month={month}
              records={records}
              reloadKey={reloadKey}
              mode={statsMode}
              onMode={setStatsMode}
              onOpenMonth={openMonthStats}
            />
          )}
        </main>

        <BottomNav tab={tab} onTab={setTab} onAdd={() => setSheetOpen(true)} />

        {sheetOpen && <AddSheet onClose={() => setSheetOpen(false)} onAdded={handleAdded} />}

        {toast && (
          <div
            role="status"
            className="animate-rise-in pointer-events-none fixed inset-x-0 z-50 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium shadow-card ring-1 ring-line"
            style={{ top: "max(env(safe-area-inset-top), 16px)" }}
          >
            <span className="grid size-5 place-items-center rounded-full bg-income text-[11px] text-white">✓</span>
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

function NavArrow({ dir, label, onClick }: { dir: "left" | "right"; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="grid size-10 place-items-center rounded-full bg-white text-ink-soft shadow-card ring-1 ring-line transition hover:text-ink active:scale-90"
    >
      <ChevronIcon dir={dir} />
    </button>
  );
}

// ── 明細頁：月摘要 + 可滑動日期列 + 當日紀錄 ─────────────────
function DailyView({
  month,
  records,
  selectedDay,
  onSelectDay,
  newIds,
  onAdd,
}: {
  month: string;
  records: SavedRecord[] | null;
  selectedDay: string;
  onSelectDay: (day: string) => void;
  newIds: Set<string>;
  onAdd: () => void;
}) {
  const days = useMemo(() => daysInMonth(month), [month]);
  const today = todayStr();

  const byDay = useMemo(() => {
    const map = new Map<string, SavedRecord[]>();
    for (const r of records ?? []) {
      const d = r.date.slice(0, 10);
      map.set(d, [...(map.get(d) ?? []), r]);
    }
    return map;
  }, [records]);

  const totals = useMemo(() => totalsByCurrency(records ?? []), [records]);
  const cur = mainCurrency(totals);
  const main = totals.get(cur) ?? { expense: 0, income: 0, count: 0 };
  const others = [...totals].filter(([c]) => c !== cur);

  const dayRecords = byDay.get(selectedDay) ?? [];
  const dayTotals = totalsByCurrency(dayRecords);

  // 選取的日期自動捲到日期列中間
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = stripRef.current;
    const el = strip?.querySelector<HTMLElement>(`[data-day="${selectedDay}"]`);
    if (!strip || !el) return;
    strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [selectedDay, month]);

  // 在紀錄區左右滑動切換前後一天
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function onTouchStart(e: React.TouchEvent) {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  function onTouchEnd(e: React.TouchEvent) {
    const s = touchStart.current;
    touchStart.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onSelectDay(shiftDay(selectedDay, dx < 0 ? 1 : -1));
  }

  const balance = main.income - main.expense;

  return (
    <div className="space-y-5">
      {/* 本月摘要卡 */}
      <section className="bg-brand-gradient relative overflow-hidden rounded-[28px] p-5 text-white shadow-float">
        <div aria-hidden className="absolute -top-16 -right-10 size-48 rounded-full bg-white/15 blur-2xl" />
        <div aria-hidden className="absolute -bottom-20 -left-10 size-44 rounded-full bg-sky-300/30 blur-2xl" />
        <div className="relative">
          <p className="text-xs font-medium text-white/75">本月支出</p>
          <p className="tabular mt-1 text-[34px] leading-tight font-bold tracking-tight">
            {records ? money(main.expense, cur) : "—"}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white/15 px-3 py-2 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[11px] text-white/70">收入</p>
              <p className="tabular font-semibold">{records ? money(main.income, cur) : "—"}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2 ring-1 ring-white/20 backdrop-blur">
              <p className="text-[11px] text-white/70">結餘</p>
              <p className="tabular font-semibold">{records ? signedMoney(balance, cur) : "—"}</p>
            </div>
          </div>
          {others.length > 0 && (
            <p className="mt-3 text-xs text-white/75">
              其他幣別支出：{others.map(([c, t]) => money(t.expense, c)).join("、")}
            </p>
          )}
        </div>
      </section>

      {/* 可滑動日期列 */}
      <div ref={stripRef} className="no-scrollbar relative -mx-4 flex snap-x gap-2 overflow-x-auto px-4 py-1.5">
        {days.map((d) => {
          const selected = d === selectedDay;
          const has = byDay.has(d);
          const isToday = d === today;
          const future = d > today;
          return (
            <button
              key={d}
              data-day={d}
              onClick={() => onSelectDay(d)}
              aria-pressed={selected}
              className={`flex w-12 shrink-0 snap-center flex-col items-center gap-0.5 rounded-2xl py-2.5 transition ${
                selected
                  ? "bg-brand-600 text-white shadow-float"
                  : "bg-white text-ink shadow-card ring-1 ring-line/70 active:scale-95"
              } ${future && !selected ? "opacity-50" : ""}`}
            >
              <span className={`text-[11px] ${selected ? "text-white/75" : "text-ink-faint"}`}>{weekday(d)}</span>
              <span className={`tabular text-base font-semibold ${isToday && !selected ? "text-brand-600" : ""}`}>
                {Number(d.slice(8))}
              </span>
              <span
                className={`size-1.5 rounded-full ${has ? (selected ? "bg-white" : "bg-brand-400") : "bg-transparent"}`}
              />
            </button>
          );
        })}
      </div>

      {/* 當日紀錄 */}
      <section onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="min-h-64 space-y-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="text-sm font-semibold text-ink-soft">{dayLabel(selectedDay)}</h2>
          {dayRecords.length > 0 && (
            <span className="tabular text-xs font-medium text-ink-faint">
              {[...dayTotals]
                .map(([c, t]) => {
                  const net = t.income - t.expense;
                  return `${net >= 0 ? "+" : "-"}${money(net, c)}`;
                })
                .join("　")}
            </span>
          )}
        </div>

        {!records ? (
          <div className={`${CARD} divide-y divide-line overflow-hidden`}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <div className="size-11 animate-pulse rounded-2xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : dayRecords.length === 0 ? (
          <div className={`${CARD} flex flex-col items-center gap-3 py-10 text-center`}>
            <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-3xl ring-1 ring-brand-100">
              🗒️
            </span>
            <p className="text-sm text-ink-soft">這天還沒有紀錄</p>
            <button
              onClick={onAdd}
              className="bg-brand-gradient rounded-full px-5 py-2 text-sm font-semibold text-white shadow-float transition active:scale-95"
            >
              記一筆
            </button>
          </div>
        ) : (
          <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
            {dayRecords.map((r) => (
              <RecordRow key={r._id} r={r} isNew={newIds.has(r._id)} />
            ))}
          </ul>
        )}

        <p className="pt-1 text-center text-[11px] text-ink-faint">左右滑動可切換日期</p>
      </section>
    </div>
  );
}

function RecordRow({ r, isNew }: { r: SavedRecord; isNew?: boolean }) {
  return (
    <li className={`flex items-center gap-3 px-4 py-3.5 ${isNew ? "animate-rise-in bg-brand-50/60" : ""}`}>
      <CategoryIcon category={r.category} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate font-medium">
          <span className="truncate">{r.description}</span>
          {isNew && (
            <span className="shrink-0 rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
              新增
            </span>
          )}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-ink-faint">
          <span>{r.category}</span>
          <span className="size-0.5 rounded-full bg-ink-faint" />
          <span className="truncate">{r.recordedBy} 記</span>
        </p>
      </div>
      <span className={`tabular shrink-0 font-semibold ${r.type === "income" ? "text-income" : "text-ink"}`}>
        {r.type === "income" ? "+" : "-"}
        {money(r.amount, r.currency)}
      </span>
    </li>
  );
}

// ── 統計頁：月統計 / 年統計 ──────────────────────────────
async function fetchStats(mode: StatsMode, period: string): Promise<StatsResponse> {
  const res = await fetch(`/api/stats?${mode}=${period}`, { cache: "no-store" });
  handleUnauthorized(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "讀取統計失敗");
  return data;
}

const EMPTY_STATS = (currency = "TWD"): CurrencyStats => ({
  currency,
  expense: 0,
  income: 0,
  expenseCount: 0,
  incomeCount: 0,
  expenseByCategory: [],
  incomeByCategory: [],
  byMonth: [],
});

// 統計數字來自 /api/stats（MongoDB 加總）
// 月統計展開分類時列出當月明細；年統計展開分類時列出每個月的金額
function StatsView({
  month,
  records,
  reloadKey,
  mode,
  onMode,
  onOpenMonth,
}: {
  month: string;
  records: SavedRecord[] | null;
  reloadKey: number;
  mode: StatsMode;
  onMode: (m: StatsMode) => void;
  onOpenMonth: (month: string) => void;
}) {
  const period = mode === "year" ? month.slice(0, 4) : month;
  const [open, setOpen] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsError, setStatsError] = useState<{ period: string; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchStats(mode, period)
      .then((s) => {
        if (cancelled) return;
        setStats(s);
        setStatsError(null);
      })
      .catch((err) => !cancelled && setStatsError({ period, message: err.message }));
    return () => {
      cancelled = true;
    };
  }, [mode, period, reloadKey]);

  const current = stats?.period === period && stats.kind === mode ? stats : null;
  const error = statsError?.period === period ? statsError.message : null;

  const switcher = (
    <Segmented
      value={mode}
      options={[
        ["month", "月統計"],
        ["year", "年統計"],
      ]}
      onChange={(m) => {
        onMode(m);
        setOpen(null);
      }}
    />
  );

  if (error) {
    return (
      <div className="space-y-4">
        {switcher}
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-danger ring-1 ring-rose-100">{error}</p>
      </div>
    );
  }
  if (!current) {
    return (
      <div className="space-y-4">
        {switcher}
        <div className={`${CARD} h-40 animate-pulse`} />
        <div className={`${CARD} h-64 animate-pulse`} />
      </div>
    );
  }

  // 第一個是主要幣別；沒有任何紀錄時給一組空的 TWD
  const main = current.currencies[0] ?? EMPTY_STATS();
  const cur = main.currency;
  const categories = main.expenseByCategory;
  const incomes = main.incomeByCategory;
  const others = current.currencies.slice(1).filter((c) => c.expense > 0);
  const max = categories[0]?.total ?? 0;
  const balance = main.income - main.expense;

  const today = todayStr();
  const thisMonth = today.slice(0, 7);
  const thisYear = today.slice(0, 4);
  const mNum = Number(month.slice(5));

  // 平均：本月 / 今年算到今天，過去算完整期間，未來為 0
  let avgLabel: string;
  let avgDivisor: number;
  let title: string;
  if (mode === "year") {
    avgLabel = "月均";
    avgDivisor = period === thisYear ? Number(thisMonth.slice(5)) : period < thisYear ? 12 : 0;
    title = period === thisYear ? "今年目前支出" : `${period} 年支出`;
  } else {
    avgLabel = "日均";
    avgDivisor =
      month === thisMonth ? Number(today.slice(8)) : month < thisMonth ? daysInMonth(month).length : 0;
    title = month === thisMonth ? "本月目前支出" : `${mNum} 月支出`;
  }

  const itemsOf = (category: string) =>
    (records ?? []).filter((r) => r.type === "expense" && r.currency === cur && r.category === category);

  return (
    <div className="space-y-4">
      {switcher}

      {/* 總覽 */}
      <section className={`${CARD} p-5`}>
        <p className="text-xs font-medium text-ink-faint">{title}</p>
        <p className="tabular mt-1 text-[32px] leading-tight font-bold tracking-tight">{money(main.expense, cur)}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="筆數" value={String(main.expenseCount)} />
          <Stat label={avgLabel} value={avgDivisor > 0 ? money(main.expense / avgDivisor, cur) : "—"} />
          <Stat label="收入" value={money(main.income, cur)} tone="income" />
          <Stat label="結餘" value={signedMoney(balance, cur)} tone={balance < 0 ? "danger" : undefined} />
        </div>
      </section>

      {/* 年統計：每月支出長條圖 */}
      {mode === "year" && (
        <MonthlyChart year={period} data={main.byMonth} currency={cur} selected={month} onPick={onOpenMonth} />
      )}

      {/* 分類花費 */}
      <section className={`${CARD} p-5`}>
        <h2 className="mb-3 text-sm font-semibold">各分類花費</h2>
        {categories.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <span className="text-3xl">📊</span>
            <p className="text-sm text-ink-soft">{mode === "year" ? "這一年" : "這個月"}還沒有支出紀錄</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {categories.map((c) => {
              const pct = main.expense > 0 ? (c.total / main.expense) * 100 : 0;
              const expanded = open === c.category;
              return (
                <li key={c.category}>
                  <button
                    onClick={() => setOpen(expanded ? null : c.category)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-slate-50 ${
                      expanded ? "bg-slate-50" : ""
                    }`}
                    aria-expanded={expanded}
                  >
                    <CategoryIcon category={c.category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">
                          {c.category}
                          <span className="ml-1.5 text-xs font-normal text-ink-faint">{c.count} 筆</span>
                        </span>
                        <span className="tabular text-sm font-semibold">{money(c.total, cur)}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        {/* 單一色相的長條，長度相對於最大分類 */}
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50">
                          <div
                            className="bg-brand-gradient h-full rounded-full transition-[width] duration-500"
                            style={{ width: `${max > 0 ? (c.total / max) * 100 : 0}%` }}
                          />
                        </div>
                        <span className="tabular w-9 text-right text-xs text-ink-faint">{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                  </button>
                  {expanded && (
                    <ul className="animate-fade-in mx-2 mb-2 ml-16 space-y-1.5 border-l-2 border-brand-100 py-1 pl-3">
                      {mode === "year"
                        ? c.byMonth.map((m) => (
                            <li key={m.month}>
                              <button
                                onClick={() => onOpenMonth(m.month)}
                                className="flex w-full justify-between gap-2 text-left text-sm transition hover:text-brand-600"
                              >
                                <span className="text-ink-soft">
                                  {Number(m.month.slice(5))} 月
                                  <span className="ml-1.5 text-xs text-ink-faint">{m.count} 筆</span>
                                </span>
                                <span className="tabular shrink-0">{money(m.total, cur)}</span>
                              </button>
                            </li>
                          ))
                        : itemsOf(c.category).map((r) => (
                            <li key={r._id} className="flex justify-between gap-2 text-sm">
                              <span className="truncate text-ink-soft">
                                <span className="tabular mr-2 text-xs text-ink-faint">
                                  {Number(r.date.slice(5, 7))}/{Number(r.date.slice(8, 10))}
                                </span>
                                {r.description}
                                <span className="ml-1.5 text-xs text-ink-faint">{r.recordedBy}</span>
                              </span>
                              <span className="tabular shrink-0">{money(r.amount, r.currency)}</span>
                            </li>
                          ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {others.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-xs text-ink-faint">
            另有其他幣別支出（未計入上方）：{others.map((c) => money(c.expense, c.currency)).join("、")}
          </p>
        )}
      </section>

      {/* 收入來源 */}
      {incomes.length > 0 && (
        <section className={`${CARD} p-5`}>
          <h2 className="mb-3 text-sm font-semibold">收入來源</h2>
          <ul className="space-y-2.5">
            {incomes.map(({ category: name, total }) => (
              <li key={name} className="flex items-center gap-3">
                <CategoryIcon category={name} size="sm" />
                <span className="flex-1 font-medium">{name}</span>
                <span className="tabular font-semibold text-income">+{money(total, cur)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 text-sm font-semibold shadow-card ring-1 ring-line/70">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`rounded-full py-2 transition ${
            value === v ? "bg-brand-gradient text-white shadow-float" : "text-ink-soft hover:text-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "income" | "danger" }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-line/60">
      <p className="text-[11px] text-ink-faint">{label}</p>
      <p
        className={`tabular mt-0.5 truncate text-sm font-semibold ${
          tone === "income" ? "text-income" : tone === "danger" ? "text-danger" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

// ── 年統計：12 個月的支出長條圖 ───────────────────────────
// 滑過 / 點一下顯示該月數字，再點一次（或點「查看」）進入該月統計
function MonthlyChart({
  year,
  data,
  currency,
  selected,
  onPick,
}: {
  year: string;
  data: MonthTotals[];
  currency: string;
  selected: string;
  onPick: (month: string) => void;
}) {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const byMonth = new Map(data.map((d) => [d.month, d]));
  const max = Math.max(0, ...data.map((d) => d.expense));
  const thisMonth = todayStr().slice(0, 7);

  const [active, setActive] = useState<string | null>(null);
  const shown = active ?? (selected.startsWith(year) ? selected : null);
  const shownData = shown ? byMonth.get(shown) : undefined;

  return (
    <section className={`${CARD} p-5`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">每月支出</h2>
        {max > 0 && <span className="tabular text-[11px] text-ink-faint">最高 {money(max, currency)}</span>}
      </div>

      {/* 目前指到的月份 */}
      <div className="mb-4 flex min-h-10 items-center justify-between gap-2 rounded-2xl bg-brand-50/70 px-3 py-2 text-sm ring-1 ring-brand-100">
        {shown ? (
          <>
            <span className="min-w-0 truncate">
              <span className="font-semibold">{Number(shown.slice(5))} 月</span>
              <span className="tabular ml-2 text-ink-soft">支出 {money(shownData?.expense ?? 0, currency)}</span>
              {shownData && shownData.income > 0 && (
                <span className="tabular ml-2 text-income">收入 {money(shownData.income, currency)}</span>
              )}
            </span>
            <button
              onClick={() => onPick(shown)}
              className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-brand-600 shadow-card ring-1 ring-brand-100 transition active:scale-95"
            >
              查看 ›
            </button>
          </>
        ) : (
          <span className="text-xs text-ink-faint">點長條查看各月份</span>
        )}
      </div>

      <div className="flex h-40 gap-1" onMouseLeave={() => setActive(null)}>
        {months.map((m) => {
          const expense = byMonth.get(m)?.expense ?? 0;
          const h = max > 0 ? (expense / max) * 100 : 0;
          const isShown = m === shown;
          const future = m > thisMonth;
          return (
            <button
              key={m}
              onMouseEnter={() => setActive(m)}
              onFocus={() => setActive(m)}
              onClick={() => (isShown ? onPick(m) : setActive(m))}
              aria-label={`${Number(m.slice(5))} 月支出 ${money(expense, currency)}`}
              className="group flex h-full flex-1 flex-col items-center gap-1.5"
            >
              <div className="flex w-full flex-1 items-end justify-center rounded-lg bg-slate-50 group-hover:bg-brand-50/70">
                <div
                  className={`w-full max-w-7 rounded-lg transition-[height] duration-500 ${
                    isShown ? "bg-brand-gradient shadow-float" : "bg-brand-200 group-hover:bg-brand-300"
                  }`}
                  style={{ height: expense > 0 ? `max(${h}%, 4px)` : "0" }}
                />
              </div>
              <span
                className={`tabular text-[10px] ${isShown ? "font-bold text-brand-600" : "text-ink-faint"} ${
                  future ? "opacity-50" : ""
                }`}
              >
                {Number(m.slice(5))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ── 底部導覽列 ───────────────────────────────────────────
function BottomNav({ tab, onTab, onAdd }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void }) {
  const item = (t: Tab, label: string, icon: React.ReactNode) => (
    <button
      onClick={() => onTab(t)}
      className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
        tab === t ? "text-brand-600" : "text-ink-faint hover:text-ink-soft"
      }`}
      aria-current={tab === t ? "page" : undefined}
    >
      {icon}
      {label}
    </button>
  );
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 12px)" }}
    >
      <div className="relative flex items-end rounded-[28px] bg-white/90 px-6 shadow-card ring-1 ring-line backdrop-blur-xl">
        {item("daily", "明細", <ListIcon />)}
        <div className="w-20" />
        {item("stats", "統計", <ChartIcon />)}
        <button
          onClick={onAdd}
          aria-label="新增紀錄"
          className="bg-brand-gradient absolute -top-6 left-1/2 grid size-15 -translate-x-1/2 place-items-center rounded-full text-white shadow-float ring-4 ring-canvas transition active:scale-90"
        >
          <PlusIcon />
        </button>
      </div>
    </nav>
  );
}

// ── 新增紀錄的底部彈出面板 ─────────────────────────────────
const EXAMPLES = ["午餐拉麵 180", "搭計程車 250", "昨天買衣服 1290", "領薪水 45000"];

function AddSheet({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (records: SavedRecord[], message?: string) => void;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      handleUnauthorized(res);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "發生錯誤");
      onAdded(data.records, data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "發生錯誤");
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <div
        className="animate-fade-in absolute inset-0 bg-slate-900/25 backdrop-blur-[2px]"
        onClick={loading ? undefined : onClose}
      />
      <form
        onSubmit={submit}
        className="animate-sheet-up relative w-full max-w-md rounded-t-[32px] bg-white p-5 shadow-[0_-10px_40px_-10px_rgb(22_24_39/0.2)]"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200" />
        <div className="mb-3 flex items-center gap-3">
          <span className="bg-brand-gradient grid size-10 place-items-center rounded-2xl text-lg text-white shadow-float">
            ✨
          </span>
          <div>
            <h2 className="text-lg leading-tight font-bold">記一筆</h2>
            <p className="text-xs text-ink-faint">用一句話描述，AI 會自動拆成多筆並分類</p>
          </div>
        </div>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="例如：今天午餐吃拉麵 180，晚上搭計程車 250"
          className="w-full resize-none rounded-2xl bg-slate-50 p-3.5 text-base ring-1 ring-line transition outline-none placeholder:text-ink-faint focus:bg-white focus:ring-2 focus:ring-brand-400"
        />
        <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5">
          {EXAMPLES.map((ex) => (
            <button
              type="button"
              key={ex}
              onClick={() => setText((t) => (t.trim() ? `${t.trim()}，${ex}` : ex))}
              className="shrink-0 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 ring-1 ring-brand-100 transition active:scale-95"
            >
              {ex}
            </button>
          ))}
        </div>
        {error && (
          <p className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-3 text-sm text-danger ring-1 ring-rose-100">{error}</p>
        )}
        <button
          type="submit"
          disabled={loading || !text.trim()}
          className="bg-brand-gradient mt-4 w-full rounded-2xl py-3.5 font-semibold text-white shadow-float transition active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
        >
          {loading ? "AI 分析中…" : "分析並記帳"}
        </button>
      </form>
    </div>
  );
}

// ── 圖示 ────────────────────────────────────────────────
function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={dir === "left" ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
