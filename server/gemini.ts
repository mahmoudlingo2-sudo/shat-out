import { GoogleGenAI } from "@google/genai";

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Audio transcription and TTS models require v1beta explicitly.
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Live API (BidiGenerateContent) requires v1beta explicitly.
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

export const ALLOWED_TEXT_MODELS = new Set([
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
]);

export function resolveModel(requested?: string): string {
  if (requested && ALLOWED_TEXT_MODELS.has(requested)) {
    return requested;
  }
  return "gemini-helium";
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "مفتاح API غير صالح أو غير متوفر. يرجى التحقق من إعداده في لوحة الأسرار (Settings > Secrets).",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "تم تجاوز حد الاستخدام المؤقت. حاول مجدداً بعد لحظات أو اختر نموذجاً أسرع مثل الفائق السرعة.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: "النموذج المطلوب غير متاح حالياً. جرب التبديل إلى النموذج الافتراضي.",
    };
  }
  return {
    status: 500,
    message: rawMessage || "حدث خطأ أثناء معالجة الطلب.",
  };
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " [مقطع كود برمجي] ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]{1,3}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2200);
}

export function extractTextFromSummary(summary: unknown): string {
  if (!Array.isArray(summary)) return "";
  return summary
    .filter((c): c is { type: string; text?: string } => Boolean(c && typeof c === "object" && "type" in c && c.type === "text"))
    .map((c) => c.text ?? "")
    .join("");
}

export function extractCitationsFromSteps(steps: unknown[]): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const citations: Array<{ url: string; title?: string }> = [];

  for (const rawStep of steps) {
    if (!rawStep || typeof rawStep !== "object") continue;
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block.type !== "text" || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann.type === "url_citation" && typeof ann.url === "string" && !seen.has(ann.url)) {
          seen.add(ann.url);
          citations.push({ url: ann.url, title: ann.title });
        }
      }
    }
  }
  return citations;
}

export function safeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
