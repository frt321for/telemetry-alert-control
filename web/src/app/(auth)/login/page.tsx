"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import Link from "next/link";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center px-4">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 text-sm text-[var(--muted)] shadow-lg backdrop-blur">
            正在加载…
          </div>
        </div>
      }
    >
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/dashboard";

  const { login } = useAuth();
  const { toast } = useToast();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] shadow-sm">
            <span className="text-base font-black tracking-tight text-[var(--fg)]">IoT</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">登录管理后台</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            高级 SaaS 风格 · 双主题 · 体验优先
          </p>
        </div>

        <div className="rounded-[calc(var(--radius)+10px)] border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow)] backdrop-blur">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              setError(null);
              try {
                await login(username, password);
                toast({ title: "登录成功", description: `欢迎回来，${username}`, variant: "success" });
                router.replace(next);
              } catch (err) {
                const message = err instanceof Error ? err.message : "登录失败";
                setError(message);
                toast({ title: "登录失败", description: "请检查用户名/密码或后端是否可达", variant: "danger" });
              } finally {
                setSubmitting(false);
              }
            }}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[var(--muted)]">用户名</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-11 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none placeholder:text-[color-mix(in_srgb,var(--muted)_80%,transparent)] focus:ring-2 focus:ring-[var(--ring)]"
                placeholder="admin"
                autoComplete="username"
                required
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[var(--muted)]">密码</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none placeholder:text-[color-mix(in_srgb,var(--muted)_80%,transparent)] focus:ring-2 focus:ring-[var(--ring)]"
                placeholder="••••••••"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>

            {error ? (
              <div className="rounded-2xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[color-mix(in_srgb,var(--fg)_86%,transparent)]">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className={cx(
                "h-11 rounded-2xl px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                "bg-[linear-gradient(135deg,var(--accent),color-mix(in_srgb,var(--accent-2)_80%,var(--accent)_20%))] text-white",
                submitting ? "opacity-70" : "hover:opacity-95",
              )}
            >
              {submitting ? "正在登录…" : "登录"}
            </button>
          </form>

          <div className="mt-4 text-xs text-[var(--muted)]">
            提示：先按 `docs/runbook/ssh-tunnel.md` 建隧道，再启动后端（默认 `http://127.0.0.1:8000`）。
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-[var(--muted)]">
          <Link
            href="/dashboard"
            className="underline decoration-[color-mix(in_srgb,var(--muted)_40%,transparent)] underline-offset-4 hover:text-[var(--fg)]"
          >
            直接进入（需要已登录）
          </Link>
        </div>
      </div>
    </div>
  );
}
