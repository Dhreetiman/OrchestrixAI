"use client";

import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";

import { useAuthStore } from "@/store/authStore";

/** Wrap protected pages. Redirects to /login when no token is present. */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useAuthStore((s) => s.hydrated);
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      const next = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [hydrated, token, pathname, router]);

  if (!hydrated || !token) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-fg-subtle">
        Loading…
      </div>
    );
  }
  return <>{children}</>;
}
