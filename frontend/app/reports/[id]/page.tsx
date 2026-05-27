"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Copy, Download } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { AuthGuard } from "@/components/AuthGuard";
import { GlassCard } from "@/components/GlassCard";
import { downloadReportPdf, fetchReport } from "@/services/api";

export default function ReportViewerPage() {
  return (
    <AuthGuard>
      <ReportViewer />
    </AuthGuard>
  );
}

function ReportViewer() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["report", id],
    queryFn: () => fetchReport(id!),
    enabled: Boolean(id),
  });

  const copy = async () => {
    if (!data) return;
    await navigator.clipboard.writeText(data.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const onDownloadPdf = async () => {
    if (!id || !data) return;
    setDownloading(true);
    try {
      await downloadReportPdf(id, data.query);
    } catch (e) {
      console.error("pdf download failed", e);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-6"
    >
      <header className="flex items-end justify-between">
        <div>
          <div className="pill text-fg-muted">Report</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {data?.query ?? "Loading…"}
          </h1>
          {data && (
            <p className="mt-1 text-xs text-fg-subtle">
              {new Date(data.created_at).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {data && (
            <button onClick={onDownloadPdf} disabled={downloading} className="btn-ghost">
              <Download className="h-3.5 w-3.5" />
              {downloading ? "…" : "Download PDF"}
            </button>
          )}
          {data && (
            <button onClick={copy} className="btn-ghost">
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy markdown"}
            </button>
          )}
          <Link href="/workspace" className="btn-ghost">
            New session
          </Link>
        </div>
      </header>

      {isLoading && (
        <GlassCard className="p-8 text-sm text-fg-muted">Loading report…</GlassCard>
      )}

      {isError && (
        <div className="rounded-2xl border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-status-danger">
          {(error as Error).message}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
          <GlassCard className="p-8">
            <article className="prose-os">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.content}</ReactMarkdown>
            </article>
          </GlassCard>

          {data.citations.length > 0 && (
            <aside>
              <div className="mb-3 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
                Sources
              </div>
              <GlassCard className="divide-y divide-white/[0.06] overflow-hidden">
                {data.citations.map((c, i) => (
                  <a
                    key={c.url + i}
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block px-4 py-3 transition-colors hover:bg-white/[0.04]"
                  >
                    <div className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/[0.08] text-[10px] font-semibold text-fg-muted">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">{c.title}</p>
                        {c.snippet && (
                          <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-fg-muted">
                            {c.snippet}
                          </p>
                        )}
                        <p className="mt-1 truncate text-[11px] text-fg-subtle">{c.url}</p>
                      </div>
                    </div>
                  </a>
                ))}
              </GlassCard>
            </aside>
          )}
        </div>
      )}
    </motion.div>
  );
}
