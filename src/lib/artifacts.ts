import type { ArtifactItem, ArtifactKind } from "../types";

export interface ExtractedBlock {
  language: string;
  content: string;
  kind: ArtifactKind;
  title: string;
}

export function detectArtifactTitle(content: string, language: string, fallbackIndex: number): string {
  if (language === "html") {
    const titleMatch = content.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch?.[1]?.trim()) return titleMatch[1].trim().slice(0, 60);
    const h1Match = content.match(/<h1[^>]*>([^<]+)<\/h1>/i);
    if (h1Match?.[1]?.trim()) return h1Match[1].trim().slice(0, 60);
    return `واجهة تفاعلية ${fallbackIndex}`;
  }
  if (language === "svg") {
    const titleMatch = content.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch?.[1]?.trim()) return titleMatch[1].trim().slice(0, 60);
    return `رسم فيكتور ${fallbackIndex}`;
  }
  if (language === "markdown" || language === "md") {
    const h1Match = content.match(/^#\s+(.+)$/m);
    if (h1Match?.[1]?.trim()) return h1Match[1].trim().slice(0, 60);
    return `مستند نصي ${fallbackIndex}`;
  }
  return `ملف ${language.toUpperCase() || "CODE"} ${fallbackIndex}`;
}

export function extractPreviewableArtifacts(
  markdown: string,
  source: "chat" | "agent" | "studio" = "chat"
): ArtifactItem[] {
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const results: ArtifactItem[] = [];
  let match: RegExpExecArray | null;
  let idx = 1;

  while ((match = regex.exec(markdown)) !== null) {
    const rawLang = (match[1] || "").toLowerCase().trim();
    const content = (match[2] || "").trim();
    if (!content) continue;

    const looksLikeHtml =
      rawLang === "html" ||
      rawLang === "htm" ||
      (!rawLang && /<!doctype html>|<html[\s>]/i.test(content));
    const looksLikeSvg =
      rawLang === "svg" ||
      (!rawLang && /^<svg[\s>]/i.test(content) && /<\/svg>\s*$/i.test(content));

    if (looksLikeHtml && content.length > 80) {
      results.push({
        id: `art_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        title: detectArtifactTitle(content, "html", idx),
        kind: "html",
        language: "html",
        content,
        createdAt: Date.now(),
        source,
      });
      idx++;
    } else if (looksLikeSvg && content.length > 60) {
      results.push({
        id: `art_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        title: detectArtifactTitle(content, "svg", idx),
        kind: "svg",
        language: "svg",
        content,
        createdAt: Date.now(),
        source,
      });
      idx++;
    }
  }

  return results;
}

export function downloadArtifactFile(artifact: ArtifactItem): void {
  const ext =
    artifact.kind === "html"
      ? "html"
      : artifact.kind === "svg"
        ? "svg"
        : artifact.kind === "markdown"
          ? "md"
          : artifact.language || "txt";

  const mime =
    artifact.kind === "html"
      ? "text/html;charset=utf-8"
      : artifact.kind === "svg"
        ? "image/svg+xml;charset=utf-8"
        : artifact.kind === "markdown"
          ? "text/markdown;charset=utf-8"
          : "text/plain;charset=utf-8";

  const safeName = artifact.title.replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s+/g, "-") || "madar-file";
  const blob = new Blob([artifact.content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "الآن";
  if (mins < 60) return `منذ ${mins} د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} س`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "أمس";
  if (days < 7) return `منذ ${days} أيام`;
  return new Date(timestamp).toLocaleDateString("ar-EG", { month: "short", day: "numeric" });
}
