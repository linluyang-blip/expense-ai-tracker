import { analyzeText } from "@/lib/gemini";
import { connectDB } from "@/lib/mongodb";
import { requireUser } from "@/lib/session";
import { ExpenseModel } from "@/models/Expense";

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;

  let text: unknown;
  try {
    ({ text } = await request.json());
  } catch {
    return Response.json({ error: "請求格式錯誤" }, { status: 400 });
  }

  if (typeof text !== "string" || !text.trim()) {
    return Response.json({ error: "請輸入要分析的文字" }, { status: 400 });
  }

  try {
    const records = await analyzeText(text.trim());

    if (records.length === 0) {
      return Response.json({ records: [], message: "沒有辨識到任何收支" });
    }

    await connectDB();
    const saved = await ExpenseModel.insertMany(
      records.map((r) => ({ ...r, userId: user.id, rawText: text, date: new Date(r.date) }))
    );

    return Response.json({ records: saved.map((r) => ({ ...r.toObject(), recordedBy: user.name })) });
  } catch (err) {
    console.error("[api/analyze]", err);
    const message = err instanceof Error ? err.message : "未知錯誤";
    return Response.json({ error: `分析或儲存失敗：${message}` }, { status: 500 });
  }
}
