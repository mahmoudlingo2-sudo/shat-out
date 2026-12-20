import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, ExternalLink } from "lucide-react";
import type { ArtifactItem } from "../types";
import { detectArtifactTitle } from "../lib/artifacts";

interface MarkdownViewProps {
  content: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  source?: "chat" | "agent" | "studio";
}

function CodeBlock({
  language,
  code,
  onOpenArtifact,
  source = "chat",
}: {
  language: string;
  code: string;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  source?: "chat" | "agent" | "studio";
}) {
  const [copied, setCopied] = useState(false);
  const lang = language.toLowerCase();
  const isHtml = lang === "html" || lang === "htm" || (!lang && /<!doctype html|<html[\s>]/i.test(code));
  const isSvg = lang === "svg" || (!lang && /^<svg[\s>]/i.test(code.trim()));
  const isMarkdown = lang === "markdown" || lang === "md";
  const canOpenArtifact = Boolean(onOpenArtifact && code.trim().length > 24);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpen = () => {
    if (!onOpenArtifact) return;
    const kind = isHtml ? "html" : isSvg ? "svg" : isMarkdown ? "markdown" : "code";
    onOpenArtifact({
      id: `art_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: detectArtifactTitle(code, isHtml ? "html" : isSvg ? "svg" : lang || "code", 1),
      kind,
      language: lang || (isHtml ? "html" : isSvg ? "svg" : "text"),
      content: code,
      createdAt: Date.now(),
      source,
    });
  };

  return (
    <div className="my-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-xs">
        <span className="font-mono text-slate-400 uppercase tracking-wide">
          {lang || (isHtml ? "html" : isSvg ? "svg" : "code")}
        </span>
        <div className="flex items-center gap-2">
          {canOpenArtifact && (
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-teal-300 hover:text-teal-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isHtml || isSvg ? "معاينة حية" : "فتح في الاستوديو"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "تم النسخ" : "نسخ"}</span>
          </button>
        </div>
      </div>
      <pre dir="ltr" className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownView({ content, onOpenArtifact, source }: MarkdownViewProps) {
  return (
    <div className="madar-prose text-slate-800 dark:text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            const safe = href && /^(https?:|mailto:)/i.test(href) ? href : undefined;
            if (!safe) return <span>{children}</span>;
            return (
              <a href={safe} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const match = /language-([\w-]+)/.exec(className || "");
            const raw = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || raw.includes("\n");
            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1] || ""}
                  code={raw}
                  onOpenArtifact={onOpenArtifact}
                  source={source}
                />
              );
            }
            return (
              <code
                dir="ltr"
                className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-teal-200 text-[0.86em] font-mono inline-block"
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/80">
              <table className="m-0">{children}</table>
            </div>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
