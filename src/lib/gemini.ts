import { GoogleGenAI } from "@google/genai";

export const CATEGORIES = [
  "餐飲",
  "交通",
  "購物",
  "娛樂",
  "居住",
  "醫療",
  "教育",
  "薪資",
  "其他",
] as const;

export type ParsedRecord = {
  type: "expense" | "income";
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
};

const responseSchema = {
  type: "object",
  properties: {
    records: {
      type: "array",
      description: "從文字中辨識出的每一筆收支",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["expense", "income"] },
          amount: { type: "number", description: "金額，正數" },
          currency: { type: "string", description: "ISO 幣別代碼，未提及則為 TWD" },
          category: { type: "string", enum: [...CATEGORIES] },
          description: { type: "string", description: "簡短的項目說明" },
          date: { type: "string", description: "YYYY-MM-DD 格式" },
        },
        required: ["type", "amount", "currency", "category", "description", "date"],
      },
    },
  },
  required: ["records"],
};

let client: GoogleGenAI | null = null;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("缺少環境變數 GEMINI_API_KEY");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// 503（模型忙碌）/ 429（流量限制）屬於暫時性錯誤，值得重試
function isTransient(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return /"code":\s*(503|429)|UNAVAILABLE|RESOURCE_EXHAUSTED/.test(msg);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 主模型重試幾次，還是忙碌就改用備用模型
async function generateWithFallback(
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">
) {
  const primary = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const fallback = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  const attempts = [primary, primary, fallback, fallback];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    try {
      return await getClient().models.generateContent({ ...params, model: attempts[i] });
    } catch (err) {
      lastErr = err;
      if (!isTransient(err)) throw err;
      console.warn(`[gemini] ${attempts[i]} 暫時無法使用，第 ${i + 1} 次嘗試失敗`);
      if (i < attempts.length - 1) await sleep(500 * (i + 1));
    }
  }
  throw lastErr;
}

export async function analyzeText(text: string): Promise<ParsedRecord[]> {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

  const response = await generateWithFallback({
    contents: text,
    config: {
      systemInstruction: `你是記帳助理。從使用者的文字中擷取所有收入與支出，一筆一筆列出。
今天是 ${today}（台北時間），「昨天」「上週五」等相對日期請換算成實際日期；沒提到日期就用今天。
如果文字中沒有任何收支，回傳空陣列。`,
      responseMimeType: "application/json",
      responseJsonSchema: responseSchema,
    },
  });

  const parsed = JSON.parse(response.text ?? "{}") as { records?: ParsedRecord[] };
  return parsed.records ?? [];
}
