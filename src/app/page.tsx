import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import AuthScreen from "./AuthScreen";
import ExpenseApp from "./ExpenseApp";

// 讀 cookie（登入狀態）屬於請求當下才知道的資料，
// 開啟 Cache Components 時必須放在 Suspense 裡，外層的空殼才能先預先渲染。
export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <Gate />
    </Suspense>
  );
}

// 有登入就顯示記帳畫面，否則顯示登入 / 註冊
async function Gate() {
  const user = await getCurrentUser();
  return user ? <ExpenseApp user={{ name: user.name, email: user.email }} /> : <AuthScreen />;
}
