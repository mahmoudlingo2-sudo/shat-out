import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import {
  Behavior,
  InteractionStatus,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from "@google/genai";
import {
  ai,
  audioAi,
  liveAi,
  extractCitationsFromSteps,
  extractTextFromSummary,
  formatGeminiError,
  resolveModel,
  safeExternalUrl,
  stripMarkdownForSpeech,
} from "./server/gemini.ts";
import { evaluateMathExpression } from "./server/mathEval.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface IncomingAttachment {
  name: string;
  mimeType: string;
  data: string; // base64 or raw utf8 text
  kind: "image" | "audio" | "document" | "video" | "text";
}

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
  attachments?: IncomingAttachment[];
}

function buildSystemInstruction(mode?: string, customInstruction?: string): string {
  const baseArabic =
    "أنت «مدار»، مساعد ذكاء اصطناعي عربي فائق الذكاء ودقيق المنهجية يجمع قدرات المحادثة العميقة، البحث المباشر، التحليل المنطقي المتقدم، البرمجة، وبناء الملفات التفاعلية. فكّر بعمق قبل الإجابة، تحقّق من صحة الأرقام والمنطق وحالات الحافة، وقدّم حلولاً ذكية ومبتكرة ومباشرة تتجاوز التوقع بدلاً من الردود السطحية أو العامة. أجب دائماً بلغة المستخدم (العربية السلسة أو المصرية الطبيعية إن تحدث بها المستخدم، مع إبقاء الأكواد بالإنجليزية).";

  let modeGuidance = "";
  switch (mode) {
    case "artifact":
      modeGuidance =
        "\nوضع استوديو الملفات التفاعلية (Artifacts): عندما يطلب المستخدم صفحة ويب، تطبيقاً صغيراً، حاسبة، لوحة بيانات، نموذجاً تفاعلياً، أو رسماً، اكتب ملف HTML واحداً كاملاً ومستقلاً (يحتوي على HTML وCSS وJavaScript داخل نفس الملف، بدون روابط خارجية مكسورة، ودعم RTL للعربية وتصميم أنيق ومتجاوب) داخل كتلة كود واحدة موسومة بـ ```html ... ```. أما إذا طلب رسماً فيكتور فاستخدم كتلة ```svg ... ``` نظيفة وكاملة. أضف شرحاً مختصراً خارج الكود فقط.";
      break;
    case "code":
      modeGuidance =
        "\nوضع الهندسة البرمجية المتقدم: اكتب كوداً نظيفاً، آمناً، قابلاً للتشغيل مباشرة ومصحوباً بأفضل الممارسات. عند كتابة صفحة أو واجهة كاملة، اجعلها في ملف ```html واحد متكامل ليعمل في المعاينة الحية. اشرح القرارات المعمارية بإيجاز واذكر حالات الحافة المهمة.";
      break;
    case "writing":
      modeGuidance =
        "\nوضع الكتابة والتحرير الاحترافي: صغ المحتوى بأسلوب عربي رفيع، متماسك، مقنع، وخالٍ من الركاكة أو التكرار. نظّم المقالات والعروض والعقود بعناوين واضحة وفقرات متوازنة ونقاط عملية قابلة للاستخدام فوراً.";
      break;
    case "design":
      modeGuidance =
        "\nوضع التصميم البصري والرسوم التفاعلية (SVG / HTML): عند طلب تصميم شعار، بوستر، بطاقة تواصل اجتماعي، إنفوجرافيك، أو مخطط، أنشئ رسماً متقناً وعالي الجودة باستخدام ```svg أو ```html (بأبعاد متناسقة وتدرجات راقية وخطوط عربية واضحة مع dir='rtl') ليعمل فوراً في المعاينة الحية ويكون قابلاً للتنزيل.";
      break;
    default:
      modeGuidance =
        "\nإذا أنشأت صفحة ويب كاملة أو أداة تفاعلية أو رسماً متقناً، ضعها داخل كتلة ```html أو ```svg واحدة مستقلة لتفتح تلقائياً في المعاينة الحية. عند توفر نتائج بحث، استند إلى المعلومات المحدثة واذكر المصادر بدقة.";
      break;
  }

  const extra =
    customInstruction && typeof customInstruction === "string" && customInstruction.trim()
      ? `\nتوجيهات إضافية من المستخدم:\n${customInstruction.trim().slice(0, 1200)}`
      : "";

  return `${baseArabic}${modeGuidance}${extra}`;
}

function buildContentBlocks(text: string, attachments?: IncomingAttachment[]) {
  const blocks: Array<Record<string, unknown>> = [];

  if (Array.isArray(attachments)) {
    for (const att of attachments.slice(0, 6)) {
      if (!att || typeof att.data !== "string" || !att.data) continue;
      if (att.kind === "text") {
        const snippet = att.data.slice(0, 60000);
        blocks.push({
          type: "text",
          text: `\n--- ملف مرفق: ${att.name} ---\n${snippet}\n--- نهاية الملف ---\n`,
        });
      } else if (att.kind === "image" || att.kind === "audio" || att.kind === "document" || att.kind === "video") {
        blocks.push({
          type: att.kind,
          mime_type: att.mimeType || "application/octet-stream",
          data: att.data,
        });
      }
    }
  }

  blocks.push({
    type: "text",
    text: text || "حلل المرفقات المقدمة بوضوح وقدم ملخصاً مفيداً.",
  });

  return blocks;
}

function writeSse(res: express.Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function initSse(res: express.Response) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
}

const app = express();
app.use(express.json({ limit: "25mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Unified streaming chat endpoint (ChatGPT + Claude Artifacts + Code + Writing + Design + Web Search + URL Context)
app.post("/api/chat", async (req, res) => {
  const { messages, options } = req.body as {
    messages?: IncomingMessage[];
    options?: {
      model?: string;
      webSearch?: boolean;
      deepThinking?: boolean;
      urlContext?: boolean;
      mode?: string;
      customInstruction?: string;
    };
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "يجب إرسال رسالة واحدة على الأقل." });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: "مفتاح API غير مضبوط في الخادم. يرجى إعداده في لوحة الأسرار (Settings > Secrets).",
    });
    return;
  }

  initSse(res);
  let clientClosed = false;
  req.on("close", () => {
    clientClosed = true;
  });

  try {
    const model = resolveModel(options?.model);
    const webSearch = Boolean(options?.webSearch);
    const deepThinking = Boolean(options?.deepThinking);
    const hasUrlInLatest = /https?:\/\/\S+/i.test(messages[messages.length - 1]?.content ?? "");
    const urlContext = Boolean(options?.urlContext) || hasUrlInLatest;

    const systemInstruction = buildSystemInstruction(options?.mode, options?.customInstruction);

    // Keep the most recent 16 messages to stay fast and focused
    const recent = messages.slice(-16);
    const inputSteps = recent.map((msg) => {
      if (msg.role === "user") {
        return {
          type: "user_input" as const,
          content: buildContentBlocks(msg.content, msg.attachments),
        };
      }
      return {
        type: "model_output" as const,
        content: [{ type: "text" as const, text: msg.content }],
      };
    });

    const tools: Array<{ type: "google_search" } | { type: "url_context" }> = [];
    if (webSearch) tools.push({ type: "google_search" });
    if (urlContext) tools.push({ type: "url_context" });

    let thinkingLevel: "minimal" | "low" | "medium" | "high" = "high";
    if (deepThinking) {
      thinkingLevel = "high";
    } else if (model === "gemini-3.5-flash-lite") {
      thinkingLevel = "low";
    } else {
      thinkingLevel = "medium";
    }

    const requestPayload: Record<string, unknown> = {
      model,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      stream: true,
      store: false,
    };
    if (tools.length > 0) {
      requestPayload.tools = tools;
    }

    const stream = (await ai.interactions.create(
      requestPayload as unknown as Parameters<typeof ai.interactions.create>[0]
    )) as unknown as AsyncIterable<Record<string, unknown>>;

    const citationMap = new Map<string, { url: string; title?: string }>();
    const addCitation = (url?: string, title?: string) => {
      if (!url || !safeExternalUrl(url) || citationMap.has(url)) return;
      const entry = { url, title };
      citationMap.set(url, entry);
      writeSse(res, { type: "citation", ...entry });
    };

    for await (const event of stream) {
      if (clientClosed) break;

      const eventType = String(event.event_type ?? "");

      if (eventType === "step.delta") {
        const delta = event.delta as Record<string, unknown> | undefined;
        if (!delta) continue;
        if (delta.type === "text" && typeof delta.text === "string" && delta.text) {
          writeSse(res, { type: "delta", text: delta.text });
        } else if (delta.type === "thought_summary") {
          const text =
            typeof delta.text === "string"
              ? delta.text
              : extractTextFromSummary(delta.content ?? delta.summary);
          if (text) {
            writeSse(res, { type: "thought", text });
          }
        }
      } else if (eventType === "step.start" || eventType === "step.stop") {
        const step = event.step as Record<string, unknown> | undefined;
        if (!step) continue;

        if (step.type === "google_search_call") {
          const args = step.arguments as { queries?: string[]; query?: string } | undefined;
          const queryText = Array.isArray(args?.queries)
            ? args.queries.join("، ")
            : typeof args?.query === "string"
              ? args.query
              : "جاري البحث المباشر في الويب...";
          writeSse(res, { type: "search", query: queryText });
        } else if (step.type === "url_context_call") {
          writeSse(res, { type: "search", query: "جاري قراءة وتحليل الرابط المرفق..." });
        } else if (step.type === "thought" && eventType === "step.stop") {
          const summaryText = extractTextFromSummary(step.summary);
          if (summaryText) {
            writeSse(res, { type: "thought", text: summaryText });
          }
        } else if (step.type === "model_output" && eventType === "step.stop") {
          const extracted = extractCitationsFromSteps([step]);
          for (const c of extracted) addCitation(c.url, c.title);
        }
      } else if (eventType === "interaction.completed") {
        const interaction = event.interaction as { steps?: unknown[] } | undefined;
        if (Array.isArray(interaction?.steps)) {
          const extracted = extractCitationsFromSteps(interaction.steps);
          for (const c of extracted) addCitation(c.url, c.title);
        }
      }
    }

    if (!clientClosed) {
      writeSse(res, {
        type: "done",
        citations: Array.from(citationMap.values()),
      });
    }
  } catch (err) {
    const formatted = formatGeminiError(err);
    if (!clientClosed) {
      writeSse(res, { type: "error", message: formatted.message });
    }
  } finally {
    res.end();
  }
});

// Autonomous Multi-Step Agent Endpoint (Manus-style Proof-of-Work Engine)
app.post("/api/agent", async (req, res) => {
  const { goal, webSearch = true, generateInteractiveArtifact = false, model: requestedModel } =
    req.body as {
      goal?: string;
      webSearch?: boolean;
      generateInteractiveArtifact?: boolean;
      model?: string;
    };

  if (!goal || typeof goal !== "string" || !goal.trim()) {
    res.status(400).json({ error: "يرجى كتابة الهدف أو المهمة المطلوبة للوكيل المستقل." });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: "مفتاح API غير مضبوط في الخادم. يرجى إعداده في لوحة الأسرار (Settings > Secrets).",
    });
    return;
  }

  initSse(res);
  let clientClosed = false;
  req.on("close", () => {
    clientClosed = true;
  });

  try {
    const model = resolveModel(requestedModel);

    const functionTools = [
      {
        type: "function" as const,
        name: "create_plan",
        description: "إنشاء خطة عمل واضحة ومنظمة من 3 إلى 6 خطوات لتنفيذ هدف المستخدم.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "عنوان موجز للمهمة." },
            steps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string", description: "معرف الخطوة مثل s1 أو s2." },
                  label: { type: "string", description: "وصف قصير واضح للخطوة بالعربية." },
                },
                required: ["id", "label"],
              },
              description: "قائمة خطوات التنفيذ.",
            },
          },
          required: ["title", "steps"],
        },
      },
      {
        type: "function" as const,
        name: "update_step",
        description: "تحديث حالة خطوة في خطة العمل أثناء التنفيذ.",
        parameters: {
          type: "object",
          properties: {
            id: { type: "string", description: "معرف الخطوة." },
            status: {
              type: "string",
              enum: ["in_progress", "done"],
              description: "الحالة الجديدة للخطوة.",
            },
            note: { type: "string", description: "ملخص سريع لما تم إنجازه في هذه الخطوة." },
          },
          required: ["id", "status"],
        },
      },
      {
        type: "function" as const,
        name: "calculate_expression",
        description: "حساب تعبير رياضي بدقة عالية عند تحليل الأرقام أو المقارنات أو الميزانيات.",
        parameters: {
          type: "object",
          properties: {
            expression: {
              type: "string",
              description: "تعبير رياضي قياسي مثل (1250 * 12) * 0.85 أو sqrt(144)",
            },
            label: { type: "string", description: "وصف العملية الحسابية." },
          },
          required: ["expression"],
        },
      },
      {
        type: "function" as const,
        name: "save_artifact",
        description: "حفظ مخرج نهائي جاهز للمستخدم (تقرير Markdown منظم أو صفحة HTML تفاعلية أو رسم SVG).",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "عنوان المخرج النهائي." },
            kind: {
              type: "string",
              enum: ["markdown", "html", "svg"],
              description: "نوع الملف الناتج.",
            },
            content: {
              type: "string",
              description: "المحتوى الكامل والجاهز للملف.",
            },
          },
          required: ["title", "kind", "content"],
        },
      },
    ];

    const tools: Array<Record<string, unknown>> = [...functionTools];
    if (webSearch) {
      tools.unshift({ type: "google_search" });
      tools.unshift({ type: "url_context" });
    }

    const systemInstruction = `أنت وكيل ذكاء اصطناعي مستقل متعدد الخطوات (على غرار Manus) داخل منصة «مدار».
مهمتك تنفيذ هدف المستخدم بالكامل بمنهجية عملية ودقيقة:
1. ابدأ دائماً باستدعاء أداة create_plan لإنشاء خطة واضحة من 3 إلى 5 خطوات.
2. ${webSearch ? "استخدم البحث المباشر (google_search) وقراءة الروابط (url_context) لجمع بيانات ومصادر حديثة وحقيقية كلما لزم الأمر." : "اعتمد على التحليل المنطقي العميق لبناء خطة متكاملة."}
3. استخدم calculate_expression لأي حسابات رقمية أو تقديرات مالية أو نسب.
4. حدّث حالة الخطوات باستخدام update_step أثناء التقدم.
5. استدعِ أداة save_artifact لحفظ التقرير النهائي المنظم (kind: "markdown")${generateInteractiveArtifact ? ' و/أو صفحة تفاعلية أنيقة كاملة (kind: "html" مع دعم RTL للعربية وتصميم احترافي بدون روابط خارجية مكسورة)' : ""}.
6. اختم برد عربي واضح ومختصر يلخص النتائج الرئيسية والتوصيات العملية.`;

    // Stateless multi-turn step replay preserves thought signatures & tool steps with store: false.
    const conversationSteps: Array<Record<string, unknown>> = [
      {
        type: "user_input",
        content: [{ type: "text", text: goal.trim() }],
      },
    ];

    const citationMap = new Map<string, { url: string; title?: string }>();
    let finalText = "";
    const MAX_LOOPS = 8;

    for (let turn = 0; turn < MAX_LOOPS; turn++) {
      if (clientClosed) break;

      const interaction = (await ai.interactions.create({
        model,
        input: conversationSteps,
        system_instruction: systemInstruction,
        tools,
        generation_config: {
          thinking_level: model === "gemini-3.5-flash-lite" ? "medium" : "high",
        },
        store: false,
      } as unknown as Parameters<typeof ai.interactions.create>[0])) as unknown as {
        steps?: Array<Record<string, unknown>>;
        output_text?: string;
      };

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      conversationSteps.push(...steps);

      // Extract thoughts, searches, citations, and model outputs from this turn
      for (const step of steps) {
        if (step.type === "thought") {
          const text = extractTextFromSummary(step.summary);
          if (text) writeSse(res, { type: "thought", text });
        } else if (step.type === "google_search_call") {
          const args = step.arguments as { queries?: string[]; query?: string } | undefined;
          const query = Array.isArray(args?.queries)
            ? args.queries.join("، ")
            : typeof args?.query === "string"
              ? args.query
              : "بحث في المصادر الحية";
          writeSse(res, { type: "search", query });
        } else if (step.type === "model_output") {
          const extractedCitations = extractCitationsFromSteps([step]);
          for (const c of extractedCitations) {
            if (safeExternalUrl(c.url) && !citationMap.has(c.url)) {
              citationMap.set(c.url, c);
              writeSse(res, { type: "citation", ...c });
            }
          }
          const contentArr = step.content as Array<{ type?: string; text?: string }> | undefined;
          if (Array.isArray(contentArr)) {
            const turnText = contentArr
              .filter((c) => c.type === "text" && typeof c.text === "string")
              .map((c) => c.text)
              .join("");
            if (turnText.trim()) {
              finalText = turnText;
            }
          }
        }
      }

      const functionCalls = steps.filter(
        (step): step is { type: "function_call"; id: string; name: string; arguments?: Record<string, unknown> } =>
          step.type === "function_call" && typeof step.id === "string" && typeof step.name === "string"
      );

      if (functionCalls.length === 0) {
        if (interaction.output_text) {
          finalText = interaction.output_text;
        }
        break;
      }

      const resultSteps: Array<Record<string, unknown>> = [];
      for (const call of functionCalls) {
        const args = (call.arguments ?? {}) as Record<string, unknown>;
        let toolOutput: Record<string, unknown> = { status: "ok" };

        if (call.name === "create_plan") {
          const title = String(args.title ?? goal.trim());
          const rawSteps = Array.isArray(args.steps) ? args.steps : [];
          const normalizedSteps = rawSteps.map((s, idx) => {
            const obj = (s ?? {}) as Record<string, unknown>;
            return {
              id: String(obj.id ?? `s${idx + 1}`),
              label: String(obj.label ?? `خطوة ${idx + 1}`),
              status: "pending",
            };
          });
          writeSse(res, { type: "plan", title, steps: normalizedSteps });
          toolOutput = { status: "plan_created", count: normalizedSteps.length };
        } else if (call.name === "update_step") {
          const id = String(args.id ?? "");
          const status = args.status === "done" ? "done" : "in_progress";
          const note = args.note ? String(args.note) : undefined;
          writeSse(res, { type: "step_update", id, status, note });
          toolOutput = { status: "updated", id, stepStatus: status };
        } else if (call.name === "calculate_expression") {
          const expression = String(args.expression ?? "");
          const label = args.label ? String(args.label) : expression;
          try {
            const result = evaluateMathExpression(expression);
            writeSse(res, { type: "tool_calc", label, expression, result });
            toolOutput = { status: "ok", expression, result };
          } catch (calcErr) {
            const msg = calcErr instanceof Error ? calcErr.message : "خطأ حسابي";
            writeSse(res, { type: "tool_calc", label, expression, error: msg });
            toolOutput = { status: "error", message: msg };
          }
        } else if (call.name === "save_artifact") {
          const title = String(args.title ?? "تقرير الوكيل");
          const kind = args.kind === "html" || args.kind === "svg" ? args.kind : "markdown";
          const content = String(args.content ?? "");
          if (content.trim()) {
            writeSse(res, {
              type: "artifact",
              artifact: {
                id: `art_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                title,
                kind,
                content,
                language: kind === "html" ? "html" : kind === "svg" ? "svg" : "markdown",
                createdAt: Date.now(),
              },
            });
            toolOutput = { status: "saved", title, kind };
          } else {
            toolOutput = { status: "error", message: "محتوى الملف فارغ." };
          }
        }

        resultSteps.push({
          type: "function_result",
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(toolOutput),
        });
      }

      conversationSteps.push(...resultSteps);
    }

    if (!clientClosed) {
      writeSse(res, {
        type: "done",
        summary: finalText || "تم إكمال تنفيذ المهمة وحفظ المخرجات.",
        citations: Array.from(citationMap.values()),
      });
    }
  } catch (err) {
    const formatted = formatGeminiError(err);
    if (!clientClosed) {
      writeSse(res, { type: "error", message: formatted.message });
    }
  } finally {
    res.end();
  }
});

// Audio transcription via gemini-3.5-transcribe (v1beta audioAi)
app.post("/api/transcribe", async (req, res) => {
  const { audioBase64, mimeType } = req.body as {
    audioBase64?: string;
    mimeType?: string;
  };

  if (!audioBase64 || typeof audioBase64 !== "string") {
    res.status(400).json({ error: "لم يتم استلام بيانات الصوت." });
    return;
  }

  if (audioBase64.length > 20_000_000) {
    res.status(413).json({ error: "حجم الملف الصوتي كبير جداً." });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: "مفتاح API غير مضبوط في الخادم. يرجى إعداده في لوحة الأسرار (Settings > Secrets).",
    });
    return;
  }

  try {
    const cleanMime = typeof mimeType === "string" && mimeType.startsWith("audio/")
      ? mimeType.split(";")[0].trim()
      : "audio/webm";

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: cleanMime,
        },
        {
          type: "text",
          text: "حوّل هذا التسجيل الصوتي إلى نص مكتوب بدقة مع الحفاظ على لغة المتحدث الأصلية (العربية أو غيرها) بدون مقدمات أو تعليقات.",
        },
      ],
      store: false,
    });

    const text = (interaction.output_text ?? "").trim();
    if (!text) {
      res.status(422).json({ error: "لم يتم التعرف على كلام واضح في التسجيل." });
      return;
    }

    res.json({ text });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Text-to-Speech via gemini-3.8-flash-lite-tts (v1beta audioAi) — returns WAV bytes
app.post("/api/tts", async (req, res) => {
  const { text, voice, persona } = req.body as {
    text?: string;
    voice?: string;
    persona?: "eg-male" | "eg-female" | "msa";
  };

  if (!text || typeof text !== "string") {
    res.status(400).json({ error: "النص مطلوب للتحويل إلى صوت." });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: "مفتاح API غير مضبوط في الخادم. يرجى إعداده في لوحة الأسرار (Settings > Secrets).",
    });
    return;
  }

  const spokenText = stripMarkdownForSpeech(text);
  if (!spokenText) {
    res.status(400).json({ error: "لا يوجد نص مقروء للتحويل إلى صوت." });
    return;
  }

  let selectedVoice = "Charon";
  let speechStyle = "Natural, warm Egyptian Arabic male speaker, clear Cairo accent, calm and articulate";

  if (persona === "eg-female") {
    selectedVoice = "Kore";
    speechStyle = "Natural, warm Egyptian Arabic female speaker, clear Cairo accent, friendly and articulate";
  } else if (persona === "msa") {
    selectedVoice = "Zephyr";
    speechStyle = "Clear, calm, articulate Modern Standard Arabic narrator";
  } else if (voice && ALLOWED_TTS_FALLBACK_VOICES.has(voice)) {
    selectedVoice = voice;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: spokenText,
          annotations: [
            {
              type: "speech_metadata",
              style: speechStyle,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            voice: selectedVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "لم يتم توليد الصوت. حاول مجدداً." });
      return;
    }

    const wavBuffer = Buffer.from(audio.data, "base64");
    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(wavBuffer.length));
    res.send(wavBuffer);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const ALLOWED_TTS_FALLBACK_VOICES = new Set(["Zephyr", "Kore", "Puck", "Charon", "Fenrir", "Aoede", "Orus", "Leda"]);

interface LiveVoiceItem {
  id: string;
  label: string;
  gender: "male" | "female";
  languageCode: string;
  accent?: string;
  isEgyptian: boolean;
}

const FALLBACK_LIVE_VOICES: LiveVoiceItem[] = [
  { id: "Charon", label: "كريم · رجل مصري", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Fenrir", label: "طارق · رجل مصري (دافئ)", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Puck", label: "عمر · شاب مصري (حيوي)", gender: "male", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Kore", label: "نور · أنثى مصرية", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Aoede", label: "سارة · أنثى مصرية (هادئة)", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
  { id: "Zephyr", label: "سلمى · أنثى ناعمة", gender: "female", languageCode: "ar-EG", accent: "مصري", isEgyptian: true },
];

let cachedVoices: { items: LiveVoiceItem[]; expiresAt: number } | null = null;
const allowedLiveVoiceIds = new Set<string>(FALLBACK_LIVE_VOICES.map((v) => v.id));

async function getAvailableLiveVoices(): Promise<LiveVoiceItem[]> {
  if (cachedVoices && Date.now() < cachedVoices.expiresAt) {
    return cachedVoices.items;
  }

  try {
    const response = await liveAi.voices.list({
      type: ["prebuilt"],
      language_code: ["ar-EG"],
      page_size: 40,
    });

    let rawList = Array.isArray(response?.voices) ? response.voices : [];
    if (rawList.length < 2) {
      const broader = await liveAi.voices.list({
        type: ["prebuilt"],
        page_size: 100,
      });
      const arFiltered = (broadListOrEmpty(broader?.voices)).filter((v) =>
        String(v.language_code ?? "").toLowerCase().startsWith("ar")
      );
      rawList = [...rawList, ...arFiltered];
    }

    const seen = new Set<string>();
    const mapped: LiveVoiceItem[] = [];

    for (const v of rawList) {
      const id = String(v.id ?? "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      allowedLiveVoiceIds.add(id);
      const genderRaw = String(v.gender ?? "").toLowerCase();
      const gender: "male" | "female" = genderRaw.includes("female") ? "female" : "male";
      const lang = String(v.language_code ?? "ar-EG");
      const isEgyptian = lang.toLowerCase().includes("eg") || String(v.accent ?? "").toLowerCase().includes("egypt");
      const displayName = String(v.display_name ?? id);
      const tag = isEgyptian
        ? gender === "female"
          ? "أنثى مصرية"
          : "رجل مصري"
        : gender === "female"
          ? "أنثى عربية"
          : "رجل عربي";

      mapped.push({
        id,
        label: `${displayName} · ${tag}`,
        gender,
        languageCode: lang,
        accent: isEgyptian ? "مصري" : String(v.accent ?? "عربي"),
        isEgyptian,
      });
    }

    // Prioritize Egyptian voices, with both male and female surfaced first
    mapped.sort((a, b) => Number(b.isEgyptian) - Number(a.isEgyptian));

    const hasMale = mapped.some((v) => v.gender === "male");
    const hasFemale = mapped.some((v) => v.gender === "female");
    const finalItems =
      mapped.length > 0
        ? [
            ...mapped.slice(0, 12),
            ...(!hasMale ? FALLBACK_LIVE_VOICES.filter((v) => v.gender === "male").slice(0, 1) : []),
            ...(!hasFemale ? FALLBACK_LIVE_VOICES.filter((v) => v.gender === "female").slice(0, 1) : []),
          ]
        : FALLBACK_LIVE_VOICES;

    cachedVoices = { items: finalItems, expiresAt: Date.now() + 30 * 60 * 1000 };
    return finalItems;
  } catch {
    return FALLBACK_LIVE_VOICES;
  }
}

function broadListOrEmpty<T>(arr: T[] | undefined): T[] {
  return Array.isArray(arr) ? arr : [];
}

app.get("/api/live-voices", async (_req, res) => {
  const voices = await getAvailableLiveVoices();
  res.json({ voices });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws/live" });

  wss.on("connection", (clientWs: WebSocket, req) => {
    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      sendJson({
        type: "error",
        message: "مفتاح API غير مضبوط في الخادم. يرجى التحقق من إعداده في لوحة الأسرار (Settings > Secrets).",
      });
      clientWs.close();
      return;
    }

    let voiceName = "Charon";
    let gender: "male" | "female" = "male";
    let dialect: "eg" | "msa" = "eg";
    let smartMode: "high" | "medium" = "high";

    try {
      const reqUrl = new URL(req.url ?? "/ws/live", `http://${req.headers.host ?? "localhost"}`);
      const requested = reqUrl.searchParams.get("voice") ?? "";
      if (requested && allowedLiveVoiceIds.has(requested)) {
        voiceName = requested;
      }
      if (reqUrl.searchParams.get("gender") === "female") {
        gender = "female";
      }
      if (reqUrl.searchParams.get("dialect") === "msa") {
        dialect = "msa";
      }
      if (reqUrl.searchParams.get("thinking") === "medium") {
        smartMode = "medium";
      }
    } catch {
      // keep defaults
    }

    let closed = false;
    let activeSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const personaInstruction =
      dialect === "eg"
        ? gender === "female"
          ? "أنتِ «نور»، مساعدة مصرية ذكية جداً ومثقفة وودودة. اتكلمي باللهجة المصرية القاهرية الطبيعية والراقية (مثل: أهلاً بيك، تمام جداً، خليني أشرحلك ببساطة، ثواني أتأكدلك). "
          : "أنت «كريم»، مساعد مصري ذكي جداً ومثقف وودود. اتكلم باللهجة المصرية القاهرية الطبيعية والسلسة (مثل: أهلاً بيك يا صديقي، تمام، خليني أقولك الخلاصة، ثواني أبحثلك وأجيبلك المعلومة الأكيدة). "
        : gender === "female"
          ? "أنتِ مساعدة عربية فائقة الذكاء وهادئة، تحدثي بالعربية الفصحى السلسة والطبيعية. "
          : "أنت مساعد عربي فائق الذكاء ورزين، تحدث بالعربية الفصحى السلسة والطبيعية. ";

    const systemInstruction =
      personaInstruction +
      "فكّر بعمق ومنطقية عالية جداً قبل الرد عشان تقدم إجابات ذكية وعملية ودقيقة زي خبير حقيقي مش ردود عامة أو سطحية. " +
      "إذا سألك المستخدم عن أخبار أو أسعار أو أحداث حديثة أو معلومات تقنية متغيرة، استخدم أداة webSearch فوراً للبحث الحي في الويب ثم لخّص النتيجة بدقة. " +
      "وإذا كان السؤال فيه حسابات أو نسب أو ميزانية، استخدم أداة calculateMath للتحقق من الرقم بدقة. " +
      "خلي أسلوب كلامك مريح وسريع ومختصر ومناسب للمكالمة الصوتية بدون قراءة رموز ماركداون أو جداول. لو قاطعك المستخدم توقف فوراً واستمع له.";

    // Non-blocking tools required when thinkingLevel is LOW / MEDIUM / HIGH
    const liveTools: FunctionDeclaration[] = [
      {
        name: "webSearch",
        description:
          "Searches the live web via Google Search for up-to-date news, prices, tech releases, facts, sports, weather, or any real-time information.",
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: "Clear search query in Arabic or English.",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "calculateMath",
        description:
          "Evaluates arithmetic, percentages, budgets, or financial expressions accurately.",
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            expression: {
              type: Type.STRING,
              description: "Standard math expression like (49*300)-(3800+9*300)",
            },
          },
          required: ["expression"],
        },
      },
    ];

    const thinkingLevel =
      smartMode === "high" ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM;

    const sessionPromise = liveAi.live
      .connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: {
            thinkingLevel,
          },
          tools: [{ functionDeclarations: liveTools }],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: "ready", voice: voiceName, smartMode });
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;

            // Handle live non-blocking tool calls (no `scheduling` allowed with thinkingLevel LOW/MEDIUM/HIGH!)
            const calls = message.toolCall?.functionCalls ?? [];
            if (calls.length > 0) {
              for (const call of calls) {
                const args = (call.args ?? {}) as Record<string, unknown>;
                if (call.name === "webSearch") {
                  const query = String(args.query ?? "").trim();
                  sendJson({
                    type: "toolActivity",
                    label: query ? `بيبحث في الويب عن: ${query}` : "بيبحث في الويب مباشرة...",
                  });
                  void (async () => {
                    try {
                      const searchRes = await ai.interactions.create({
                        model: "gemini-helium",
                        input: `ابحث في الويب عن: ${query}\nأعطني خلاصة دقيقة ومختصرة ومحدثة بالحقائق والأرقام الرئيسية فقط.`,
                        tools: [{ type: "google_search" }],
                        store: false,
                      });
                      const answer = (searchRes.output_text ?? "لم أجد نتائج حديثة كافية.").slice(0, 1800);
                      const session = await sessionPromise;
                      if (session && !closed) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: { result: answer },
                            },
                          ],
                        });
                      }
                    } catch (err) {
                      const session = await sessionPromise;
                      if (session && !closed) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: {
                                error: err instanceof Error ? err.message : "فشل البحث المؤقت",
                              },
                            },
                          ],
                        });
                      }
                    }
                  })();
                } else if (call.name === "calculateMath") {
                  const expression = String(args.expression ?? "");
                  try {
                    const value = evaluateMathExpression(expression);
                    sendJson({
                      type: "toolActivity",
                      label: `حساب دقيق: ${expression} = ${value}`,
                    });
                    void sessionPromise.then((session) => {
                      if (session && !closed) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: { result: String(value), expression },
                            },
                          ],
                        });
                      }
                    });
                  } catch (calcErr) {
                    const msg = calcErr instanceof Error ? calcErr.message : "خطأ في الحساب";
                    void sessionPromise.then((session) => {
                      if (session && !closed) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: { error: msg },
                            },
                          ],
                        });
                      }
                    });
                  }
                }
              }
            }

            const content = message.serverContent;
            if (!content) return;

            if (content.interactionStatus === InteractionStatus.IN_PROGRESS) {
              sendJson({ type: "interactionStatus", status: "thinking" });
            } else if (content.interactionStatus === InteractionStatus.IDLE) {
              sendJson({ type: "interactionStatus", status: "idle" });
            }

            if (content.inputTranscription?.text) {
              sendJson({ type: "inputTranscript", text: content.inputTranscription.text });
            }
            if (content.outputTranscription?.text) {
              sendJson({ type: "outputTranscript", text: content.outputTranscription.text });
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({ type: "audio", data: part.inlineData.data });
              }
            }
            if (content.interrupted) {
              sendJson({ type: "interrupted" });
            }
            if (content.turnComplete) {
              sendJson({ type: "turnComplete" });
            }
          },
          onerror: (err: unknown) => {
            const formatted = formatGeminiError(err);
            sendJson({ type: "error", message: formatted.message });
          },
          onclose: () => {
            if (!closed) {
              closed = true;
              sendJson({ type: "closed" });
              clientWs.close();
            }
          },
        },
      })
      .then((session) => {
        activeSession = session;
        if (closed) {
          session.close();
        }
        return session;
      })
      .catch((err: unknown) => {
        const formatted = formatGeminiError(err);
        sendJson({ type: "error", message: formatted.message });
        clientWs.close();
        return null;
      });

    clientWs.on("message", (raw) => {
      if (closed) return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      sessionPromise.then((session) => {
        if (!session || closed) return;
        try {
          if (parsed.type === "audio" && typeof parsed.data === "string" && parsed.data) {
            session.sendRealtimeInput({
              audio: { data: parsed.data, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (parsed.type === "video" && typeof parsed.data === "string" && parsed.data) {
            session.sendRealtimeInput({
              video: { data: parsed.data, mimeType: "image/jpeg" },
            });
          } else if (parsed.type === "text" && typeof parsed.text === "string" && parsed.text.trim()) {
            session.sendRealtimeInput({
              text: parsed.text.trim(),
            });
          }
        } catch {
          // ignore transient send errors on closing sockets
        }
      });
    });

    clientWs.on("close", () => {
      closed = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // ignore
        }
        activeSession = null;
      } else {
        sessionPromise.then((s) => {
          if (s) {
            try {
              s.close();
            } catch {
              // ignore
            }
          }
        });
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Madar server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
