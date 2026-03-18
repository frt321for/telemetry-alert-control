"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiListUsers, formatApiDateTime, type UserRow } from "@/lib/api";

function roleLabel(role: string) {
  if (role === "admin") return "管理员";
  if (role === "operator") return "操作员";
  if (role === "viewer") return "只读用户";
  return role;
}

function userStatusLabel(isActive: boolean) {
  return isActive ? "正常" : "禁用";
}

export default function UsersPage() {
  const { auth, hasRole } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<UserRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth?.token || !hasRole("admin")) return;
      setLoading(true);
      try {
        const rows = await apiListUsers(auth.token);
        if (!cancelled) setItems(rows);
      } catch {
        if (!cancelled) {
          toast({ title: "用户列表加载失败", description: "请检查后端是否已更新到最新版本", variant: "warning" });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth?.token, hasRole, toast]);

  if (!hasRole("admin")) {
    return (
      <EmptyState
        title="403 · 无权限"
        description="只有 admin 可以管理用户与角色。"
        actionHref="/dashboard"
        actionLabel="返回仪表盘"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg)]">用户</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">展示当前系统内的真实账号、角色与启用状态，便于演示 RBAC 生效情况。</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="muted">接口</Badge>
          <Badge>{auth?.role ? roleLabel(auth.role) : "—"}</Badge>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full">
            <thead className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-left text-xs font-semibold text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">用户名</th>
                <th className="px-4 py-3">角色</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3">创建时间</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading
                ? Array.from({ length: 3 }).map((_, index) => (
                    <tr key={index} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3"><Skeleton className="h-4 w-28" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-4 w-24" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-4 w-16" /></td>
                      <td className="px-4 py-3"><Skeleton className="h-4 w-36" /></td>
                    </tr>
                  ))
                : items.map((u) => (
                    <tr key={u.username} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3 font-semibold text-[var(--fg)]">{u.username}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">{roleLabel(u.role)}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">{userStatusLabel(u.is_active)}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">{formatApiDateTime(u.created_at)}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {!loading && items.length === 0 ? (
          <div className="border-t border-[var(--border)] p-4 text-sm text-[var(--muted)]">当前还没有可展示的用户数据。</div>
        ) : null}
      </Card>
    </div>
  );
}
