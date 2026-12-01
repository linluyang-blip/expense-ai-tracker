import { connectDB } from "@/lib/mongodb";
import { hashPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { UserModel } from "@/models/User";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 註冊驗證碼：共同記帳本只讓知道驗證碼的人加入（目前先寫死）
const INVITE_CODE = "love";

// 註冊：POST { email, password, name, code }，驗證碼正確才能註冊，成功後直接登入
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "請求格式錯誤" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (code !== INVITE_CODE) return Response.json({ error: "驗證碼錯誤" }, { status: 403 });

  if (!EMAIL_RE.test(email)) return Response.json({ error: "Email 格式不正確" }, { status: 400 });
  if (password.length < 8) return Response.json({ error: "密碼至少需要 8 個字元" }, { status: 400 });
  if (password.length > 200) return Response.json({ error: "密碼太長" }, { status: 400 });
  if (!name || name.length > 50) return Response.json({ error: "請輸入名稱（50 字以內）" }, { status: 400 });

  try {
    await connectDB();
    // role 不從前端接收，一律是預設的 "user"
    const user = await UserModel.create({ email, password: await hashPassword(password), name });
    await createSession(String(user._id));
    return Response.json({ user: { id: String(user._id), email, name, role: user.role } }, { status: 201 });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return Response.json({ error: "這個 Email 已經註冊過了" }, { status: 409 });
    }
    console.error("[api/auth/register]", err);
    return Response.json({ error: "註冊失敗，請稍後再試" }, { status: 500 });
  }
}
