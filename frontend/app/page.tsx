"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, Bot, Layers, Workflow, Zap } from "lucide-react";
import Link from "next/link";

import { GlassCard } from "@/components/GlassCard";

const FEATURES = [
  {
    icon: Workflow,
    title: "Multi-agent orchestration",
    body: "Six specialist agents coordinated through a LangGraph state machine.",
  },
  {
    icon: Bot,
    title: "Real-time streaming",
    body: "Tokens land in the workspace as soon as the model produces them.",
  },
  {
    icon: Layers,
    title: "Citation-aware RAG",
    body: "Semantic retrieval over Qdrant with provenance-traced sources.",
  },
  {
    icon: Zap,
    title: "Live workflow visibility",
    body: "Watch each agent transition through started, progressing, completed.",
  },
];

export default function Home() {
  return (
    <div className="space-y-12">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 0.61, 0.36, 1] }}
        className="pt-10"
      >
        <div className="pill text-fg-muted">Multi-agent research assistant</div>
        <h1 className="mt-5 text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
          Ask the question.
          <br />
          <span className="bg-gradient-to-r from-accent-strong to-fuchsia-400 bg-clip-text text-transparent">
            Agents do the research.
          </span>
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-fg-muted">
          OrchestrixAI runs a pipeline of LLM agents that search the web, summarize, fact-check,
          and cite — then streams the final report into your workspace in real time.
        </p>

        <div className="mt-7 flex gap-3">
          <Link href="/workspace" className="btn-primary">
            Open Workspace
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <Link href="/dashboard" className="btn-ghost">
            View Dashboard
          </Link>
        </div>
      </motion.section>

      <motion.section
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.06, delayChildren: 0.2 } },
        }}
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <motion.div
            key={title}
            variants={{
              hidden: { opacity: 0, y: 12 },
              visible: { opacity: 1, y: 0 },
            }}
          >
            <GlassCard className="h-full p-5">
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07]">
                <Icon className="h-4 w-4 text-accent-strong" />
              </div>
              <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{body}</p>
            </GlassCard>
          </motion.div>
        ))}
      </motion.section>
    </div>
  );
}
