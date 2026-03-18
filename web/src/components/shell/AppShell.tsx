"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

type NavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "devices" | "alerts" | "logs" | "users";
  roles?: string[];
};

type IconProps = { active: boolean };

function roleLabel(role: string | null | undefined) {
  if (!role) return "—";
  if (role === "admin") return "管理员";
  if (role === "operator") return "操作员";
  if (role === "viewer") return "只读用户";
  return role;
}

function stroke(active: boolean) {
  return active ? "var(--fg)" : "color-mix(in srgb, var(--fg) 72%, transparent)";
}

function DashboardIcon({ active }: IconProps) {
  const s = stroke(active);
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4">
      <path
        d="M4 13.5V20h6v-6.5H4Zm10 0V20h6v-6.5h-6ZM4 4v7.5h6V4H4Zm10 0v7.5h6V4h-6Z"
        stroke={s}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DevicesIcon({ active }: IconProps) {
  const s = stroke(active);
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4">
      <path
        d="M7 8h10M9 4h6M8 20h8M6 11.5h12v6H6v-6Z"
        stroke={s}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AlertsIcon({ active }: IconProps) {
  const s = stroke(active);
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4">
      <path
        d="M12 3a7 7 0 0 1 7 7v3.2l1.4 2.8H3.6L5 13.2V10a7 7 0 0 1 7-7Z"
        stroke={s}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M9.5 20a2.5 2.5 0 0 0 5 0" stroke={s} strokeWidth="1.7" />
    </svg>
  );
}

function LogsIcon({ active }: IconProps) {
  const s = stroke(active);
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4">
      <path d="M7 7h10M7 12h10M7 17h7" stroke={s} strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"
        stroke={s}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UsersIcon({ active }: IconProps) {
  const s = stroke(active);
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4">
      <path
        d="M16 21v-1.3a4.7 4.7 0 0 0-4.7-4.7H7.7A4.7 4.7 0 0 0 3 19.7V21"
        stroke={s}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M9.5 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" stroke={s} strokeWidth="1.7" />
      <path
        d="M21 21v-1.2a4.2 4.2 0 0 0-3-4"
        stroke={s}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M17 4.4a4 4 0 0 1 0 7.6"
        stroke={s}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { auth, logout, hasRole } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] = useMemo(
    () => [
      { href: "/dashboard", label: "仪表盘", icon: "dashboard" },
      { href: "/devices", label: "设备", icon: "devices" },
      { href: "/alerts", label: "告警", icon: "alerts" },
      { href: "/control-logs", label: "控制日志", icon: "logs" },
      { href: "/users", label: "用户", icon: "users", roles: ["admin"] },
    ],
    [],
  );

  const filteredNav = navItems.filter((x) => !x.roles || x.roles.some((r) => hasRole(r)));

  const sidebar = (
    <aside className="flex h-full w-[280px] flex-col gap-4 border-r border-[var(--border)] bg-[var(--card)] p-4 shadow-[0_0_0_1px_color-mix(in_srgb,var(--border)_55%,transparent)] backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="grid size-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] shadow-sm">
            <span className="text-sm font-black tracking-tight text-[var(--fg)]">IoT</span>
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-[var(--fg)]">控制台</div>
            <div className="text-xs text-[var(--muted)]">MVP · 体验优先</div>
          </div>
        </div>
        <div className="hidden md:block">
          <ThemeToggle />
        </div>
      </div>

      <nav className="flex flex-col gap-1">
        {filteredNav.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon =
            item.icon === "dashboard"
              ? DashboardIcon
              : item.icon === "devices"
                ? DevicesIcon
                : item.icon === "alerts"
                  ? AlertsIcon
                  : item.icon === "logs"
                    ? LogsIcon
                    : UsersIcon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cx(
                "group flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition",
                active
                  ? "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--fg)]"
                  : "text-[color-mix(in_srgb,var(--fg)_82%,transparent)] hover:bg-[color-mix(in_srgb,var(--fg)_6%,transparent)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              )}
            >
              <span className="grid size-7 place-items-center rounded-lg border border-transparent group-hover:border-[var(--border)]">
                <Icon active={active} />
              </span>
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card-solid)_70%,transparent)] p-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--fg)]">{auth?.username}</div>
            <div className="text-xs text-[var(--muted)]">
              角色：<span className="font-medium">{roleLabel(auth?.role)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              router.push("/login");
            }}
            className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--fg)] shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            退出
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen">
      <div className="md:hidden">
        <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--card)] px-4 py-3 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-semibold text-[var(--fg)] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              aria-label="打开菜单"
            >
              菜单
            </button>
            <div className="text-sm font-semibold text-[var(--fg)]">IoT 控制台</div>
            <ThemeToggle />
          </div>
        </header>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50">
            <button
              type="button"
              className="absolute inset-0 bg-black/30"
              aria-label="关闭菜单"
              onClick={() => setMobileOpen(false)}
            />
            <div className="absolute left-0 top-0 h-full">{sidebar}</div>
          </div>
        ) : null}
      </div>

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6 md:px-6">
        <div className="hidden md:block md:sticky md:top-6 md:h-[calc(100vh-3rem)]">{sidebar}</div>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
