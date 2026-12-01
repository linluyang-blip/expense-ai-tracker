import { connection } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { monthRange, yearRange } from "@/lib/month";
import { requireUser } from "@/lib/session";
import { ExpenseModel } from "@/models/Expense";

export type MonthAmount = { month: string; total: number; count: number }; // month = "YYYY-MM"

export type CategoryStat = {
  category: string;
  total: number;
  count: number;
  byMonth: MonthAmount[]; // 這個分類每個月的金額（月份由舊到新，只列有紀錄的月）
};

export type MonthTotals = { month: string; expense: number; income: number };

export type CurrencyStats = {
  currency: string;
  expense: number;
  income: number;
  expenseCount: number;
  incomeCount: number;
  expenseByCategory: CategoryStat[]; // 由大到小
  incomeByCategory: CategoryStat[];
  byMonth: MonthTotals[]; // 每月收支（只列有紀錄的月，由舊到新）
};

export type StatsResponse = {
  period: string; // "YYYY-MM" 或 "YYYY"
  kind: "month" | "year";
  currencies: CurrencyStats[]; // 第一個是主要幣別（有 TWD 就是 TWD，否則筆數最多）
};

// 統計：
//   GET /api/stats?month=YYYY-MM  單月
//   GET /api/stats?year=YYYY      整年（另附每月收支）
// 由 MongoDB 依「幣別 × 收支 × 分類 × 月份」加總，不同幣別不會加在一起。
export async function GET(request: Request) {
  await connection(); // 資料隨時會變，每次請求都即時計算

  const user = await requireUser(); // 需要登入才能看
  if (user instanceof Response) return user;

  const params = new URL(request.url).searchParams;
  const year = params.get("year");
  const kind = year !== null ? "year" : "month";
  const period = year ?? params.get("month") ?? "";
  const range = kind === "year" ? yearRange(period) : monthRange(period);
  if (!range) {
    const msg = kind === "year" ? "year 格式需為 YYYY" : "month 格式需為 YYYY-MM";
    return Response.json({ error: msg }, { status: 400 });
  }

  try {
    await connectDB();
    const groups = await ExpenseModel.aggregate<{
      _id: { currency: string; type: "expense" | "income"; category: string; month: string };
      total: number;
      count: number;
    }>([
      // 共同記帳本：統計所有人的紀錄
      { $match: { date: { $gte: range.start, $lt: range.end } } },
      {
        $group: {
          _id: {
            currency: "$currency",
            type: "$type",
            category: "$category",
            month: { $dateToString: { format: "%Y-%m", date: "$date", timezone: "UTC" } },
          },
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.month": 1 } },
    ]);

    // 把扁平的分組結果整理成「幣別 → 分類 / 月份」
    const byCurrency = new Map<string, CurrencyStats>();
    for (const g of groups) {
      const { currency, type, category, month } = g._id;
      let s = byCurrency.get(currency);
      if (!s) {
        s = {
          currency,
          expense: 0,
          income: 0,
          expenseCount: 0,
          incomeCount: 0,
          expenseByCategory: [],
          incomeByCategory: [],
          byMonth: [],
        };
        byCurrency.set(currency, s);
      }

      const list = type === "expense" ? s.expenseByCategory : s.incomeByCategory;
      let cat = list.find((c) => c.category === category);
      if (!cat) {
        cat = { category, total: 0, count: 0, byMonth: [] };
        list.push(cat);
      }
      cat.total += g.total;
      cat.count += g.count;
      cat.byMonth.push({ month, total: g.total, count: g.count });

      let mt = s.byMonth.find((m) => m.month === month);
      if (!mt) {
        mt = { month, expense: 0, income: 0 };
        s.byMonth.push(mt);
      }
      mt[type] += g.total;

      if (type === "expense") {
        s.expense += g.total;
        s.expenseCount += g.count;
      } else {
        s.income += g.total;
        s.incomeCount += g.count;
      }
    }

    for (const s of byCurrency.values()) {
      s.expenseByCategory.sort((a, b) => b.total - a.total);
      s.incomeByCategory.sort((a, b) => b.total - a.total);
    }

    const currencies = [...byCurrency.values()].sort((a, b) => {
      if (a.currency === "TWD") return -1;
      if (b.currency === "TWD") return 1;
      return b.expenseCount + b.incomeCount - (a.expenseCount + a.incomeCount);
    });

    return Response.json({ period, kind, currencies } satisfies StatsResponse);
  } catch (err) {
    console.error("[api/stats]", err);
    const message = err instanceof Error ? err.message : "未知錯誤";
    return Response.json({ error: `統計失敗：${message}` }, { status: 500 });
  }
}
