"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowUpRight, Clock, ListChecks, Sparkles, TrendingUp } from "lucide-react";
import Link from "next/link";

import { AuthGuard } from "@/components/AuthGuard";
import { GlassCard } from "@/components/GlassCard";
import { cn } from "@/lib/cn";
import { fetchReports, fetchStats, type DashboardStats } from "@/services/api";

const AGENT_LABEL: Record<string, string> = {
  research: "Research Planner",
  web_search: "Web Search",
  summarization: "Summarization",
  fact_check: "Fact-Check",
  citation: "Citation",
  report_generator: "Report Generator",
};

export default function DashboardPage() {
  return (
    <AuthGuard>
      <Dashboard />
    </AuthGuard>
  );
}

function Dashboard() {
  const reportsQ = useQuery({ queryKey: ["reports"], queryFn: fetchReports, retry: 1 });
  const statsQ = useQuery({ queryKey: ["stats"], queryFn: fetchStats, retry: 1 });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-8"
    >
      <header>
        <div className="pill text-fg-muted">Dashboard</div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Research activity</h1>
        <p className="mt-1 text-sm text-fg-muted">
          A snapshot of every session that has run through the orchestrator.
        </p>
      </header>

      {(reportsQ.isError || statsQ.isError) && (
        <div className="rounded-2xl border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-status-danger">
          Failed to load:{" "}
          {(reportsQ.error as Error)?.message ?? (statsQ.error as Error)?.message}
        </div>
      )}

      <StatsTiles stats={statsQ.data} loading={statsQ.isLoading} />

      <DailyChart stats={statsQ.data} />

      <AgentUsage stats={statsQ.data} />

      <section>
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
            Recent reports
          </h2>
        </div>

        {reportsQ.isLoading && (
          <GlassCard className="p-6 text-sm text-fg-muted">Loading…</GlassCard>
        )}

        {reportsQ.data && reportsQ.data.length === 0 && (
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

        {reportsQ.data && reportsQ.data.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {reportsQ.data.map((r) => (
              <Link key={r.id} href={`/reports/${r.session_id}`}>
                <GlassCard className="group h-full p-5 transition-colors hover:bg-white/[0.04]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[15px] font-medium tracking-tight">
                        {r.query}
                      </p>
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
      </section>
    </motion.div>
  );
}

function StatsTiles({
  stats,
  loading,
}: {
  stats: DashboardStats | undefined;
  loading: boolean;
}) {
  const t = stats?.totals;
  const tiles = [
    {
      label: "Sessions",
      value: t ? t.total : "—",
      sub:
        t && t.running > 0
          ? `${t.running} running`
          : t
            ? `${t.completed} completed`
            : "—",
      icon: ListChecks,
    },
    {
      label: "Completion rate",
      value: t ? `${Math.round((t.completion_rate ?? 0) * 100)}%` : "—",
      sub: t ? `${t.failed} failed` : "—",
      icon: TrendingUp,
    },
    {
      label: "Avg duration",
      value: stats ? formatDuration(stats.avg_duration_seconds) : "—",
      sub: "Per completed run",
      icon: Clock,
    },
    {
      label: "Agents fired",
      value: stats
        ? stats.agent_usage.reduce((a, b) => a + b.count, 0).toString()
        : "—",
      sub: "Across all runs",
      icon: Sparkles,
    },
  ];
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map(({ label, value, sub, icon: Icon }) => (
        <GlassCard key={label} className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.14em] text-fg-subtle">
              {label}
            </span>
            <Icon className="h-3.5 w-3.5 text-fg-subtle" />
          </div>
          <p
            className={cn(
              "mt-2 text-2xl font-semibold tracking-tight tabular-nums",
              loading && "opacity-50",
            )}
          >
            {value}
          </p>
          <p className="mt-0.5 text-[11px] text-fg-subtle">{sub}</p>
        </GlassCard>
      ))}
    </section>
  );
}

function DailyChart({ stats }: { stats: DashboardStats | undefined }) {
  if (!stats) return null;
  const days = stats.sessions_by_day;
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
          Last 14 days
        </h2>
        <span className="text-[11px] text-fg-subtle">{days.reduce((a, b) => a + b.count, 0)} total</span>
      </div>
      <GlassCard className="p-5">
        <div className="flex h-28 items-stretch gap-1.5">
          {days.map((d) => {
            const h = (d.count / max) * 100;
            return (
              <div key={d.date} className="group flex flex-1 flex-col justify-end">
                <div
                  className={cn(
                    "w-full rounded-md transition-opacity",
                    d.count > 0
                      ? "bg-gradient-to-t from-accent to-accent-strong"
                      : "bg-white/[0.06]",
                  )}
                  style={{ height: `${Math.max(h, 6)}%` }}
                  title={`${d.date}: ${d.count}`}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-fg-subtle">
          <span>{days[0]?.date.slice(5)}</span>
          <span>{days[days.length - 1]?.date.slice(5)}</span>
        </div>
      </GlassCard>
    </section>
  );
}

function AgentUsage({ stats }: { stats: DashboardStats | undefined }) {
  if (!stats || stats.agent_usage.length === 0) return null;
  const max = Math.max(1, ...stats.agent_usage.map((a) => a.count));
  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
          Agent usage
        </h2>
      </div>
      <GlassCard className="divide-y divide-white/[0.06] overflow-hidden">
        {stats.agent_usage.map((a) => {
          const pct = (a.count / max) * 100;
          return (
            <div key={a.agent} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-36 shrink-0 text-[13px]">
                {AGENT_LABEL[a.agent] ?? a.agent}
              </span>
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent to-accent-strong"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-[13px] tabular-nums text-fg-muted">
                {a.count}
              </span>
            </div>
          );
        })}
      </GlassCard>
    </section>
  );
}

function formatDuration(seconds: number): string {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}
