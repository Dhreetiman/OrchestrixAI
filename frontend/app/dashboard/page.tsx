"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { GlassCard } from "@/components/GlassCard";
import { fetchReports } from "@/services/api";

export default function DashboardPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["reports"],
    queryFn: fetchReports,
    retry: 1,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-6"
    >
      <header>
        <div className="pill text-fg-muted">Dashboard</div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Recent sessions</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Every completed research run is saved here. Open one to revisit the report.
        </p>
      </header>

      {isLoading && (
        <GlassCard className="p-6 text-sm text-fg-muted">Loading…</GlassCard>
      )}

      {isError && (
        <div className="rounded-2xl border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-status-danger">
          Could not load reports: {(error as Error).message}
        </div>
      )}

      {data && data.length === 0 && (
        <GlassCard className="p-10 text-center">
          <p className="text-[15px] font-medium">No sessions yet</p>
          <p className="mt-1 text-sm text-fg-muted">
            Head to the workspace and run your first research query.
          </p>
          <Link href="/workspace" className="btn-primary mt-5">
            Open workspace
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </GlassCard>
      )}

      {data && data.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.map((r) => (
            <Link key={r.id} href={`/reports/${r.session_id}`}>
              <GlassCard className="group h-full p-5 transition-colors hover:bg-white/[0.04]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium tracking-tight">{r.query}</p>
                    <p className="mt-1.5 text-xs text-fg-subtle">
                      {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-fg-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-fg" />
                </div>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </motion.div>
  );
}
