import dns from "node:dns";
import mongoose from "mongoose";

// 在開發模式下熱重載會重複執行模組，把連線快取在 global 上避免開出一堆連線
const globalForMongoose = globalThis as unknown as {
  mongooseConn?: Promise<typeof mongoose>;
};

// mongodb+srv:// 需要查詢 DNS SRV 紀錄。有些 Windows 環境 Node 使用的 DNS（例如 127.0.0.1）
// 不支援 SRV 查詢，會出現 querySrv ECONNREFUSED。遇到時改用公用 DNS 再試一次。
function isSrvLookupError(err: unknown) {
  const e = err as { syscall?: string; code?: string };
  return e?.syscall === "querySrv" && ["ECONNREFUSED", "ETIMEOUT", "ESERVFAIL"].includes(e.code ?? "");
}

async function connectWithDnsFallback(uri: string) {
  try {
    return await mongoose.connect(uri);
  } catch (err) {
    if (!isSrvLookupError(err)) throw err;
    console.warn(`[mongodb] SRV 查詢失敗（DNS: ${dns.getServers().join(", ")}），改用公用 DNS 重試`);
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
    return await mongoose.connect(uri);
  }
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("缺少環境變數 MONGODB_URI");

  if (!globalForMongoose.mongooseConn) {
    globalForMongoose.mongooseConn = connectWithDnsFallback(uri).catch((err) => {
      globalForMongoose.mongooseConn = undefined; // 失敗時允許下次重試
      throw err;
    });
  }
  return globalForMongoose.mongooseConn;
}
