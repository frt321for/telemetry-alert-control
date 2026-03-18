"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/components/auth/AuthProvider";
import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, auth } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready) return;
    if (!auth) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [auth, pathname, ready, router]);

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 text-sm text-[var(--muted)] shadow-lg backdrop-blur">
          正在加载…
        </div>
      </div>
    );
  }

  if (!auth) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 text-sm text-[var(--muted)] shadow-lg backdrop-blur">
          正在跳转到登录…
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}

