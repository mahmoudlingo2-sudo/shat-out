import { useMemo, useState } from "react";
import { Download, ExternalLink, Search, Trash2 } from "lucide-react";
import type { ArtifactItem, ArtifactKind } from "../types";
import { downloadArtifactFile, formatRelativeDate } from "../lib/artifacts";

interface LibraryWorkspaceProps {
  artifacts: ArtifactItem[];
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onDeleteArtifact: (id: string) => void;
}

const FILTERS: Array<{ id: "all" | ArtifactKind; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "html", label: "تطبيقات ويب" },
  { id: "svg", label: "رسوم فيكتور" },
  { id: "markdown", label: "تقارير ومستندات" },
  { id: "code", label: "أكواد" },
];

export function LibraryWorkspace({
  artifacts,
  onOpenArtifact,
  onDeleteArtifact,
}: LibraryWorkspaceProps) {
  const [filter, setFilter] = useState<"all" | ArtifactKind>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return artifacts.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.content.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [artifacts, filter, query]);

  return (
    <div className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-white dark:bg-[#0B1120] px-4 sm:px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            مكتبة الأعمال
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            جميع التقارير، الملفات التفاعلية، الرسوم، والمستندات المحفوظة على جهازك للوصول السريع في أي وقت.
          </p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === f.id
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في المكتبة..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="py-16 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {artifacts.length === 0
                ? "مكتبتك فارغة حالياً"
                : "لا توجد عناصر مطابقة لبحثك"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {artifacts.length === 0
                ? "أنشئ ملفاً تفاعلياً أو تقريراً عبر الوكيل المستقل أو احفظ أي رد من المحادثة."
                : "جرّب تغيير كلمة البحث أو التصفية."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((item) => {
              const typeText =
                item.kind === "html"
                  ? "تطبيق ويب"
                  : item.kind === "svg"
                    ? "رسم فيكتور"
                    : item.kind === "markdown"
                      ? "مستند / تقرير"
                      : item.language.toUpperCase();
              const sourceText =
                item.source === "agent"
                  ? "الوكيل المستقل"
                  : item.source === "studio"
                    ? "الاستوديو"
                    : "المحادثة";

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      <span>{typeText}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sourceText}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(item.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onOpenArtifact(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح في المعاينة</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => downloadArtifactFile(item)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                        title="تنزيل"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteArtifact(item.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
