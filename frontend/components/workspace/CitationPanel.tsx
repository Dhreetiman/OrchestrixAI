"use client";

import { motion } from "framer-motion";
import { ExternalLink } from "lucide-react";

import { GlassCard } from "@/components/GlassCard";
import { useResearchStore } from "@/store/researchStore";

export function CitationPanel() {
  const citations = useResearchStore((s) => s.citations);
  const status = useResearchStore((s) => s.status);

  if (status === "idle" || status === "draft") return null;
  if (citations.length === 0 && status === "running") {
    return (
      <div>
        <div className="mb-3 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
          Citations
        </div>
        <GlassCard className="p-4 text-xs text-fg-muted">
          Citations will appear once the Citation Agent has finished.
        </GlassCard>
      </div>
    );
  }
  if (citations.length === 0) return null;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
          Citations
        </h3>
        <span className="text-[11px] text-fg-subtle">{citations.length}</span>
      </div>
      <GlassCard className="divide-y divide-white/[0.06] overflow-hidden">
        {citations.map((cite, idx) => (
          <motion.a
            key={`${cite.url}-${idx}`}
            href={cite.url}
            target="_blank"
            rel="noopener noreferrer"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.04 }}
            className="block px-4 py-3 transition-colors hover:bg-white/[0.04]"
          >
            <div className="flex items-start gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/[0.08] text-[10px] font-semibold text-fg-muted">
                {idx + 1}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium text-fg">{cite.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-fg-subtle" />
                </div>
                {cite.snippet && (
                  <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-fg-muted">
                    {cite.snippet}
                  </p>
                )}
                <p className="mt-1 truncate text-[11px] text-fg-subtle">{cite.url}</p>
              </div>
            </div>
          </motion.a>
        ))}
      </GlassCard>
    </div>
  );
}
