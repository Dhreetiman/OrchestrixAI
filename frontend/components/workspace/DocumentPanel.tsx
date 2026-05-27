"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  FileText,
  Globe,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { GlassCard } from "@/components/GlassCard";
import { cn } from "@/lib/cn";
import {
  deleteDocument,
  ingestPdf,
  ingestText,
  ingestUrl,
  listDocuments,
  type IngestedDocument,
} from "@/services/api";

type Tab = "text" | "url" | "pdf";

const KIND_ICON: Record<IngestedDocument["kind"], typeof FileText> = {
  text: FileText,
  url: Globe,
  pdf: Upload,
};

export function DocumentPanel({
  sessionId,
  ensureSessionId,
  disabled,
}: {
  sessionId: string | null;
  /** Called on the first ingest action to materialize a draft session. Should
   *  resolve to the new session id and update the parent's state. */
  ensureSessionId: () => Promise<string>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("text");
  const [docs, setDocs] = useState<IngestedDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [textTitle, setTextTitle] = useState("");
  const [textBody, setTextBody] = useState("");
  const [url, setUrl] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setDocs([]);
      return;
    }
    let cancelled = false;
    listDocuments(sessionId)
      .then((res) => {
        if (!cancelled) setDocs(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const handleAdd = async (action: (sid: string) => Promise<IngestedDocument>) => {
    if (disabled) return;
    setBusy(true);
    setError(null);
    try {
      const sid = sessionId ?? (await ensureSessionId());
      const doc = await action(sid);
      setDocs((d) => [...d, doc]);
      setTextTitle("");
      setTextBody("");
      setUrl("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!sessionId) return;
    setDocs((d) => d.filter((x) => x.id !== docId));
    try {
      await deleteDocument(sessionId, docId);
    } catch {
      // re-fetch to be safe
      try {
        setDocs(await listDocuments(sessionId));
      } catch {}
    }
  };

  const totalChunks = docs.reduce((sum, d) => sum + d.chunk_count, 0);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mb-2 flex items-center gap-2 rounded-xl px-2 py-1 text-[12px] uppercase tracking-[0.12em] text-fg-subtle transition-colors hover:text-fg"
      >
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
        />
        Documents
        {docs.length > 0 && (
          <span className="pill normal-case tracking-normal">
            {docs.length} doc{docs.length === 1 ? "" : "s"} · {totalChunks} chunks
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 0.61, 0.36, 1] }}
            style={{ overflow: "hidden" }}
          >
            <GlassCard className="space-y-4 p-4">
              <Tabs current={tab} onChange={setTab} />

              {tab === "text" && (
                <div className="space-y-2">
                  <input
                    value={textTitle}
                    onChange={(e) => setTextTitle(e.target.value)}
                    placeholder="Title (optional)"
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm placeholder:text-fg-subtle focus:outline-none focus:ring-1 focus:ring-accent/40"
                    disabled={busy}
                  />
                  <textarea
                    value={textBody}
                    onChange={(e) => setTextBody(e.target.value)}
                    placeholder="Paste any text you want the agents to consider as context…"
                    rows={4}
                    className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm placeholder:text-fg-subtle focus:outline-none focus:ring-1 focus:ring-accent/40"
                    disabled={busy}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        handleAdd((sid) =>
                          ingestText(sid, textTitle || "Pasted text", textBody),
                        )
                      }
                      disabled={busy || textBody.trim().length < 10}
                      className="btn-primary"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      Ingest
                    </button>
                  </div>
                </div>
              )}

              {tab === "url" && (
                <div className="space-y-2">
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/article"
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm placeholder:text-fg-subtle focus:outline-none focus:ring-1 focus:ring-accent/40"
                    disabled={busy}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleAdd((sid) => ingestUrl(sid, url.trim()))}
                      disabled={busy || !url.trim().startsWith("http")}
                      className="btn-primary"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
                      Fetch & ingest
                    </button>
                  </div>
                </div>
              )}

              {tab === "pdf" && (
                <div className="space-y-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf"
                    className="block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border file:border-white/[0.08] file:bg-white/[0.03] file:px-3 file:py-1.5 file:text-fg file:hover:bg-white/[0.07]"
                    disabled={busy}
                    onChange={() => setError(null)}
                  />
                  <p className="text-[11px] text-fg-subtle">Max 15 MB. Text-only PDFs work best.</p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const f = fileRef.current?.files?.[0];
                        if (!f) return;
                        handleAdd((sid) => ingestPdf(sid, f));
                      }}
                      disabled={busy}
                      className="btn-primary"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      Upload
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-status-danger/30 bg-status-danger/10 p-2.5 text-xs text-status-danger">
                  {error}
                </div>
              )}

              {docs.length > 0 && (
                <ul className="space-y-1.5 border-t border-white/[0.06] pt-3">
                  {docs.map((d) => {
                    const Icon = KIND_ICON[d.kind];
                    return (
                      <li
                        key={d.id}
                        className="group flex items-center gap-2 rounded-lg bg-white/[0.02] px-2.5 py-1.5"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium">{d.title}</p>
                          <p className="truncate text-[11px] text-fg-subtle">
                            {d.kind} · {d.chunk_count} chunks · {d.char_count.toLocaleString()} chars
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(d.id)}
                          className="rounded-md p-1 text-fg-subtle opacity-0 transition-opacity hover:bg-white/5 hover:text-status-danger group-hover:opacity-100"
                          aria-label="Remove document"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Tabs({
  current,
  onChange,
}: {
  current: Tab;
  onChange: (t: Tab) => void;
}) {
  const tabs: { id: Tab; label: string; icon: typeof FileText }[] = [
    { id: "text", label: "Text", icon: FileText },
    { id: "url", label: "URL", icon: Globe },
    { id: "pdf", label: "PDF", icon: Upload },
  ];
  return (
    <div className="inline-flex gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = t.id === current;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12.5px] transition-colors",
              active
                ? "bg-white/[0.08] text-fg"
                : "text-fg-muted hover:text-fg",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

