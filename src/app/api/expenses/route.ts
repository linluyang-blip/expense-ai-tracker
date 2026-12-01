import { connection } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { monthRange } from "@/lib/month";
import { ExpenseModel } from "@/models/Expense";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const MONTH_MAX = 2000; // 單月上限，避免意外撈太多

// 取得紀錄：依消費日期新到舊，同一天再依建立時間新到舊
//   ?month=YYYY-MM  → 該月份全部紀錄
//   ?limit=N        → 最近 N 筆（未指定 month 時）
export async function GET(request: Request) {
  await connection(); // 資料隨時會變，明確要求每次請求都即時查詢，不要預先渲染

  const params = new URL(request.url).searchParams;
  const month = params.get("month");

  let filter = {};
  let limit: number;

  if (month !== null) {
    const range = monthRange(month);
    if (!range) return Response.json({ error: "month 格式需為 YYYY-MM" }, { status: 400 });
    filter = { date: { $gte: range.start, $lt: range.end } };
    limit = MONTH_MAX;
  } else {
    const limitParam = Number(params.get("limit"));
    limit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, MAX_LIMIT) : DEFAULT_LIMIT;
  }

  try {
    await connectDB();
    const records = await ExpenseModel.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
      .select("-rawText -__v")
      .lean();

    return Response.json({ records });
  } catch (err) {
    console.error("[api/expenses]", err);
    const message = err instanceof Error ? err.message : "未知錯誤";
    return Response.json({ error: `讀取紀錄失敗：${message}` }, { status: 500 });
  }
}
