"use client";

import { useState } from "react";

type SavedRecord = {
  _id: string;
  type: "expense" | "income";
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: string;
};

export default function Home() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<SavedRecord[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || loading) return;

    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "發生錯誤");
      setRecords(data.records);
      setMessage(data.message ?? `已分析並儲存 ${data.records.length} 筆紀錄`);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "發生錯誤");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <main className="w-full max-w-xl space-y-6">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">AI 記帳本</h1>

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="例如：今天午餐吃拉麵 180，晚上搭計程車 250，昨天領薪水 45000"
            className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="rounded-lg bg-zinc-900 px-5 py-2 font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {loading ? "分析中…" : "分析並記帳"}
          </button>
        </form>

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
        {message && <p className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>}

        {records && records.length > 0 && (
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {records.map((r) => (
              <li key={r._id} className="flex items-center justify-between gap-4 p-3">
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">{r.description}</p>
                  <p className="text-xs text-zinc-500">
                    {r.category} · {new Date(r.date).toLocaleDateString("zh-TW")}
                  </p>
                </div>
                <span
                  className={`font-mono font-semibold ${
                    r.type === "income" ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {r.type === "income" ? "+" : "-"}
                  {r.amount.toLocaleString()} {r.currency}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
