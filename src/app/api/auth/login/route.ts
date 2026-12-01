import { connectDB } from "@/lib/mongodb";
import { verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { UserModel } from "@/models/User";

// 登入：POST { email, password }
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "請求格式錯誤" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return Response.json({ error: "請輸入 Email 和密碼" }, { status: 400 });

  try {
    await connectDB();
    const user = await UserModel.findOne({ email });
    // 不透露是 Email 不存在還是密碼錯，避免被拿來探測帳號
    if (!user || !(await verifyPassword(password, user.password))) {
      return Response.json({ error: "Email 或密碼錯誤" }, { status: 401 });
    }
    await createSession(String(user._id));
    return Response.json({ user: { id: String(user._id), email: user.email, name: user.name, role: user.role } });
  } catch (err) {
    console.error("[api/auth/login]", err);
    return Response.json({ error: "登入失敗，請稍後再試" }, { status: 500 });
  }
}
