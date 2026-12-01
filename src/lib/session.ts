import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { UserModel, type Role } from "@/models/User";

// 登入狀態存在 httpOnly cookie 裡：<payload base64url>.<HMAC 簽章>
// payload 只有 userId 和到期時間；簽章確保使用者無法竄改。
const COOKIE_NAME = "session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 天

type Payload = { uid: string; exp: number }; // exp：Unix 秒

export type SessionUser = { id: string; email: string; name: string; role: Role };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("缺少環境變數 SESSION_SECRET（至少 32 字元）");
  return s;
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

function encode(payload: Payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data)}`;
}

function decode(token: string): Payload | null {
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = Buffer.from(sign(data));
  const actual = Buffer.from(sig);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString()) as Payload;
    if (typeof p.uid !== "string" || typeof p.exp !== "number") return null;
    return p.exp > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}

// 登入 / 註冊成功後呼叫（只能在 Route Handler 或 Server Function 裡）
export async function createSession(userId: string) {
  const token = encode({ uid: userId, exp: Math.floor(Date.now() / 1000) + MAX_AGE });
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true, // 前端 JS 讀不到，降低 XSS 偷 cookie 的風險
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function deleteSession() {
  (await cookies()).delete(COOKIE_NAME);
}

// 讀取目前登入的使用者；沒登入、cookie 無效或使用者已不存在都回傳 null
// 每次都查資料庫，所以刪除帳號或改 role 會立即生效
export async function getCurrentUser(): Promise<SessionUser | null> {
  // 檢查到期時間會用到 Date.now()；Cache Components 下要先標明這是「請求當下」才執行的程式
  await connection();
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const payload = token ? decode(token) : null;
  if (!payload) return null;

  await connectDB();
  const user = await UserModel.findById(payload.uid).select("email name role").lean();
  if (!user) return null;
  return { id: String(user._id), email: user.email, name: user.name, role: user.role as Role };
}

// API 用：沒登入就回 401
export async function requireUser(): Promise<SessionUser | Response> {
  const user = await getCurrentUser();
  return user ?? Response.json({ error: "請先登入" }, { status: 401 });
}
