import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Menu, Moon, PanelLeftOpen, Sun } from "lucide-react";
import type {
  AgentRun,
  ArtifactItem,
  Attachment,
  ChatMessage,
  Citation,
  Conversation,
  ModelId,
  StudioMode,
  WorkspaceView,
} from "./types";
import {
  loadAgentRuns,
  loadArtifacts,
  loadConversations,
  loadTheme,
  saveAgentRuns,
  saveArtifacts,
  saveConversations,
  saveTheme,
} from "./lib/storage";
import { extractPreviewableArtifacts } from "./lib/artifacts";
import { Sidebar } from "./components/Sidebar";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { AgentWorkspace } from "./components/AgentWorkspace";
import { LibraryWorkspace } from "./components/LibraryWorkspace";
import { ArtifactPanel } from "./components/ArtifactPanel";
import { LiveVoiceModal, type LiveTranscriptTurn } from "./components/LiveVoiceModal";

const VIEW_LABELS: Record<WorkspaceView, string> = {
  chat: "المحادثة الذكية",
  agent: "الوكيل المستقل",
  studio: "استوديو البرمجة والملفات",
  library: "مكتبة الأعمال",
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => loadTheme());
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [activeView, setActiveView] = useState<WorkspaceView>("chat");
  const [studioMode, setStudioMode] = useState<StudioMode>("artifact");

  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [agentRuns, setAgentRuns] = useState<AgentRun[]>(() => loadAgentRuns());
  const [activeAgentRunId, setActiveAgentRunId] = useState<string | null>(null);

  const [artifacts, setArtifacts] = useState<ArtifactItem[]>(() => loadArtifacts());
  const [openArtifactId, setOpenArtifactId] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [voicePersona, setVoicePersona] = useState<"eg-male" | "eg-female">(() => {
    try {
      return localStorage.getItem("madar-voice-persona") === "eg-female" ? "eg-female" : "eg-male";
    } catch {
      return "eg-male";
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem("madar-voice-persona", voicePersona);
    } catch {
      // ignore
    }
  }, [voicePersona]);

  const chatAbortRef = useRef<AbortController | null>(null);
  const agentAbortRef = useRef<AbortController | null>(null);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    saveTheme(theme);
  }, [theme]);

  // Persist workspace records locally
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveArtifacts(artifacts);
  }, [artifacts]);

  useEffect(() => {
    saveAgentRuns(agentRuns);
  }, [agentRuns]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  };

  const artifactsById = useMemo(() => {
    const map = new Map<string, ArtifactItem>();
    for (const item of artifacts) map.set(item.id, item);
    return map;
  }, [artifacts]);

  const savedIds = useMemo(() => new Set(artifacts.map((a) => a.id)), [artifacts]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const activeAgentRun = useMemo(
    () => agentRuns.find((r) => r.id === activeAgentRunId) ?? null,
    [agentRuns, activeAgentRunId]
  );

  const openArtifact = openArtifactId ? artifactsById.get(openArtifactId) ?? null : null;

  const upsertArtifact = (item: ArtifactItem) => {
    setArtifacts((prev) => {
      const idx = prev.findIndex((a) => a.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [item, ...prev];
    });
  };

  const handleOpenArtifact = (item: ArtifactItem) => {
    upsertArtifact(item);
    setOpenArtifactId(item.id);
  };

  const handleSaveArtifact = (item: ArtifactItem) => {
    upsertArtifact(item);
    showToast("تم حفظ العمل في مكتبة الأعمال");
  };

  const handleSaveMessageAsDoc = (content: string) => {
    const titleMatch = content.match(/^#\s+(.+)$/m);
    const title = titleMatch?.[1]?.trim().slice(0, 60) || content.split("\n")[0].replace(/[#*`]/g, "").trim().slice(0, 50) || "مستند محفوظ";
    const item: ArtifactItem = {
      id: makeId("doc"),
      title,
      kind: "markdown",
      language: "markdown",
      content,
      createdAt: Date.now(),
      source: activeView === "studio" ? "studio" : "chat",
    };
    upsertArtifact(item);
    setOpenArtifactId(item.id);
    showToast("تم حفظ الرد كمستند في المكتبة");
  };

  const handleCloseLiveVoice = (transcript: LiveTranscriptTurn[]) => {
    setLiveVoiceOpen(false);
    if (transcript.length === 0) return;

    const newMessages: ChatMessage[] = transcript.map((turn) => ({
      id: makeId("msg"),
      role: turn.role,
      content: turn.text,
      createdAt: Date.now(),
    }));

    if (activeConversationId && conversations.some((c) => c.id === activeConversationId)) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId
            ? { ...c, updatedAt: Date.now(), messages: [...c.messages, ...newMessages] }
            : c
        )
      );
    } else {
      const convId = makeId("conv");
      const firstUser = transcript.find((t) => t.role === "user")?.text || "محادثة صوتية";
      const newConv: Conversation = {
        id: convId,
        title: firstUser.slice(0, 48),
        mode: "chat",
        messages: newMessages,
        updatedAt: Date.now(),
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(convId);
      setActiveView("chat");
    }
    showToast("تم حفظ نص المحادثة الصوتية في الشات");
  };

  const handleNewSession = () => {
    if (activeView === "agent") {
      agentAbortRef.current?.abort();
      setActiveAgentRunId(null);
      return;
    }
    chatAbortRef.current?.abort();
    setIsStreaming(false);
    setActiveConversationId(null);
    if (activeView === "library") setActiveView("chat");
  };

  const handleSelectView = (view: WorkspaceView) => {
    setActiveView(view);
    if (view === "studio" && activeConversation && activeConversation.mode === "chat") {
      setActiveConversationId(null);
    } else if (view === "chat" && activeConversation && activeConversation.mode !== "chat") {
      setActiveConversationId(null);
    }
  };

  const handleStopChat = () => {
    chatAbortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleSendMessage = async (
    text: string,
    attachments: Attachment[],
    options: { model: ModelId; webSearch: boolean; deepThinking: boolean }
  ) => {
    const mode = activeView === "studio" ? studioMode : "chat";
    let convId = activeConversationId;
    let existingMessages: ChatMessage[] = [];

    if (!convId || !conversations.some((c) => c.id === convId)) {
      convId = makeId("conv");
      const titleSource = text || attachments[0]?.name || "محادثة جديدة";
      const newConv: Conversation = {
        id: convId,
        title: titleSource.slice(0, 48),
        mode,
        messages: [],
        updatedAt: Date.now(),
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(convId);
    } else {
      existingMessages = conversations.find((c) => c.id === convId)?.messages ?? [];
    }

    const userMsg: ChatMessage = {
      id: makeId("msg"),
      role: "user",
      content: text || "حلل المرفقات المقدمة.",
      attachments: attachments.length > 0 ? attachments : undefined,
      createdAt: Date.now(),
    };

    const assistantMsgId = makeId("msg");
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      searches: [],
      citations: [],
    };

    const updatedHistory = [...existingMessages, userMsg];
    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? { ...c, updatedAt: Date.now(), messages: [...updatedHistory, assistantMsg] }
          : c
      )
    );

    const controller = new AbortController();
    chatAbortRef.current = controller;
    setIsStreaming(true);

    let fullContent = "";
    let fullThought = "";
    const searches: string[] = [];
    const citations: Citation[] = [];

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, ...patch } : m
                ),
              }
            : c
        )
      );
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: updatedHistory.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
              kind: a.kind,
            })),
          })),
          options: {
            model: options.model,
            webSearch: options.webSearch,
            deepThinking: options.deepThinking,
            mode: mode === "chat" ? "chat" : mode,
          },
        }),
      });

      if (!response.ok || !response.body) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || "تعذر الاتصال بالخادم.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent
            .split("\n")
            .find((l) => l.startsWith("data:"));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr) as Record<string, unknown>;
            if (ev.type === "delta" && typeof ev.text === "string") {
              fullContent += ev.text;
              patchAssistant({ content: fullContent });
            } else if (ev.type === "thought" && typeof ev.text === "string") {
              fullThought += ev.text;
              patchAssistant({ thought: fullThought });
            } else if (ev.type === "search" && typeof ev.query === "string") {
              if (!searches.includes(ev.query)) {
                searches.push(ev.query);
                patchAssistant({ searches: [...searches] });
              }
            } else if (ev.type === "citation" && typeof ev.url === "string") {
              if (!citations.some((c) => c.url === ev.url)) {
                citations.push({
                  url: ev.url,
                  title: typeof ev.title === "string" ? ev.title : undefined,
                });
                patchAssistant({ citations: [...citations] });
              }
            } else if (ev.type === "error" && typeof ev.message === "string") {
              patchAssistant({ content: ev.message, isError: true });
            } else if (ev.type === "done") {
              if (Array.isArray(ev.citations)) {
                for (const c of ev.citations as Citation[]) {
                  if (c?.url && !citations.some((x) => x.url === c.url)) {
                    citations.push(c);
                  }
                }
                patchAssistant({ citations: [...citations] });
              }
            }
          } catch {
            // ignore malformed event chunk
          }
        }
      }

      // Extract interactive HTML/SVG artifacts automatically
      if (fullContent) {
        const extracted = extractPreviewableArtifacts(
          fullContent,
          activeView === "studio" ? "studio" : "chat"
        );
        if (extracted.length > 0) {
          setArtifacts((prev) => [...extracted, ...prev]);
          patchAssistant({ artifactIds: extracted.map((a) => a.id) });
          setOpenArtifactId(extracted[0].id);
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        if (!fullContent) {
          patchAssistant({ content: "تم إيقاف التوليد." });
        }
      } else {
        patchAssistant({
          content: err instanceof Error ? err.message : "حدث خطأ غير متوقع.",
          isError: true,
        });
      }
    } finally {
      setIsStreaming(false);
      chatAbortRef.current = null;
    }
  };

  const handleStopAgent = () => {
    agentAbortRef.current?.abort();
    if (activeAgentRunId) {
      setAgentRuns((prev) =>
        prev.map((r) =>
          r.id === activeAgentRunId && r.status === "running"
            ? { ...r, status: "done", summary: r.summary || "تم إيقاف التنفيذ بناءً على طلبك." }
            : r
        )
      );
    }
  };

  const handleStartAgentRun = async (
    goal: string,
    options: { webSearch: boolean; generateHtml: boolean }
  ) => {
    const runId = makeId("agent");
    const newRun: AgentRun = {
      id: runId,
      goal,
      steps: [],
      timeline: [],
      citations: [],
      artifactIds: [],
      summary: "",
      status: "running",
      createdAt: Date.now(),
    };
    setAgentRuns((prev) => [newRun, ...prev]);
    setActiveAgentRunId(runId);

    const controller = new AbortController();
    agentAbortRef.current = controller;

    const patchRun = (updater: (run: AgentRun) => AgentRun) => {
      setAgentRuns((prev) => prev.map((r) => (r.id === runId ? updater(r) : r)));
    };

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          goal,
          webSearch: options.webSearch,
          generateInteractiveArtifact: options.generateHtml,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || "تعذر تشغيل الوكيل المستقل.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let firstArtifactOpened = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const ev = JSON.parse(jsonStr) as Record<string, unknown>;
            if (ev.type === "plan") {
              patchRun((r) => ({
                ...r,
                planTitle: typeof ev.title === "string" ? ev.title : r.planTitle,
                steps: Array.isArray(ev.steps) ? (ev.steps as AgentRun["steps"]) : r.steps,
                timeline: [
                  ...r.timeline,
                  {
                    id: makeId("ev"),
                    kind: "step",
                    title: "تم وضع خطة العمل",
                    detail: typeof ev.title === "string" ? ev.title : undefined,
                    timestamp: Date.now(),
                  },
                ],
              }));
            } else if (ev.type === "step_update") {
              const stepId = String(ev.id ?? "");
              const nextStatus = ev.status === "done" ? "done" : "in_progress";
              const note = typeof ev.note === "string" ? ev.note : undefined;
              patchRun((r) => ({
                ...r,
                steps: r.steps.map((s) =>
                  s.id === stepId ? { ...s, status: nextStatus, note: note ?? s.note } : s
                ),
              }));
            } else if (ev.type === "search" && typeof ev.query === "string") {
              patchRun((r) => ({
                ...r,
                timeline: [
                  ...r.timeline,
                  {
                    id: makeId("ev"),
                    kind: "search",
                    title: "بحث في الويب",
                    detail: ev.query as string,
                    timestamp: Date.now(),
                  },
                ],
              }));
            } else if (ev.type === "thought" && typeof ev.text === "string") {
              patchRun((r) => ({
                ...r,
                timeline: [
                  ...r.timeline,
                  {
                    id: makeId("ev"),
                    kind: "thought",
                    title: "تحليل وتخطيط",
                    detail: (ev.text as string).slice(0, 180),
                    timestamp: Date.now(),
                  },
                ],
              }));
            } else if (ev.type === "tool_calc") {
              const label = String(ev.label ?? ev.expression ?? "عملية حسابية");
              const resultStr =
                ev.error !== undefined
                  ? `خطأ: ${String(ev.error)}`
                  : `${String(ev.expression)} = ${String(ev.result)}`;
              patchRun((r) => ({
                ...r,
                timeline: [
                  ...r.timeline,
                  {
                    id: makeId("ev"),
                    kind: "calc",
                    title: label,
                    detail: resultStr,
                    timestamp: Date.now(),
                  },
                ],
              }));
            } else if (ev.type === "citation" && typeof ev.url === "string") {
              patchRun((r) => {
                if (r.citations.some((c) => c.url === ev.url)) return r;
                return {
                  ...r,
                  citations: [
                    ...r.citations,
                    { url: ev.url as string, title: typeof ev.title === "string" ? ev.title : undefined },
                  ],
                };
              });
            } else if (ev.type === "artifact" && ev.artifact && typeof ev.artifact === "object") {
              const art = ev.artifact as ArtifactItem;
              const fullArt: ArtifactItem = { ...art, source: "agent" };
              upsertArtifact(fullArt);
              patchRun((r) => ({
                ...r,
                artifactIds: r.artifactIds.includes(fullArt.id)
                  ? r.artifactIds
                  : [...r.artifactIds, fullArt.id],
                timeline: [
                  ...r.timeline,
                  {
                    id: makeId("ev"),
                    kind: "artifact",
                    title: "تم حفظ مخرج جديد",
                    detail: fullArt.title,
                    timestamp: Date.now(),
                  },
                ],
              }));
              if (!firstArtifactOpened) {
                firstArtifactOpened = true;
                setOpenArtifactId(fullArt.id);
              }
            } else if (ev.type === "error" && typeof ev.message === "string") {
              patchRun((r) => ({ ...r, status: "error", error: ev.message as string }));
            } else if (ev.type === "done") {
              patchRun((r) => ({
                ...r,
                status: r.status === "error" ? "error" : "done",
                summary: typeof ev.summary === "string" ? ev.summary : r.summary,
                steps: r.steps.map((s) => ({ ...s, status: "done" })),
              }));
            }
          } catch {
            // ignore chunk parse errors
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        patchRun((r) => ({
          ...r,
          status: "error",
          error: err instanceof Error ? err.message : "حدث خطأ أثناء تنفيذ الوكيل.",
        }));
      }
    } finally {
      agentAbortRef.current = null;
    }
  };

  return (
    <div dir="rtl" className="h-screen w-screen flex overflow-hidden bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeView={activeView}
        onSelectView={handleSelectView}
        onNewSession={handleNewSession}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          const found = conversations.find((c) => c.id === id);
          if (!found) return;
          setActiveConversationId(id);
          if (found.mode === "chat") {
            setActiveView("chat");
          } else {
            setStudioMode(found.mode);
            setActiveView("studio");
          }
        }}
        onDeleteConversation={(id) => {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeConversationId === id) setActiveConversationId(null);
        }}
        agentRuns={agentRuns}
        activeAgentRunId={activeAgentRunId}
        onSelectAgentRun={(id) => {
          setActiveAgentRunId(id);
          setActiveView("agent");
        }}
        onDeleteAgentRun={(id) => {
          setAgentRuns((prev) => prev.filter((r) => r.id !== id));
          if (activeAgentRunId === id) setActiveAgentRunId(null);
        }}
      />

      {/* Right-to-left main workspace + optional split-screen Artifact Studio */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Clean single-row Top Bar */}
        <header className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="إظهار أو إخفاء القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate whitespace-nowrap">
              {VIEW_LABELS[activeView]}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLiveVoiceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="بدء محادثة صوتية مباشرة"
            >
              <AudioLines className="w-3.5 h-3.5" />
              <span>محادثة صوتية</span>
            </button>

            {artifacts.length > 0 && !openArtifact && (
              <button
                type="button"
                onClick={() => setOpenArtifactId(artifacts[0].id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">آخر معاينة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
              title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {theme === "dark" ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
            </button>
          </div>
        </header>

        {/* Split body */}
        <main className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          <div className={`${openArtifact ? "hidden lg:flex" : "flex"} flex-1 min-w-0 min-h-0`}>
            {activeView === "agent" ? (
              <AgentWorkspace
                activeRun={activeAgentRun}
                artifactsById={artifactsById}
                onStartRun={handleStartAgentRun}
                onStopRun={handleStopAgent}
                onOpenArtifact={handleOpenArtifact}
              />
            ) : activeView === "library" ? (
              <LibraryWorkspace
                artifacts={artifacts}
                onOpenArtifact={handleOpenArtifact}
                onDeleteArtifact={(id) => {
                  setArtifacts((prev) => prev.filter((a) => a.id !== id));
                  if (openArtifactId === id) setOpenArtifactId(null);
                }}
              />
            ) : (
              <ChatWorkspace
                variant={activeView === "studio" ? "studio" : "chat"}
                studioMode={studioMode}
                onChangeStudioMode={setStudioMode}
                messages={activeConversation?.messages ?? []}
                isStreaming={isStreaming}
                onSendMessage={handleSendMessage}
                onStopStreaming={handleStopChat}
                onOpenArtifact={handleOpenArtifact}
                onSaveMessageAsDoc={handleSaveMessageAsDoc}
                onOpenLiveVoice={() => setLiveVoiceOpen(true)}
                voicePersona={voicePersona}
                activeArtifactsById={artifactsById}
              />
            )}
          </div>

          {openArtifact && (
            <ArtifactPanel
              artifact={openArtifact}
              allArtifacts={artifacts}
              onSelectArtifact={(item) => setOpenArtifactId(item.id)}
              onUpdateArtifact={(updated) => upsertArtifact(updated)}
              onSaveArtifact={handleSaveArtifact}
              savedIds={savedIds}
              onClose={() => setOpenArtifactId(null)}
            />
          )}
        </main>
      </div>

      {/* Real-time ChatGPT-style Live Voice Overlay */}
      <LiveVoiceModal
        open={liveVoiceOpen}
        onClose={handleCloseLiveVoice}
        preferredPersona={voicePersona}
        onChangePersona={setVoicePersona}
      />

      {/* Subtle feedback toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-medium shadow-lg pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
