"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { GlassCard } from "@/components/GlassCard";
import { authLogin, authRegister } from "@/services/api";
import { useAuthStore } from "@/store/authStore";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const search = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fn = mode === "login" ? authLogin : authRegister;
      const res = await fn(email.trim().toLowerCase(), password);
      setSession(res.user, res.access_token);
      const next = search?.get("next") || "/workspace";
      router.replace(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "login" ? "Welcome back" : "Create your account";
  const cta = mode === "login" ? "Sign in" : "Create account";
  const swap =
    mode === "login" ? (
      <>
        New here?{" "}
        <Link href="/register" className="text-accent-strong hover:underline">
          Create an account
        </Link>
      </>
    ) : (
      <>
        Already have an account?{" "}
        <Link href="/login" className="text-accent-strong hover:underline">
          Sign in
        </Link>
      </>
    );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="mx-auto max-w-sm pt-12"
    >
      <GlassCard className="p-7">
        <div className="pill text-fg-muted">OrchestrixAI</div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-fg-muted">
          {mode === "login"
            ? "Sign in to continue your research."
            : "Sessions, documents, and reports are scoped to your account."}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
              Email
            </span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[14px] focus:border-accent/40 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
              Password
            </span>
            <input
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[14px] focus:border-accent/40 focus:outline-none"
            />
            {mode === "register" && (
              <span className="mt-1 block text-[11px] text-fg-subtle">
                At least 8 characters.
              </span>
            )}
          </label>

          {error && (
            <div className="rounded-xl border border-status-danger/30 bg-status-danger/10 p-2.5 text-xs text-status-danger">
              {error}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary mt-2 w-full">
            {submitting ? "…" : cta}
          </button>
        </form>

        <p className="mt-5 text-[13px] text-fg-muted">{swap}</p>
      </GlassCard>
    </motion.div>
  );
}
