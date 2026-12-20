import { useEffect, useRef, useState } from "react";
import {
  AlignRight,
  ArrowUp,
  AudioLines,
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Languages,
  ListChecks,
  Loader2,
  Mail,
  Mic,
  MicOff,
  Paperclip,
  PenLine,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  ArtifactItem,
  Attachment,
  ChatMessage,
  Citation,
  ModelId,
  StudioMode,
} from "../types";
import { MODEL_OPTIONS } from "../types";
import { formatFileSize } from "../lib/artifacts";
import { MarkdownView } from "./MarkdownView";

interface ChatWorkspaceProps {
  variant: "chat" | "studio";
  studioMode: StudioMode;
  onChangeStudioMode: (mode: StudioMode) => void;
  messages: ChatMessage[];
  isStreaming: boolean;
  onSendMessage: (
    text: string,
    attachments: Attachment[],
    options: { model: ModelId; webSearch: boolean; deepThinking: boolean }
  ) => void;
  onStopStreaming: () => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onSaveMessageAsDoc: (content: string) => void;
  onOpenLiveVoice: () => void;
  voicePersona: "eg-male" | "eg-female";
  activeArtifactsById: Map<string, ArtifactItem>;
}

const CHAT_STARTERS = [
  {
    title: "بحث ومقارنة مباشرة",
    prompt: "ابحث عن أبرز تطورات الذكاء الاصطناعي المجاني في 2026 ولخّص أهم الأدوات مع المصادر في جدول مقارن.",
  },
  {
    title: "بناء أداة ويب تفاعلية",
    prompt: "اصنع لي حاسبة ميزانية شهرية تفاعلية بالعربية داخل ملف HTML واحد مع رسم بياني وتخزين تلقائي.",
  },
  {
    title: "خطة محتوى وتسويق",
    prompt: "اكتب خطة تسويق ومحتوى لمدة 30 يوماً لإطلاق متجر إلكتروني لمنتجات القهوة المختصة.",
  },
  {
    title: "تحليل عميق وتبسيط",
    prompt: "اشرح لي الفرق بين الذكاء الاصطناعي التوليدي والوكلاء المستقلين بأسلوب مبسط مع أمثلة عملية.",
  },
];

const STUDIO_STARTERS: Record<StudioMode, Array<{ title: string; prompt: string }>> = {
  artifact: [
    {
      title: "لوحة متابعة مهام",
      prompt: "أنشئ لوحة كانبان تفاعلية لإدارة المهام اليومية بالعربية في ملف HTML واحد مع إضافة وحذف وتحريك المهام.",
    },
    {
      title: "مؤقت تركيز بومودورو",
      prompt: "صمم مؤقت بومودورو أنيق بالعربية مع إحصاء الجلسات المكتملة وقائمة مهام سريعة في ملف HTML واحد.",
    },
  ],
  code: [
    {
      title: "بناء API متكامل",
      prompt: "اكتب خادم REST API نظيف بـ TypeScript وExpress لإدارة قائمة مهام مع التحقق من المدخلات ومعالجة الأخطاء.",
    },
    {
      title: "مراجعة وتحسين كود",
      prompt: "أشرح كيف أُحسّن أداء تطبيق React كبير وأقلل إعادة التصيير غير الضرورية مع أمثلة عملية واضحة.",
    },
  ],
  writing: [
    {
      title: "عرض عمل احترافي",
      prompt: "اكتب عرض سعر وخطة تنفيذ احترافية لتطوير موقع تعريفي ومتجر بسيط لشركة استشارات.",
    },
    {
      title: "مقال تحليلي متكامل",
      prompt: "اكتب مقالاً عربياً رصيناً بعنوان: كيف تعيد أدوات الذكاء الاصطناعي تشكيل العمل الحر خلال السنوات القادمة.",
    },
  ],
  design: [
    {
      title: "شعار وهوية SVG",
      prompt: "صمم شعار فيكتور SVG أنيق وعصري لعلامة تقنية عربية اسمها «أفق» بدرجات الزمردي والكحلي.",
    },
    {
      title: "بطاقة إنفوجرافيك",
      prompt: "أنشئ إنفوجرافيك فيكتور SVG واضح ومرتب بالعربية يشرح 4 خطوات لتعلم البرمجة من الصفر.",
    },
  ],
};

const STUDIO_TABS: Array<{ id: StudioMode; label: string }> = [
  { id: "artifact", label: "ملفات تفاعلية" },
  { id: "code", label: "برمجة وهندسة" },
  { id: "writing", label: "كتابة وتحرير" },
  { id: "design", label: "تصميم SVG" },
];

const QUICK_TEMPLATES: Array<{
  id: string;
  label: string;
  icon: typeof PenLine;
  prefix: string;
  emptyPrompt: string;
}> = [
  {
    id: "article",
    label: "كتابة مقال",
    icon: PenLine,
    prefix: "اكتب مقالاً عربياً احترافياً ومنظماً بعناوين واضحة ومقدمة جذابة وخاتمة عملية حول الموضوع التالي:",
    emptyPrompt:
      "اكتب مقالاً عربياً احترافياً ومنظماً بعناوين واضحة ومقدمة جذابة وخاتمة عملية حول: ",
  },
  {
    id: "summarize",
    label: "تلخيص نص",
    icon: AlignRight,
    prefix: "لخّص النص التالي في نقاط مركزة وواضحة مع إبراز أهم الأفكار والنتائج العملية:",
    emptyPrompt:
      "لخّص النص التالي في نقاط مركزة وواضحة مع إبراز أهم الأفكار والنتائج العملية:\n\n",
  },
  {
    id: "code-review",
    label: "مراجعة كود برمجي",
    icon: Code2,
    prefix: "راجع الكود البرمجي التالي بدقة، واذكر الأخطاء المحتملة، الثغرات، وتحسينات الأداء مع نسخة محسّنة:",
    emptyPrompt:
      "راجع الكود البرمجي التالي بدقة، واذكر الأخطاء المحتملة وتحسينات الأداء مع تقديم نسخة محسّنة:\n\n```\n\n```",
  },
  {
    id: "translate",
    label: "ترجمة احترافية",
    icon: Languages,
    prefix: "ترجم النص التالي ترجمة احترافية دقيقة تحافظ على المعنى والأسلوب الطبيعي:",
    emptyPrompt:
      "ترجم النص التالي ترجمة احترافية دقيقة تحافظ على المعنى والأسلوب الطبيعي:\n\n",
  },
  {
    id: "email",
    label: "بريد رسمي",
    icon: Mail,
    prefix: "اكتب رسالة بريد إلكتروني رسمية ومهذبة ومختصرة بخصوص:",
    emptyPrompt: "اكتب رسالة بريد إلكتروني رسمية ومهذبة ومختصرة بخصوص: ",
  },
  {
    id: "plan",
    label: "خطة عمل",
    icon: ListChecks,
    prefix: "ضع خطة عمل عملية مقسمة إلى خطوات واضحة ومرتبة زمنياً لتحقيق الهدف التالي:",
    emptyPrompt:
      "ضع خطة عمل عملية مقسمة إلى خطوات واضحة ومرتبة زمنياً لتحقيق: ",
  },
];

export function ChatWorkspace({
  variant,
  studioMode,
  onChangeStudioMode,
  messages,
  isStreaming,
  onSendMessage,
  onStopStreaming,
  onOpenArtifact,
  onSaveMessageAsDoc,
  onOpenLiveVoice,
  voicePersona,
  activeArtifactsById,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [model, setModel] = useState<ModelId>("gemini-helium");
  const [webSearch, setWebSearch] = useState(variant === "chat");
  const [deepThinking, setDeepThinking] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setWebSearch(variant === "chat");
    setDeepThinking(true);
  }, [variant]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      }
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const loaded: Attachment[] = [];

    for (const file of files.slice(0, 4)) {
      if (file.size > 12 * 1024 * 1024) {
        setVoiceError(`حجم الملف «${file.name}» يتجاوز 12 ميجابايت.`);
        continue;
      }

      const isText =
        file.type.startsWith("text/") ||
        /\.(ts|tsx|js|jsx|json|py|md|csv|html|css|xml|yaml|yml|sql|txt)$/i.test(file.name);

      if (isText) {
        const text = await file.text();
        loaded.push({
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || "text/plain",
          size: file.size,
          data: text,
          kind: "text",
        });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
          reader.readAsDataURL(file);
        });
        const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        const kind: Attachment["kind"] = file.type.startsWith("image/")
          ? "image"
          : file.type.startsWith("audio/")
            ? "audio"
            : file.type.startsWith("video/")
              ? "video"
              : "document";

        loaded.push({
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || (kind === "document" ? "application/pdf" : "application/octet-stream"),
          size: file.size,
          data: base64,
          kind,
          previewUrl: kind === "image" ? dataUrl : undefined,
        });
      }
    }

    setAttachments((prev) => [...prev, ...loaded].slice(0, 6));
    e.target.value = "";
  };

  const toggleRecording = async () => {
    setVoiceError(null);
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(new Error("تعذر قراءة التسجيل"));
            reader.readAsDataURL(blob);
          });
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || "audio/webm" }),
          });
          const json = (await res.json()) as { text?: string; error?: string };
          if (!res.ok || !json.text) {
            setVoiceError(json.error || "تعذر تحويل الصوت إلى نص.");
          } else {
            setInput((prev) => (prev ? `${prev} ${json.text}` : json.text!));
            textareaRef.current?.focus();
          }
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : "خطأ في الاتصال بخدمة الصوت.");
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setVoiceError("يرجى السماح بالوصول إلى الميكروفون من المتصفح.");
    }
  };

  const handleToggleTts = async (msg: ChatMessage) => {
    setVoiceError(null);
    if (playingMessageId === msg.id) {
      activeAudioRef.current?.pause();
      setPlayingMessageId(null);
      return;
    }

    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      setPlayingMessageId(null);
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }

    setLoadingAudioId(msg.id);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.content, persona: voicePersona }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || "تعذر تشغيل الصوت حالياً.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      activeAudioUrlRef.current = url;
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      audio.onended = () => setPlayingMessageId(null);
      audio.onerror = () => {
        setPlayingMessageId(null);
        setVoiceError("تعذر تشغيل الملف الصوتي.");
      };
      setPlayingMessageId(msg.id);
      await audio.play();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "تعذر توليد الصوت.");
    } finally {
      setLoadingAudioId(null);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStreaming) return;
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;
    onSendMessage(trimmed, attachments, { model, webSearch, deepThinking });
    setInput("");
    setAttachments([]);
  };

  const toggleThought = (id: string) => {
    setExpandedThoughts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const starters = variant === "studio" ? STUDIO_STARTERS[studioMode] : CHAT_STARTERS;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white dark:bg-[#0B1120]">
      {/* Studio sub-toolbar */}
      {variant === "studio" && (
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto max-w-full">
              {STUDIO_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeStudioMode(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    studioMode === t.id
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              تفتح الصفحات والرسوم تلقائياً في المعاينة الحية
            </p>
          </div>
        </div>
      )}

      {/* Scrollable conversation area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="py-10 sm:py-16">
              <h1
                className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3"
                style={{ textWrap: "balance" }}
              >
                {variant === "studio"
                  ? "استوديو البرمجة والملفات التفاعلية"
                  : "كيف أساعدك اليوم في مدار؟"}
              </h1>
              <p className="text-[15px] text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed mb-8">
                {variant === "studio"
                  ? "اكتب ما تريد بناءه أو تحريره أو تصميمه، وسيظهر الناتج مباشرة في شاشة المعاينة الحية القابلة للتعديل والتنزيل."
                  : "ابحث في الويب مباشرة، فكّر بعمق، ارفع الصور والمستندات، تحدث بصوتك، أو اطلب تطبيقات ورسوماً تفاعلية مجاناً."}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {starters.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      setInput(item.prompt);
                      textareaRef.current?.focus();
                    }}
                    className="group text-start p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-800/80 hover:border-teal-500/50 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-7 pb-6">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const thoughtExpanded = expandedThoughts.has(msg.id);
                const msgArtifacts = (msg.artifactIds ?? [])
                  .map((id) => activeArtifactsById.get(id))
                  .filter((x): x is ArtifactItem => Boolean(x));

                return (
                  <div key={msg.id} className={isUser ? "flex justify-start" : "block"}>
                    {isUser ? (
                      <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-2.5">
                            {msg.attachments.map((att) => (
                              <div
                                key={att.id}
                                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                {att.previewUrl ? (
                                  <img
                                    src={att.previewUrl}
                                    alt={att.name}
                                    className="w-7 h-7 rounded object-cover"
                                  />
                                ) : att.kind === "image" ? (
                                  <ImageIcon className="w-4 h-4 text-slate-500" />
                                ) : (
                                  <FileText className="w-4 h-4 text-slate-500" />
                                )}
                                <span className="max-w-[140px] truncate">{att.name}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Collapsible thought / search trace */}
                        {((msg.thought && msg.thought.trim().length > 0) ||
                          (msg.searches && msg.searches.length > 0)) && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleThought(msg.id)}
                              className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2">
                                {msg.searches?.length ? (
                                  <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                ) : (
                                  <Brain className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                )}
                                <span className="font-medium">
                                  {msg.searches?.length
                                    ? `تم البحث المباشر (${msg.searches.length})`
                                    : "ملخص التفكير التحليلي"}
                                </span>
                              </span>
                              {thoughtExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {thoughtExpanded && (
                              <div className="px-3.5 pb-3 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
                                {msg.searches && msg.searches.length > 0 && (
                                  <div>
                                    <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                      استعلامات البحث:
                                    </div>
                                    <ul className="space-y-0.5 list-disc list-inside">
                                      {msg.searches.map((q, idx) => (
                                        <li key={idx}>{q}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {msg.thought && (
                                  <p className="whitespace-pre-wrap">{msg.thought}</p>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Main answer */}
                        {msg.isError ? (
                          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200">
                            {msg.content}
                          </div>
                        ) : msg.content ? (
                          <MarkdownView
                            content={msg.content}
                            onOpenArtifact={onOpenArtifact}
                            source={variant}
                          />
                        ) : (
                          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 py-1">
                            <Loader2 className="w-4 h-4 animate-spin text-teal-600 dark:text-teal-400" />
                            <span>جاري التحليل وصياغة الإجابة...</span>
                          </div>
                        )}

                        {/* Extracted live artifacts quick cards */}
                        {msgArtifacts.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {msgArtifacts.map((art) => (
                              <button
                                key={art.id}
                                type="button"
                                onClick={() => onOpenArtifact(art)}
                                className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/60 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-start transition-colors cursor-pointer"
                              >
                                <ExternalLink className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                                <div>
                                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {art.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {art.kind === "svg" ? "رسم فيكتور" : "واجهة تفاعلية"} · فتح المعاينة
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Grounded web citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                              المصادر الموثقة
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                              {msg.citations.slice(0, 8).map((c: Citation) => {
                                let host = c.url;
                                try {
                                  host = new URL(c.url).hostname.replace(/^www\./, "");
                                } catch {
                                  // keep raw
                                }
                                return (
                                  <a
                                    key={c.url}
                                    href={c.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-teal-700 dark:text-teal-400 hover:underline truncate max-w-[260px]"
                                  >
                                    {c.title || host}
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Unboxed message actions */}
                        {msg.content && !msg.isError && (
                          <div className="flex items-center gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                            <button
                              type="button"
                              onClick={() => copyMessage(msg)}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === msg.id ? "تم النسخ" : "نسخ"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleTts(msg)}
                              disabled={loadingAudioId === msg.id}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {loadingAudioId === msg.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : playingMessageId === msg.id ? (
                                <VolumeX className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>{playingMessageId === msg.id ? "إيقاف" : "استماع"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onSaveMessageAsDoc(msg.content)}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              <span>حفظ كمستند</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-2 shrink-0 bg-white dark:bg-[#0B1120]">
        <div className="max-w-3xl mx-auto">
          {voiceError && (
            <div className="mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-200">
              <span>{voiceError}</span>
              <button type="button" onClick={() => setVoiceError(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quick Templates Bar */}
          <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {QUICK_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setInput((prev) =>
                      prev.trim() ? `${tpl.prefix}\n\n${prev.trim()}` : tpl.emptyPrompt
                    );
                    requestAnimationFrame(() => {
                      const el = textareaRef.current;
                      if (!el) return;
                      el.focus();
                      if (tpl.id === "code-review" && !input.trim()) {
                        const pos = tpl.emptyPrompt.lastIndexOf("\n```");
                        if (pos > 0) el.setSelectionRange(pos, pos);
                      } else {
                        const len = el.value.length;
                        el.setSelectionRange(len, len);
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800 hover:border-teal-500/50 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tpl.label}</span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/80 focus-within:border-teal-600/60 dark:focus-within:border-teal-500/60 transition-colors"
          >
            {/* Attachment previews */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 px-3.5 pt-3">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    {att.previewUrl ? (
                      <img src={att.previewUrl} alt={att.name} className="w-6 h-6 rounded object-cover" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className="max-w-[130px] truncate text-slate-700 dark:text-slate-200">
                      {att.name}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {formatFileSize(att.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="إزالة المرفق"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              rows={2}
              placeholder={
                variant === "studio"
                  ? "صف الصفحة أو الكود أو المقال أو الرسم الذي تريد إنشاءه..."
                  : "اكتب سؤالك، أو ألصق رابطاً، أو ارفع صورة أو ملفاً..."
              }
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
            />

            {/* Composer Toolbar */}
            <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,audio/*,application/pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="إرفاق صورة أو مستند أو كود"
                >
                  <Paperclip className="w-4 h-4" />
                  <span className="hidden sm:inline">إرفاق</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWebSearch((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    webSearch
                      ? "bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>بحث مباشر</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeepThinking((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    deepThinking
                      ? "bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                  }`}
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>تفكير عميق</span>
                </button>

                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value as ModelId)}
                  aria-label="اختيار النموذج"
                  className="text-xs px-2 py-1.5 rounded-lg bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 focus:outline-none cursor-pointer"
                >
                  {MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-white dark:bg-slate-900">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={isTranscribing}
                  className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50 ${
                    isRecording
                      ? "bg-rose-600 text-white hover:bg-rose-700"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                  }`}
                  title={isRecording ? "إيقاف التسجيل" : "تسجيل صوتي"}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isRecording ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-teal-500/15 dark:hover:bg-teal-500/25 text-white dark:text-teal-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="محادثة صوتية مباشرة"
                >
                  <AudioLines className="w-4 h-4" />
                  <span className="hidden sm:inline">صوت مباشر</span>
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="p-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
                    title="إيقاف التوليد"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() && attachments.length === 0}
                    className="p-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    title="إرسال"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Helper text for artifact detection info */}
          <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-slate-400 dark:text-slate-500">
            <span>يدعم العربية بالكامل</span>
            <span aria-hidden="true">·</span>
            <span>قراءة الروابط تلقائياً</span>
            <span aria-hidden="true">·</span>
            <span>معاينة حية للأكواد والرسوم</span>
          </div>
        </div>
      </div>
    </div>
  );
}
