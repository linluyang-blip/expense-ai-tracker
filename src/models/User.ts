import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

export const ROLES = ["user", "admin"] as const;
export type Role = (typeof ROLES)[number];

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true }, // scrypt 雜湊後的值，絕不存明碼
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ROLES, default: "user" }, // 註冊一律是 user，admin 需手動設定
  },
  { timestamps: true }
);

export type User = InferSchemaType<typeof UserSchema>;

// 開發模式熱重載會重跑這個檔案：先刪掉舊的 model 再註冊，
// 否則會沿用舊 schema（新加的欄位會被默默丟掉），也避免 OverwriteModelError
if (process.env.NODE_ENV !== "production" && mongoose.models.User) mongoose.deleteModel("User");

export const UserModel: Model<User> =
  (mongoose.models.User as Model<User>) || mongoose.model<User>("User", UserSchema);
