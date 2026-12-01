import { getCurrentUser } from "@/lib/session";

// 目前登入的使用者：GET，沒登入回 { user: null }
export async function GET() {
  return Response.json({ user: await getCurrentUser() });
}
