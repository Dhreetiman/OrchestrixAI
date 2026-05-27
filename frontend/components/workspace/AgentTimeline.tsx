"use client";

import { motion } from "framer-motion";
import {
  Check,
  CircleDot,
  FileSearch,
  Globe,
  Loader2,
  PenLine,
  Quote,
  ScrollText,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";

import { GlassCard } from "@/components/GlassCard";
import { cn } from "@/lib/cn";
import {
  AGENT_NAMES,
  type AgentName,
  type AgentRunState,
  useResearchStore,
} from "@/store/researchStore";

type AgentMeta = {
  label: string;
  description: string;
  icon: LucideIcon;
};

const AGENT_META: Record<AgentName, AgentMeta> = {
  research: { label: "Research Planner", description: "Decomposes the query", icon: FileSearch },
  web_search: { label: "Web Search", description: "Tavily web results", icon: Globe },
  summarization: { label: "Summarization", description: "Distills retrieved context", icon: ScrollText },
  fact_check: { label: "Fact-Check", description: "Verifies key claims", icon: ShieldCheck },
  citation: { label: "Citation", description: "Builds source list", icon: Quote },
  report_generator: { label: "Report Generator", description: "Streams the final report", icon: PenLine },
};

export function AgentTimeline() {
  const agents = useResearchStore((s) => s.agents);
  const status = useResearchStore((s) => s.status);

  if (status === "idle" || status === "draft") return null;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
          Agent Pipeline
        </h3>
      </div>
      <GlassCard className="p-2">
        <ol className="space-y-1">
          {AGENT_NAMES.map((name, idx) => (
            <AgentRow
              key={name}
              name={name}
              state={agents[name]}
              isLast={idx === AGENT_NAMES.length - 1}
            />
          ))}
        </ol>
      </GlassCard>
    </div>
  );
}

function AgentRow({
  name,
  state,
  isLast,
}: {
  name: AgentName;
  state: AgentRunState;
  isLast: boolean;
}) {
  const meta = AGENT_META[name];
  const Icon = meta.icon;
  const duration =
    state.startedAt && state.completedAt
      ? `${((state.completedAt - state.startedAt) / 1000).toFixed(1)}s`
      : undefined;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25 }}
      className={cn(
        "relative flex items-start gap-3 rounded-xl px-3 py-2.5",
        state.status === "running" && "bg-white/[0.04]",
      )}
    >
      <div className="relative">
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-xl border transition-colors",
            state.status === "pending" && "border-white/8 bg-white/[0.03] text-fg-subtle",
            state.status === "running" && "border-accent/40 bg-accent/15 text-accent-strong",
            state.status === "completed" && "border-status-success/40 bg-status-success/12 text-status-success",
            state.status === "failed" && "border-status-danger/40 bg-status-danger/12 text-status-danger",
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={2.2} />
        </div>
        {!isLast && (
          <div className="absolute left-1/2 top-9 h-[calc(100%-4px)] w-px -translate-x-1/2 bg-white/[0.08]" />
        )}
      </div>

      <div className="flex-1 pt-0.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13.5px] font-medium tracking-tight">{meta.label}</span>
          <StatusBadge status={state.status} duration={duration} />
        </div>
        <p className="mt-0.5 text-[12px] leading-relaxed text-fg-muted">
          {state.message ?? meta.description}
        </p>
      </div>
    </motion.li>
  );
}

function StatusBadge({
  status,
  duration,
}: {
  status: AgentRunState["status"];
  duration?: string;
}) {
  const cls = cn(
    "flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium tracking-wide",
    status === "pending" && "bg-white/5 text-fg-subtle",
    status === "running" && "bg-accent/15 text-accent-strong",
    status === "completed" && "bg-status-success/12 text-status-success",
    status === "failed" && "bg-status-danger/15 text-status-danger",
  );

  if (status === "pending") {
    return (
      <span className={cls}>
        <CircleDot className="h-3 w-3" />
        Pending
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className={cls}>
        <Loader2 className="h-3 w-3 animate-spin" />
        Running
      </span>
    );
  }
  if (status === "completed") {
    return (
      <span className={cls}>
        <Check className="h-3 w-3" />
        {duration ?? "Done"}
      </span>
    );
  }
  return (
    <span className={cls}>
      <X className="h-3 w-3" />
      Failed
    </span>
  );
}
