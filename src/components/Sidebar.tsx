import {
  Bot,
  Code2,
  FolderKanban,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { AgentRun, Conversation, WorkspaceView } from "../types";
import { formatRelativeDate } from "../lib/artifacts";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onNewSession: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  agentRuns: AgentRun[];
  activeAgentRunId: string | null;
  onSelectAgentRun: (id: string) => void;
  onDeleteAgentRun: (id: string) => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  description: string;
  icon: typeof MessageSquare;
}> = [
  {
    id: "chat",
    label: "المحادثة الذكية",
    description: "بحث مباشر · تفكير عميق · صوت",
    icon: MessageSquare,
  },
  {
    id: "agent",
    label: "الوكيل المستقل",
    description: "تخطيط وتنفيذ وتقارير متعددة الخطوات",
    icon: Bot,
  },
  {
    id: "studio",
    label: "استوديو البرمجة",
    description: "ملفات تفاعلية · كود · كتابة · تصميم",
    icon: Code2,
  },
  {
    id: "library",
    label: "مكتبة الأعمال",
    description: "كل المخرجات والتقارير المحفوظة",
    icon: FolderKanban,
  },
];

export function Sidebar({
  open,
  onClose,
  activeView,
  onSelectView,
  onNewSession,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  agentRuns,
  activeAgentRunId,
  onSelectAgentRun,
  onDeleteAgentRun,
}: SidebarProps) {
  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 right-0 z-40 w-[268px] shrink-0 flex flex-col bg-slate-50 dark:bg-[#0F172A] border-l border-slate-200 dark:border-slate-800 transition-transform duration-200 ${
          open ? "translate-x-0" : "translate-x-full lg:translate-x-0 lg:hidden"
        }`}
      >
        {/* Brand row */}
        <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <svg
              viewBox="0 0 28 28"
              className="w-7 h-7 shrink-0"
              aria-hidden="true"
            >
              <rect width="28" height="28" rx="8" className="fill-teal-700 dark:fill-teal-500" />
              <circle
                cx="14"
                cy="14"
                r="6.5"
                fill="none"
                className="stroke-white dark:stroke-slate-950"
                strokeWidth="2"
              />
              <circle cx="19" cy="9" r="2.2" className="fill-white dark:fill-slate-950" />
            </svg>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              مدار
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            aria-label="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* New Session Button */}
        <div className="p-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewSession();
              if (window.innerWidth < 1024) onClose();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>جلسة جديدة</span>
          </button>
        </div>

        {/* Primary Workspace Navigation */}
        <nav className="px-3 pb-3 space-y-1 shrink-0 border-b border-slate-200 dark:border-slate-800">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  if (window.innerWidth < 1024) onClose();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-start transition-colors cursor-pointer ${
                  active
                    ? "bg-white dark:bg-slate-800/90 text-teal-700 dark:text-teal-300 shadow-xs border border-slate-200/80 dark:border-slate-700/70"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/50 border border-transparent"
                }`}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Scrollable History */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
          {activeView === "agent" ? (
            <div>
              <div className="px-2 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                مهام الوكيل السابقة
              </div>
              {agentRuns.length === 0 ? (
                <p className="px-2 text-xs text-slate-400 dark:text-slate-500">
                  لا توجد مهام منفذة بعد
                </p>
              ) : (
                <div className="space-y-1">
                  {agentRuns.map((run) => {
                    const active = run.id === activeAgentRunId;
                    return (
                      <div
                        key={run.id}
                        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                          active
                            ? "bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectAgentRun(run.id);
                            if (window.innerWidth < 1024) onClose();
                          }}
                          className="min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <div className="font-medium truncate">{run.planTitle || run.goal}</div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatRelativeDate(run.createdAt)}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAgentRun(run.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
                          aria-label="حذف المهمة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="px-2 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                المحادثات الأخيرة
              </div>
              {conversations.length === 0 ? (
                <p className="px-2 text-xs text-slate-400 dark:text-slate-500">
                  ابدأ أول محادثة لتظهر هنا
                </p>
              ) : (
                <div className="space-y-1">
                  {conversations.map((conv) => {
                    const active = conv.id === activeConversationId;
                    return (
                      <div
                        key={conv.id}
                        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                          active
                            ? "bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectConversation(conv.id);
                            if (window.innerWidth < 1024) onClose();
                          }}
                          className="min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <div className="font-medium truncate">{conv.title}</div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatRelativeDate(conv.updatedAt)}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteConversation(conv.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
                          aria-label="حذف المحادثة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
