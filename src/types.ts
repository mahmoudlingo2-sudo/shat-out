export type WorkspaceView = "chat" | "agent" | "studio" | "library";

export type StudioMode = "artifact" | "code" | "writing" | "design";

export type ModelId = "gemini-helium" | "gemini-4-hydrogen" | "gemini-3.5-flash-lite";

export interface Citation {
  url: string;
  title?: string;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: string; // base64 for binary, raw text for text/code files
  kind: "image" | "audio" | "document" | "video" | "text";
  previewUrl?: string;
}

export type ArtifactKind = "html" | "svg" | "markdown" | "code";

export interface ArtifactItem {
  id: string;
  title: string;
  kind: ArtifactKind;
  language: string;
  content: string;
  createdAt: number;
  source?: "chat" | "agent" | "studio";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  attachments?: Attachment[];
  thought?: string;
  searches?: string[];
  citations?: Citation[];
  isError?: boolean;
  artifactIds?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  mode: "chat" | StudioMode;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface AgentPlanStep {
  id: string;
  label: string;
  status: "pending" | "in_progress" | "done";
  note?: string;
}

export interface AgentTimelineEvent {
  id: string;
  kind: "thought" | "search" | "calc" | "artifact" | "step";
  title: string;
  detail?: string;
  timestamp: number;
}

export interface AgentRun {
  id: string;
  goal: string;
  planTitle?: string;
  steps: AgentPlanStep[];
  timeline: AgentTimelineEvent[];
  citations: Citation[];
  artifactIds: string[];
  summary: string;
  status: "running" | "done" | "error";
  error?: string;
  createdAt: number;
}

export interface ModelOption {
  id: ModelId;
  label: string;
  note: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  { id: "gemini-helium", label: "مدار الأساسي", note: "الأكثر توازناً للمحادثة والبحث والبرمجة" },
  { id: "gemini-4-hydrogen", label: "مدار المتقدم", note: "قوي للتحليل الطويل والمهام المعقدة" },
  { id: "gemini-3.5-flash-lite", label: "مدار السريع", note: "استجابة فورية للمهام الخفيفة" },
];
