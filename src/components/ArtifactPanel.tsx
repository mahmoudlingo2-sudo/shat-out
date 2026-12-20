import { useState, useMemo, useEffect } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  BookmarkCheck,
  BookmarkPlus,
  X,
} from "lucide-react";
import type { ArtifactItem } from "../types";
import { downloadArtifactFile } from "../lib/artifacts";
import { MarkdownView } from "./MarkdownView";

interface ArtifactPanelProps {
  artifact: ArtifactItem | null;
  allArtifacts: ArtifactItem[];
  onSelectArtifact: (artifact: ArtifactItem) => void;
  onUpdateArtifact: (artifact: ArtifactItem) => void;
  onSaveArtifact: (artifact: ArtifactItem) => void;
  savedIds: Set<string>;
  onClose: () => void;
}

export function ArtifactPanel({
  artifact,
  allArtifacts,
  onSelectArtifact,
  onUpdateArtifact,
  onSaveArtifact,
  savedIds,
  onClose,
}: ArtifactPanelProps) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!artifact) return;
    setTab(artifact.kind === "code" ? "code" : "preview");
  }, [artifact?.id]);

  const svgSrcDoc = useMemo(() => {
    if (!artifact || artifact.kind !== "svg") return "";
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    html, body {
      margin: 0;
      padding: 24px;
      min-height: 100vh;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }
    svg {
      max-width: 100%;
      max-height: calc(100vh - 48px);
      height: auto;
    }
  </style>
</head>
<body>${artifact.content}</body>
</html>`;
  }, [artifact?.kind, artifact?.content]);

  if (!artifact) return null;

  const isSaved = savedIds.has(artifact.id);
  const kindLabel =
    artifact.kind === "html"
      ? "تطبيق ويب"
      : artifact.kind === "svg"
        ? "رسم فيكتور"
        : artifact.kind === "markdown"
          ? "مستند"
          : artifact.language.toUpperCase();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <aside
      className={`${
        expanded ? "fixed inset-0 z-50" : "relative h-full w-full lg:w-[48%] xl:w-[50%] shrink-0"
      } flex flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800`}
    >
      {/* Top toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0 flex items-center gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {artifact.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {kindLabel} · معاينة تفاعلية
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSaveArtifact(artifact)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="حفظ في مكتبة الأعمال"
          >
            {isSaved ? (
              <BookmarkCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            ) : (
              <BookmarkPlus className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{isSaved ? "محفوظ" : "حفظ"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="نسخ المحتوى"
          >
            {copied ? <Check className="w-4 h-4 text-teal-600 dark:text-teal-400" /> : <Copy className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => downloadArtifactFile(artifact)}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="تنزيل الملف"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={expanded ? "تصغير" : "ملء الشاشة"}
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="إغلاق المعاينة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode switcher & version selector */}
      <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab("preview")}
            disabled={artifact.kind === "code"}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              tab === "preview"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>معاينة حية</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === "code"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>الكود والمحرر</span>
          </button>
        </div>

        {allArtifacts.length > 1 && (
          <select
            value={artifact.id}
            onChange={(e) => {
              const found = allArtifacts.find((a) => a.id === e.target.value);
              if (found) onSelectArtifact(found);
            }}
            className="max-w-[180px] text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          >
            {allArtifacts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Main content area */}
      <div className="flex-1 min-h-0 overflow-hidden bg-slate-50 dark:bg-slate-950">
        {tab === "preview" ? (
          artifact.kind === "html" ? (
            <iframe
              title={artifact.title}
              sandbox="allow-scripts"
              srcDoc={artifact.content}
              className="w-full h-full border-0 bg-white"
            />
          ) : artifact.kind === "svg" ? (
            <iframe
              title={artifact.title}
              sandbox=""
              srcDoc={svgSrcDoc}
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="h-full overflow-y-auto p-6 bg-white dark:bg-[#0F172A]">
              <div className="max-w-2xl mx-auto">
                <MarkdownView content={artifact.content} />
              </div>
            </div>
          )
        ) : (
          <textarea
            dir={artifact.kind === "markdown" ? "rtl" : "ltr"}
            value={artifact.content}
            onChange={(e) =>
              onUpdateArtifact({
                ...artifact,
                content: e.target.value,
              })
            }
            spellCheck={false}
            className={`w-full h-full p-5 resize-none bg-slate-950 text-slate-100 text-[13px] leading-relaxed focus:outline-none ${
              artifact.kind === "markdown" ? "font-sans" : "font-mono"
            }`}
          />
        )}
      </div>
    </aside>
  );
}
