"use client";

import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { GlassCard } from "@/components/GlassCard";
import { cn } from "@/lib/cn";

type Props = {
  markdown: string;
  status: "idle" | "running" | "completed" | "failed";
  error?: string | null;
};

const STATUS_LABEL: Record<Props["status"], string> = {
  idle: "Idle",
  running: "Streaming",
  completed: "Completed",
  failed: "Failed",
};

export function StreamingReport({ markdown, status, error }: Props) {
  if (status === "idle" && !markdown) {
    return (
      <GlassCard className="p-10 text-center">
        <div className="mx-auto max-w-md space-y-2">
          <p className="text-[15px] font-medium">No active session</p>
          <p className="text-sm text-fg-muted">
            Submit a query above. Tokens will stream into this panel as the agents work.
          </p>
        </div>
      </GlassCard>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 0.61, 0.36, 1] }}
      className="space-y-3"
    >
      <div className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
        <span
          className={cn(
            "inline-block h-1.5 w-1.5 rounded-full",
            status === "running" && "animate-pulse-soft bg-status-warning",
            status === "completed" && "bg-status-success",
            status === "failed" && "bg-status-danger",
            status === "idle" && "bg-white/20",
          )}
        />
        <span>{STATUS_LABEL[status]}</span>
      </div>

      <GlassCard className="p-6">
        <article className="prose-os">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {markdown || "_Waiting for first token…_"}
          </ReactMarkdown>
        </article>
      </GlassCard>

      {status === "failed" && error && (
        <div className="rounded-2xl border border-status-danger/30 bg-status-danger/10 p-4 text-xs text-status-danger">
          {error}
        </div>
      )}
    </motion.div>
  );
}
