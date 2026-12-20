import { useState } from "react";
import {
  ArrowUp,
  Calculator,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Loader2,
  Square,
} from "lucide-react";
import type { AgentRun, ArtifactItem } from "../types";
import { downloadArtifactFile } from "../lib/artifacts";
import { MarkdownView } from "./MarkdownView";

interface AgentWorkspaceProps {
  activeRun: AgentRun | null;
  artifactsById: Map<string, ArtifactItem>;
  onStartRun: (goal: string, options: { webSearch: boolean; generateHtml: boolean }) => void;
  onStopRun: () => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

const AGENT_PRESETS = [
  {
    title: "تقرير بحثي شامل مع مصادر",
    goal: "ابحث عن أفضل 5 أدوات ذكاء اصطناعي مجانية لصناع المحتوى والتسويق في 2026، وقارن بينها في جدول واضح مع خطة عملية للبدء وحساب التوفير السنوي مقارنة بالاشتراكات المدفوعة.",
  },
  {
    title: "خطة إطلاق مشروع متكامل",
    goal: "أعدّ خطة تنفيذية مفصلة لإطلاق متجر رقمي يبيع قوالب وإنتاجيات عربية خلال 6 أسابيع، مع تقدير الميزانية والتسعير وخطة التسويق الأولى في تقرير منظم.",
  },
  {
    title: "تحليل مالي وحساب جدوى",
    goal: "احسب نقطة التعادل والربح المتوقع لمشروع خدمة اشتراك شهري بسعر 49 ريالاً وتكلفة تشغيل شهرية 3800 ريال وتكلفة متغيرة 9 ريالات لكل مشترك، مع سيناريو 100 و300 و600 مشترك.",
  },
  {
    title: "تقرير + صفحة عرض تفاعلية",
    goal: "ابحث عن أهم مهارات العمل الحر الأعلى طلباً عالمياً وعربياً، وأنشئ تقريراً تنفيذياً مع صفحة HTML تفاعلية تعرض خريطة تعلم واضحة لمدة 90 يوماً.",
  },
];

export function AgentWorkspace({
  activeRun,
  artifactsById,
  onStartRun,
  onStopRun,
  onOpenArtifact,
}: AgentWorkspaceProps) {
  const [goal, setGoal] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  const [generateHtml, setGenerateHtml] = useState(true);

  const isRunning = activeRun?.status === "running";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning || !goal.trim()) return;
    onStartRun(goal.trim(), { webSearch, generateHtml });
    setGoal("");
  };

  const runArtifacts = (activeRun?.artifactIds ?? [])
    .map((id) => artifactsById.get(id))
    .filter((x): x is ArtifactItem => Boolean(x));

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white dark:bg-[#0B1120] overflow-y-auto">
      <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header / Input area */}
        <div className="space-y-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              الوكيل المستقل
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              يكتفي بسطر واحد من هدفك، ثم يخطط الخطوات، يبحث في الويب مباشرة، يجري الحسابات بدقة، وينتج تقارير أو صفحات تفاعلية جاهزة.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/80 focus-within:border-teal-600/60 dark:focus-within:border-teal-500/60 transition-colors"
          >
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              placeholder="اكتب المهمة أو البحث الذي تريد من الوكيل تنفيذه بالكامل..."
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
            />
            <div className="flex items-center justify-between gap-2 px-3.5 pb-3 pt-1 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setWebSearch((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    webSearch
                      ? "bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>بحث ويب مباشر</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGenerateHtml((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    generateHtml
                      ? "bg-teal-700/10 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>مخرج HTML تفاعلي</span>
                </button>
              </div>

              {isRunning ? (
                <button
                  type="button"
                  onClick={onStopRun}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>إيقاف</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!goal.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>بدء التنفيذ</span>
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Empty state presets */}
        {!activeRun && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {AGENT_PRESETS.map((preset) => (
              <button
                key={preset.title}
                type="button"
                onClick={() => setGoal(preset.goal)}
                className="text-start p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-800/80 hover:border-teal-500/50 transition-colors cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  {preset.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {preset.goal}
                </p>
              </button>
            ))}
          </div>
        )}

        {/* Active run proof-of-work view */}
        {activeRun && (
          <div className="space-y-6 pb-8">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                    المهمة الحالية ·{" "}
                    {activeRun.status === "running"
                      ? "جاري التنفيذ"
                      : activeRun.status === "done"
                        ? "مكتملة"
                        : "تعذر الإكمال"}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {activeRun.planTitle || activeRun.goal}
                  </h2>
                </div>
                {activeRun.status === "running" && (
                  <Loader2 className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400 shrink-0 mt-1" />
                )}
              </div>

              {/* Plan checklist */}
              {activeRun.steps.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  {activeRun.steps.map((step) => (
                    <div key={step.id} className="flex items-start gap-2.5 text-sm">
                      {step.status === "done" ? (
                        <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : step.status === "in_progress" ? (
                        <Loader2 className="w-4 h-4 animate-spin text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={
                            step.status === "done"
                              ? "text-slate-700 dark:text-slate-300"
                              : "text-slate-900 dark:text-slate-100 font-medium"
                          }
                        >
                          {step.label}
                        </div>
                        {step.note && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {step.note}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activeRun.error && (
              <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200">
                {activeRun.error}
              </div>
            )}

            {/* Deliverables / generated artifacts */}
            {runArtifacts.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  المخرجات والملفات الجاهزة
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {runArtifacts.map((art) => (
                    <div
                      key={art.id}
                      className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/50 dark:bg-teal-950/20 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {art.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {art.kind === "html"
                            ? "صفحة تفاعلية"
                            : art.kind === "svg"
                              ? "رسم فيكتور"
                              : "تقرير Markdown"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenArtifact(art)}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 hover:bg-slate-50 cursor-pointer"
                          title="معاينة"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadArtifactFile(art)}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                          title="تنزيل"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Final synthesized report */}
            {activeRun.summary && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  الخلاصة التنفيذية
                </h3>
                <MarkdownView
                  content={activeRun.summary}
                  onOpenArtifact={onOpenArtifact}
                  source="agent"
                />
              </div>
            )}

            {/* Execution log (searches & calculations) */}
            {activeRun.timeline.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  سجل العمليات المنفذة ({activeRun.timeline.length})
                </h3>
                <div className="space-y-1.5">
                  {activeRun.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 py-1"
                    >
                      {ev.kind === "search" ? (
                        <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : ev.kind === "calc" ? (
                        <Calculator className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {ev.title}
                        </span>
                        {ev.detail && (
                          <span className="text-slate-500 dark:text-slate-400"> — {ev.detail}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verified citations */}
            {activeRun.citations.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  المصادر المستخدمة
                </h3>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {activeRun.citations.map((c) => {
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
                        className="text-xs text-teal-700 dark:text-teal-400 hover:underline truncate max-w-[280px]"
                      >
                        {c.title || host}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
