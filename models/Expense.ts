import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const ExpenseSchema = new Schema(
  {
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

// 熱重載時避免 OverwriteModelError
export const ExpenseModel: Model<Expense> =
  (mongoose.models.Expense as Model<Expense>) ||
  mongoose.model<Expense>("Expense", ExpenseSchema);
