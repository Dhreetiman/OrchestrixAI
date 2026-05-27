import { create } from "zustand";

export type EventType =
  | "TOKEN"
  | "AGENT_STARTED"
  | "AGENT_PROGRESS"
  | "AGENT_COMPLETED"
  | "AGENT_FAILED"
  | "SESSION_COMPLETED"
  | "SESSION_FAILED";

export type AgentEvent = {
  type: EventType;
  session_id: string;
  agent?: string | null;
  data?: Record<string, unknown>;
};

export type SessionStatus = "idle" | "draft" | "running" | "completed" | "failed";

export type AgentName =
  | "research"
  | "web_search"
  | "summarization"
  | "fact_check"
  | "citation"
  | "report_generator";

export type AgentStatus = "pending" | "running" | "completed" | "failed";

export type Citation = {
  url: string;
  title: string;
  snippet?: string;
};

export type AgentRunState = {
  status: AgentStatus;
  startedAt?: number;
  completedAt?: number;
  message?: string;
};

const AGENT_ORDER: AgentName[] = [
  "research",
  "web_search",
  "summarization",
  "fact_check",
  "citation",
  "report_generator",
];

function emptyAgents(): Record<AgentName, AgentRunState> {
  return AGENT_ORDER.reduce(
    (acc, name) => {
      acc[name] = { status: "pending" };
      return acc;
    },
    {} as Record<AgentName, AgentRunState>,
  );
}

type ResearchState = {
  sessionId: string | null;
  status: SessionStatus;
  query: string;
  tokens: string[];
  events: AgentEvent[];
  agents: Record<AgentName, AgentRunState>;
  citations: Citation[];
  error: string | null;

  setDraftSession: (sessionId: string) => void;
  startSession: (sessionId: string, query: string) => void;
  applyEvent: (event: AgentEvent) => void;
  reset: () => void;
};

export const AGENT_NAMES = AGENT_ORDER;

export const useResearchStore = create<ResearchState>((set) => ({
  sessionId: null,
  status: "idle",
  query: "",
  tokens: [],
  events: [],
  agents: emptyAgents(),
  citations: [],
  error: null,

  setDraftSession: (sessionId) =>
    set({
      sessionId,
      status: "draft",
      query: "",
      tokens: [],
      events: [],
      agents: emptyAgents(),
      citations: [],
      error: null,
    }),

  startSession: (sessionId, query) =>
    set({
      sessionId,
      query,
      status: "running",
      tokens: [],
      events: [],
      agents: emptyAgents(),
      citations: [],
      error: null,
    }),

  applyEvent: (event) =>
    set((s) => {
      const events = [...s.events, event];
      const patch: Partial<ResearchState> = { events };

      if (event.type === "TOKEN") {
        const text = (event.data?.text as string | undefined) ?? "";
        patch.tokens = [...s.tokens, text];
      }

      const agentName = event.agent as AgentName | undefined;
      if (agentName && agentName in s.agents) {
        const prev = s.agents[agentName];
        const next: AgentRunState = { ...prev };
        if (event.type === "AGENT_STARTED") {
          next.status = "running";
          next.startedAt = Date.now();
          next.message = (event.data?.message as string | undefined) ?? undefined;
        } else if (event.type === "AGENT_PROGRESS") {
          next.message = (event.data?.message as string | undefined) ?? next.message;
        } else if (event.type === "AGENT_COMPLETED") {
          next.status = "completed";
          next.completedAt = Date.now();
          next.message = (event.data?.message as string | undefined) ?? next.message;
        } else if (event.type === "AGENT_FAILED") {
          next.status = "failed";
          next.completedAt = Date.now();
          next.message = (event.data?.error as string | undefined) ?? "failed";
        }
        patch.agents = { ...s.agents, [agentName]: next };
      }

      if (event.type === "AGENT_COMPLETED" && event.agent === "citation") {
        const cites = event.data?.citations as Citation[] | undefined;
        if (Array.isArray(cites)) patch.citations = cites;
      }

      if (event.type === "SESSION_COMPLETED") {
        patch.status = "completed";
      } else if (event.type === "SESSION_FAILED") {
        patch.status = "failed";
        patch.error = (event.data?.error as string | undefined) ?? "Unknown error";
      }

      return patch;
    }),

  reset: () =>
    set({
      sessionId: null,
      status: "idle",
      query: "",
      tokens: [],
      events: [],
      agents: emptyAgents(),
      citations: [],
      error: null,
    }),
}));

export const selectStreamedMarkdown = (s: ResearchState) => s.tokens.join("");
