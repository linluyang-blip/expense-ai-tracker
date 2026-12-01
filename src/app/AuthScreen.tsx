"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

type Mode = "login" | "register";

// 未登入時顯示的 Landing page：產品介紹 + 登入 / 註冊表單
// 登入或註冊成功後 cookie 已由 API 設好，refresh 讓伺服器重新判斷登入狀態
export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>("login");
  const authRef = useRef<HTMLDivElement>(null);

  // 導覽列 / CTA 按鈕：切換到指定模式並捲到表單
  function goAuth(m: Mode) {
    setMode(m);
    authRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => authRef.current?.querySelector("input")?.focus({ preventScroll: true }), 400);
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-canvas">
      {/* 背景光暈 */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(110_91_255/0.22),transparent)]" />
        <div className="absolute top-60 -left-40 size-[420px] rounded-full bg-[radial-gradient(closest-side,rgb(56_189_248/0.18),transparent)]" />
        <div className="absolute top-[640px] -right-40 size-[460px] rounded-full bg-[radial-gradient(closest-side,rgb(236_72_153/0.1),transparent)]" />
      </div>

      {/* 導覽列 */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2">
          <button
            onClick={() => goAuth("login")}
            className="hidden rounded-full px-4 py-2 text-sm font-semibold text-ink-soft transition hover:text-ink sm:block"
          >
            登入
          </button>
          <button
            onClick={() => goAuth("register")}
            className="bg-brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white shadow-float transition active:scale-95"
          >
            加入記帳本
          </button>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero：左邊介紹、右邊登入表單 */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:pt-12 lg:pb-24">
          <div className="animate-rise-in text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 shadow-card ring-1 ring-brand-100">
              <span className="bg-brand-gradient size-2 rounded-full" />
              Gemini AI 驅動的家庭共同記帳本
            </span>
            <h1 className="mt-6 text-[40px] leading-[1.15] font-extrabold tracking-tight sm:text-5xl lg:text-[58px]">
              說一句話，
              <br />
              <span className="bg-brand-gradient bg-clip-text text-transparent">帳就記好了</span>
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-ink-soft sm:text-lg lg:mx-0">
              「午餐拉麵 180，搭捷運 35」— AI 自動拆成多筆、判斷分類與日期。
              和家人、室友一起記，每筆都知道是誰記的，月底一眼看懂錢花去哪。
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <button
                onClick={() => goAuth("register")}
                className="bg-brand-gradient w-full rounded-2xl px-7 py-3.5 font-semibold text-white shadow-float transition hover:brightness-110 active:scale-[0.98] sm:w-auto"
              >
                免費加入記帳本 →
              </button>
              <button
                onClick={() => goAuth("login")}
                className="w-full rounded-2xl bg-white px-7 py-3.5 font-semibold text-ink shadow-card ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.98] sm:w-auto"
              >
                我已經有帳號
              </button>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-ink-soft lg:justify-start">
              {["一句話拆成多筆", "多人共同記帳", "月／年統計圖表"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckIcon />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div ref={authRef} id="auth" className="animate-rise-in mx-auto w-full max-w-md scroll-mt-24">
            <AuthCard mode={mode} onMode={setMode} />
          </div>
        </section>

        {/* 產品預覽：一句話 → AI 拆成多筆 */}
        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          <div className="overflow-hidden rounded-[36px] bg-white shadow-card ring-1 ring-line/70">
            <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-2 lg:p-14">
              <div>
                <p className="text-sm font-semibold text-brand-600">AI 自動整理</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">不用選分類、不用填表單</h2>
                <p className="mt-4 leading-relaxed text-ink-soft">
                  像傳訊息一樣把今天的花費打出來，AI 會辨識每一筆的金額、收支、分類與日期，
                  連「昨天」這種說法也看得懂。記錯了？再說一次就好。
                </p>
                <div className="mt-6 grid grid-cols-3 gap-3">
                  <Metric value="1 句" label="記下多筆" />
                  <Metric value="9 種" label="自動分類" />
                  <Metric value="即時" label="全員同步" />
                </div>
              </div>
              <DemoPreview />
            </div>
          </div>
        </section>

        {/* 功能特色 */}
        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold text-brand-600">為一起生活的人設計</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">一本帳，大家一起記</h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-3xl bg-white p-6 shadow-card ring-1 ring-line/70 transition hover:-translate-y-1 hover:ring-brand-200"
              >
                <span className={`grid size-12 place-items-center rounded-2xl text-2xl ring-1 ${f.tint}`}>{f.icon}</span>
                <h3 className="mt-5 text-lg font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 三步驟開始 */}
        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          <div className="bg-brand-gradient relative overflow-hidden rounded-[36px] px-6 py-12 text-white shadow-float sm:px-12">
            <div aria-hidden className="absolute -top-24 -right-16 size-72 rounded-full bg-white/15 blur-3xl" />
            <div aria-hidden className="absolute -bottom-28 -left-10 size-72 rounded-full bg-sky-300/30 blur-3xl" />
            <div className="relative">
              <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">三步驟開始記帳</h2>
              <ol className="mt-10 grid gap-4 md:grid-cols-3">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="rounded-3xl bg-white/12 p-6 ring-1 ring-white/25 backdrop-blur">
                    <span className="grid size-10 place-items-center rounded-full bg-white text-sm font-bold text-brand-600">
                      {i + 1}
                    </span>
                    <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-white/80">{s.desc}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-10 text-center">
                <button
                  onClick={() => goAuth("register")}
                  className="rounded-2xl bg-white px-8 py-3.5 font-semibold text-brand-700 shadow-lg transition hover:bg-brand-50 active:scale-[0.98]"
                >
                  現在就加入
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 border-t border-line px-5 py-8 text-sm text-ink-faint sm:flex-row sm:px-8">
        <Logo small />
        <p>© {new Date().getFullYear()} Lin的AI家庭記帳本・一句話記帳，全家一起管理花費</p>
      </footer>
    </div>
  );
}

const FEATURES = [
  { icon: "💬", title: "一句話記帳", desc: "用自然語言描述，AI 自動拆成多筆並判斷分類、日期與幣別。", tint: "bg-brand-50 ring-brand-100" },
  { icon: "👨‍👩‍👧", title: "共同記帳本", desc: "所有成員看到同一本帳，每筆紀錄都標示是誰記的。", tint: "bg-sky-50 ring-sky-100" },
  { icon: "📊", title: "月／年統計", desc: "分類花費比例、每月支出長條圖，點一下就能看細節。", tint: "bg-emerald-50 ring-emerald-100" },
  { icon: "🔒", title: "安全私密", desc: "憑驗證碼才能加入，密碼經過加密，登入狀態安全保存。", tint: "bg-amber-50 ring-amber-100" },
];

const STEPS = [
  { title: "取得驗證碼", desc: "向記帳本的成員索取加入用的驗證碼。" },
  { title: "建立帳號", desc: "填寫名稱、Email、密碼與驗證碼，馬上完成註冊。" },
  { title: "說一句話記帳", desc: "按下「＋」輸入今天的花費，AI 幫你整理好。" },
];

// ── 登入 / 註冊表單 ─────────────────────────────────────
function AuthCard({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = submitting || refreshing;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "register" ? { email, password, name, code } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "發生錯誤");
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "發生錯誤");
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(m: Mode) {
    onMode(m);
    setError(null);
  }

  return (
    <div className="relative">
      <div aria-hidden className="bg-brand-gradient absolute -inset-3 rounded-[40px] opacity-15 blur-2xl" />
      <div className="relative rounded-[32px] bg-white p-6 shadow-card ring-1 ring-line/70 sm:p-8">
        <h2 className="text-2xl font-bold tracking-tight">{mode === "login" ? "歡迎回來 👋" : "加入記帳本 ✨"}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {mode === "login" ? "登入後繼續和大家一起記帳" : "需要成員提供的驗證碼才能加入"}
        </p>

        <div className="mt-6 mb-5 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1 text-sm font-semibold">
          {(
            [
              ["login", "登入"],
              ["register", "註冊"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={`rounded-full py-2 transition ${
                mode === m ? "bg-white text-brand-700 shadow-card" : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <Field label="名稱">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={50}
                autoComplete="name"
                placeholder="你的名字"
                className={INPUT}
              />
            </Field>
          )}
          <Field label="Email">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              className={INPUT}
            />
          </Field>
          <Field label="密碼">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === "register" ? 8 : undefined}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              placeholder={mode === "register" ? "至少 8 個字元" : "輸入密碼"}
              className={INPUT}
            />
          </Field>
          {mode === "register" && (
            <Field label="驗證碼" hint="向記帳本成員索取">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoComplete="off"
                autoCapitalize="none"
                placeholder="輸入驗證碼"
                className={INPUT}
              />
            </Field>
          )}

          {error && (
            <p className="animate-fade-in rounded-2xl bg-rose-50 px-3.5 py-3 text-sm text-danger ring-1 ring-rose-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="bg-brand-gradient w-full rounded-2xl py-3.5 font-semibold text-white shadow-float transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? "處理中…" : mode === "login" ? "登入" : "建立帳號"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-soft">
          {mode === "login" ? "還沒有帳號？" : "已經有帳號了？"}
          <button
            type="button"
            onClick={() => switchMode(mode === "login" ? "register" : "login")}
            className="ml-1 font-semibold text-brand-600 hover:underline"
          >
            {mode === "login" ? "立即註冊" : "前往登入"}
          </button>
        </p>
      </div>
    </div>
  );
}

const INPUT =
  "w-full rounded-2xl bg-slate-50 px-4 py-3 text-base ring-1 ring-line transition outline-none placeholder:text-ink-faint focus:bg-white focus:ring-2 focus:ring-brand-400";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-xs font-semibold text-ink-soft">
        {label}
        {hint && <span className="font-normal text-ink-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

// ── 產品預覽：示意「一句話 → 拆成多筆」──────────────────────
const DEMO_ROWS = [
  { icon: "🍜", tint: "bg-orange-50 ring-orange-100", desc: "午餐拉麵", cat: "餐飲", who: "小明", amount: "-$180", isNew: true },
  { icon: "🚇", tint: "bg-sky-50 ring-sky-100", desc: "搭捷運", cat: "交通", who: "小明", amount: "-$35", isNew: true },
  { icon: "🎮", tint: "bg-violet-50 ring-violet-100", desc: "看電影", cat: "娛樂", who: "小華", amount: "-$320", isNew: false },
];

function DemoPreview() {
  return (
    <div className="relative mx-auto w-full max-w-sm sm:pb-24" aria-label="記帳畫面示意">
      {/* 使用者輸入的訊息泡泡 */}
      <div className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-brand-gradient px-4 py-3 text-sm font-medium text-white shadow-float">
        午餐拉麵 180，搭捷運 35
      </div>
      <div className="my-3 flex items-center justify-center gap-2 text-xs font-semibold text-brand-600">
        <span className="h-px w-10 bg-brand-200" />✨ AI 拆成 2 筆，加入共同記帳本<span className="h-px w-10 bg-brand-200" />
      </div>
      {/* 拆好的紀錄 */}
      <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line">
        {DEMO_ROWS.map((r) => (
          <li key={r.desc} className={`flex items-center gap-3 px-4 py-3 ${r.isNew ? "bg-brand-50/50" : ""}`}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-2xl text-lg ring-1 ${r.tint}`}>{r.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                {r.desc}
                {r.isNew && (
                  <span className="rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] text-brand-700">新增</span>
                )}
              </p>
              <p className="text-xs text-ink-faint">
                {r.cat} · {r.who} 記
              </p>
            </div>
            <span className="tabular text-sm font-semibold">{r.amount}</span>
          </li>
        ))}
      </ul>
      {/* 浮動的統計小卡 */}
      <div className="absolute bottom-0 -left-6 hidden rounded-2xl bg-white px-4 py-3 shadow-card ring-1 ring-line sm:block">
        <p className="text-[11px] text-ink-faint">本月支出</p>
        <p className="tabular text-lg font-bold">$12,480</p>
        <div className="mt-1.5 flex h-6 items-end gap-1">
          {[40, 65, 35, 80, 55, 100, 70].map((h, i) => (
            <span
              key={i}
              className={`w-2 rounded-sm ${i === 5 ? "bg-brand-gradient" : "bg-brand-200"}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-3 text-center ring-1 ring-line/60">
      <p className="text-xl font-bold text-brand-600">{value}</p>
      <p className="mt-0.5 text-xs text-ink-soft">{label}</p>
    </div>
  );
}

function Logo({ small }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`bg-brand-gradient grid place-items-center text-white shadow-float ${
          small ? "size-7 rounded-lg text-sm" : "size-9 rounded-xl text-lg"
        }`}
      >
        🧾
      </span>
      <span className={`font-bold tracking-tight text-ink ${small ? "text-sm" : "text-base sm:text-lg"}`}>Lin的AI家庭記帳本</span>
    </span>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-income" aria-hidden>
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15" />
      <path d="M8 12.5l2.5 2.5L16 9.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
