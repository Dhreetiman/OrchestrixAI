"use client";

import { LogOut, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/cn";
import { useAuthStore } from "@/store/authStore";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/workspace", label: "Workspace" },
  { href: "/dashboard", label: "Dashboard" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);

  const onLogout = () => {
    clear();
    router.replace("/login");
  };

  return (
    <div className="relative min-h-screen">
      <header className="sticky top-0 z-40 px-4 pt-4">
        <div className="glass mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-accent-strong to-accent shadow-md">
              <Sparkles className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">OrchestrixAI</span>
          </Link>

          <nav className="flex items-center gap-0.5">
            {NAV.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-[13px] transition-colors",
                    active
                      ? "bg-white/10 text-fg"
                      : "text-fg-muted hover:bg-white/5 hover:text-fg",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[12px] text-fg-muted sm:inline">
                  {user.email}
                </span>
                <button
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[12px] text-fg-muted hover:bg-white/[0.06] hover:text-fg"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3 py-1.5 text-[13px] text-fg-muted hover:bg-white/5 hover:text-fg"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="rounded-xl bg-white/10 px-3 py-1.5 text-[13px] text-fg hover:bg-white/15"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
