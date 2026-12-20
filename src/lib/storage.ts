import type { AgentRun, ArtifactItem, Conversation } from "../types";

const CONVERSATIONS_KEY = "madar-conversations-v1";
const ARTIFACTS_KEY = "madar-artifacts-v1";
const AGENT_RUNS_KEY = "madar-agent-runs-v1";
const THEME_KEY = "madar-theme";

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadConversations(): Conversation[] {
  return safeRead<Conversation[]>(CONVERSATIONS_KEY, []);
}

export function saveConversations(items: Conversation[]): void {
  // Strip large binary base64 payloads from saved history to stay well within localStorage quota
  const slim = items.slice(0, 40).map((conv) => ({
    ...conv,
    messages: conv.messages.map((msg) => ({
      ...msg,
      attachments: msg.attachments?.map((att) => ({
        ...att,
        data: att.kind === "text" ? att.data.slice(0, 2000) : "",
        previewUrl: undefined,
      })),
    })),
  }));
  safeWrite(CONVERSATIONS_KEY, slim);
}

export function loadArtifacts(): ArtifactItem[] {
  return safeRead<ArtifactItem[]>(ARTIFACTS_KEY, []);
}

export function saveArtifacts(items: ArtifactItem[]): void {
  safeWrite(ARTIFACTS_KEY, items.slice(0, 60));
}

export function loadAgentRuns(): AgentRun[] {
  return safeRead<AgentRun[]>(AGENT_RUNS_KEY, []);
}

export function saveAgentRuns(items: AgentRun[]): void {
  safeWrite(AGENT_RUNS_KEY, items.slice(0, 25));
}

export function loadTheme(): "light" | "dark" {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveTheme(theme: "light" | "dark"): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}
