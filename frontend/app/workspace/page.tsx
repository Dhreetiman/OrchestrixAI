"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useCallback } from "react";

import { AuthGuard } from "@/components/AuthGuard";
import { AgentTimeline } from "@/components/workspace/AgentTimeline";
import { CitationPanel } from "@/components/workspace/CitationPanel";
import { DocumentPanel } from "@/components/workspace/DocumentPanel";
import { QueryInput } from "@/components/workspace/QueryInput";
import { StreamingReport } from "@/components/workspace/StreamingReport";
import { useWebSocket } from "@/hooks/useWebSocket";
import { createSession, startResearch } from "@/services/api";
import {
  selectStreamedMarkdown,
  useResearchStore,
  type AgentEvent,
} from "@/store/researchStore";

export default function WorkspacePage() {
  return (
    <AuthGuard>
      <Workspace />
    </AuthGuard>
  );
}

function Workspace() {
  const sessionId = useResearchStore((s) => s.sessionId);
  const status = useResearchStore((s) => s.status);
  const query = useResearchStore((s) => s.query);
  const error = useResearchStore((s) => s.error);
  const markdown = useResearchStore(selectStreamedMarkdown);
  const setDraftSession = useResearchStore((s) => s.setDraftSession);
  const startSession = useResearchStore((s) => s.startSession);
  const applyEvent = useResearchStore((s) => s.applyEvent);
  const reset = useResearchStore((s) => s.reset);

  // Create a draft session on demand (e.g. when the user attaches the first
  // document). We avoid auto-creating on mount because navigating back and
  // forth would otherwise pile up empty drafts in the DB.
  const ensureSessionId = useCallback(async (): Promise<string> => {
    if (sessionId) return sessionId;
    const res = await createSession();
    setDraftSession(res.session_id);
    return res.session_id;
  }, [sessionId, setDraftSession]);

  const handleSubmit = useCallback(
    async (q: string) => {
      try {
        const res = await startResearch(q, sessionId ?? undefined);
        startSession(res.session_id, q);
      } catch (e) {
        console.error("startResearch failed", e);
      }
    },
    [sessionId, startSession],
  );

  // Subscribe only when we're actually running — no point listening on a draft channel.
  useWebSocket(status === "running" ? sessionId : null, {
    onMessage: (raw) => {
      try {
        const evt: AgentEvent = JSON.parse(raw);
        applyEvent(evt);
      } catch (e) {
        console.error("ws parse failed", e, raw);
      }
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 0.61, 0.36, 1] }}
      className="space-y-6"
    >
      <header className="flex items-end justify-between gap-4">
        <div>
          <div className="pill text-fg-muted">Workspace</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {query ? query : "Run a research session"}
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Attach documents to ground the agents in your own context, then ask anything.
          </p>
        </div>
        <div className="flex gap-2">
          {sessionId && status === "completed" && (
            <>
              <Link href={`/reports/${sessionId}`} className="btn-ghost">
                Open report
              </Link>
              <button onClick={reset} className="btn-ghost">
                New session
              </button>
            </>
          )}
        </div>
      </header>

      <DocumentPanel
        sessionId={sessionId}
        ensureSessionId={ensureSessionId}
        disabled={status === "running"}
      />
      <QueryInput disabled={status === "running"} onSubmit={handleSubmit} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <StreamingReport markdown={markdown} status={statusForReport(status)} error={error} />
        </div>
        <aside className="space-y-6">
          <AgentTimeline />
          <CitationPanel />
        </aside>
      </div>
    </motion.div>
  );
}

function statusForReport(s: "idle" | "draft" | "running" | "completed" | "failed") {
  // The StreamingReport only knows about the four core states.
  return s === "draft" ? "idle" : s;
}
