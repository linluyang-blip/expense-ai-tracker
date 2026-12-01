import { Suspense } from "react";
import ExpenseApp from "./ExpenseApp";

// ExpenseApp 會讀取「今天」的日期；放在 Suspense 裡，讓 Next.js 在請求時才渲染，
// 而不是在預先渲染（prerender）時就把日期寫死。
export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-zinc-100 dark:bg-zinc-950" />}>
      <ExpenseApp />
    </Suspense>
  );
}
