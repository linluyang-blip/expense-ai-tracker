import { deleteSession } from "@/lib/session";

// 登出：POST，清掉 session cookie
export async function POST() {
  await deleteSession();
  return Response.json({ ok: true });
}
