"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/cx";
import { apiAckAlert, apiListAlerts, apiPeekJson, apiResolveAlert, formatApiDateTime, type AlertListResponse, type AlertRow as ApiAlertRow } from "@/lib/api";

type AlertStatus = "open" | "acked" | "resolved";

type AlertRow = ApiAlertRow;

function alertListPath(status: AlertStatus): string {
  const usp = new URLSearchParams();
  usp.set("status", status);
  usp.set("limit", "50");
  usp.set("offset", "0");
  return `/api/alerts?${usp.toString()}`;
}

function severityVariant(sev: string) {
  if (sev === "danger") return "danger";
  if (sev === "warning") return "warning";
  return "default";
}

function severityLabel(sev: string) {
  if (sev === "danger") return "严重";
  if (sev === "warning") return "警告";
  if (sev === "default") return "一般";
  return sev;
}

function statusVariant(status: string) {
  if (status === "open") return "danger";
  if (status === "acked") return "warning";
  return "success";
}

function statusLabel(status: string) {
  if (status === "open") return "未确认";
  if (status === "acked") return "已确认";
  if (status === "resolved") return "已解决";
  return status;
}

export default function AlertsPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[50vh] place-items-center">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 text-sm text-[var(--muted)] shadow-lg backdrop-blur">
            正在加载…
          </div>
        </div>
      }
    >
      <AlertsPageInner />
    </Suspense>
  );
}

function AlertsPageInner() {
  const { auth, hasRole } = useAuth();
  const { toast } = useToast();
  const params = useSearchParams();
  const status = (params.get("status") as AlertStatus | null) ?? "open";

  const [loading, setLoading] = useState(true);
  const [now] = useState(() => Date.now());
  const [demoMode, setDemoMode] = useState(false);
  const cachedList = auth?.token ? apiPeekJson<AlertListResponse>(alertListPath(status), auth.token, 2_000) : null;
  const [items, setItems] = useState<AlertRow[]>(() => cachedList?.items ?? []);

  const demoData: AlertRow[] = useMemo(
    () => [
      {
        id: 1,
        alert_type: "device.offline",
        title: "设备离线：dev-1",
        device_key: "dev-1",
        severity: "warning",
        status: "open",
        request_id: null,
        created_at: new Date(now - 1000 * 60 * 8).toISOString(),
        acked_at: null,
        resolved_at: null,
      },
      {
        id: 2,
        alert_type: "command.timeout",
        title: "命令超时：door.unlock",
        device_key: "dev-2",
        severity: "danger",
        status: "open",
        request_id: "req_demo_timeout",
        created_at: new Date(now - 1000 * 60 * 22).toISOString(),
        acked_at: null,
        resolved_at: null,
      },
      {
        id: 3,
        alert_type: "device.offline",
        title: "设备离线：dev-3",
        device_key: "dev-3",
        severity: "warning",
        status: "acked",
        request_id: null,
        created_at: new Date(now - 1000 * 60 * 55).toISOString(),
        acked_at: new Date(now - 1000 * 60 * 50).toISOString(),
        resolved_at: null,
      },
      {
        id: 4,
        alert_type: "command.failed",
        title: "命令失败：light.set",
        device_key: "dev-4",
        severity: "danger",
        status: "resolved",
        request_id: "req_demo_failed",
        created_at: new Date(now - 1000 * 60 * 140).toISOString(),
        acked_at: new Date(now - 1000 * 60 * 135).toISOString(),
        resolved_at: new Date(now - 1000 * 60 * 120).toISOString(),
      },
    ],
    [now],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth?.token) return;
      const cached = apiPeekJson<AlertListResponse>(alertListPath(status), auth.token, 2_000);
      if (cached) {
        setItems(cached.items);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setDemoMode(false);
      try {
        const data = await apiListAlerts(auth.token, { status, limit: 50, offset: 0 });
        if (!cancelled) setItems(data.items);
      } catch {
        if (!cancelled) {
          setDemoMode(true);
          setItems(demoData.filter((x) => x.status === status));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth?.token, demoData, status]);

  async function transitionAlert(id: number, next: AlertStatus) {
    if (!hasRole("admin", "operator")) {
      toast({ title: "无权限", description: "viewer 只能查看告警", variant: "warning" });
      return;
    }
    if (!auth?.token) return;

    if (demoMode) {
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status: next } : x)));
      toast({ title: "已更新状态（演示）", description: `${id} → ${statusLabel(next)}（${next}）`, variant: "success" });
      return;
    }

    try {
      const updated =
        next === "acked"
          ? await apiAckAlert(auth.token, id)
          : await apiResolveAlert(auth.token, id);
      setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      toast({
        title: "已更新状态",
        description: `${id} → ${statusLabel(updated.status)}（${updated.status}）`,
        variant: "success",
      });
    } catch {
      toast({ title: "更新失败", description: "请检查后端/隧道/权限", variant: "warning" });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg)]">告警</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            支持「未确认/已确认/已解决」生命周期；角色控制处置入口（只读用户仅查看）。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="muted">{demoMode ? "演示" : "接口"}</Badge>
          <Badge>{statusLabel(status)}</Badge>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-2">
          {(["open", "acked", "resolved"] as const).map((s) => (
            <Link
              key={s}
              href={`/alerts?status=${s}`}
              className={cx(
                "inline-flex h-9 items-center justify-center rounded-2xl border px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                status === s
                  ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--fg)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--fg)] hover:shadow-md",
              )}
            >
              {statusLabel(s)}
            </Link>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full">
            <thead className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-left text-xs font-semibold text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">类型</th>
                <th className="px-4 py-3">标题</th>
                <th className="px-4 py-3">设备</th>
                <th className="px-4 py-3">级别</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading && items.length === 0
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-28" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-72" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-6 w-20 rounded-full" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-6 w-20 rounded-full" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Skeleton className="ml-auto h-9 w-28 rounded-2xl" />
                      </td>
                    </tr>
                  ))
                : items.map((a) => (
                    <tr key={a.id} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3 text-[var(--muted)]">
                        <span className="font-mono text-xs">{a.alert_type}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--fg)]">{a.title}</div>
                        <div className="text-xs text-[var(--muted)]">{formatApiDateTime(a.created_at)}</div>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{a.device_key ?? "—"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={severityVariant(a.severity)}>{severityLabel(a.severity)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(a.status)}>{statusLabel(a.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={!hasRole("admin", "operator") || a.status !== "open"}
                            onClick={() => transitionAlert(a.id, "acked")}
                            className={cx(
                              "h-9 rounded-2xl border px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                              hasRole("admin", "operator") && a.status === "open"
                                ? "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md"
                                : "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70",
                            )}
                          >
                            确认
                          </button>
                          <button
                            type="button"
                            disabled={!hasRole("admin", "operator") || a.status === "resolved"}
                            onClick={() => transitionAlert(a.id, "resolved")}
                            className={cx(
                              "h-9 rounded-2xl border px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                              hasRole("admin", "operator") && a.status !== "resolved"
                                ? "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md"
                                : "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70",
                            )}
                          >
                            解决
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {demoMode ? (
          <div className="border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_2%,transparent)] p-4 text-sm text-[var(--muted)]">
            当前为演示数据：后端告警 API 完成后会自动切换为真实数据与真实处置。
          </div>
        ) : null}
      </Card>
    </div>
  );
}
