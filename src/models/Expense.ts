import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const ExpenseSchema = new Schema(
  {
    // 記帳人：每筆紀錄一定要有，沒有就無法存入
    userId: { type: Schema.Types.ObjectId, ref: "User", required: [true, "紀錄必須有記帳人"], index: true },
    rawText: { type: String, required: true }, // 使用者輸入的原始文字
    type: { type: String, enum: ["expense", "income"], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: "TWD" },
    category: { type: String, required: true },
    description: { type: String, required: true },
    date: { type: Date, required: true },
  },
  { timestamps: true }
);

export type Expense = InferSchemaType<typeof ExpenseSchema>;

// 開發模式熱重載會重跑這個檔案：先刪掉舊的 model 再註冊，
// 否則會沿用舊 schema（新加的欄位會被默默丟掉），也避免 OverwriteModelError
if (process.env.NODE_ENV !== "production" && mongoose.models.Expense) mongoose.deleteModel("Expense");

export const ExpenseModel: Model<Expense> =
  (mongoose.models.Expense as Model<Expense>) || mongoose.model<Expense>("Expense", ExpenseSchema);
