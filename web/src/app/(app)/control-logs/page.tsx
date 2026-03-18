"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/cx";
import { apiListControlLogs, formatApiDateTime, type ControlLogRow as ApiControlLogRow } from "@/lib/api";

type LogStatus = "pending" | "ok" | "error" | "timeout";

type LogRow = ApiControlLogRow;

function statusVariant(status: string) {
  if (status === "ok") return "success";
  if (status === "timeout") return "warning";
  if (status === "error") return "danger";
  return "muted";
}

function statusLabel(status: string) {
  if (status === "pending") return "待回执";
  if (status === "ok") return "成功";
  if (status === "timeout") return "超时";
  if (status === "error") return "失败";
  return status;
}

export default function ControlLogsPage() {
  const { auth, hasRole } = useAuth();
  const canControl = hasRole("admin", "operator");

  const [loading, setLoading] = useState(true);
  const [now] = useState(() => Date.now());
  const [demoMode, setDemoMode] = useState(false);
  const [items, setItems] = useState<LogRow[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | LogStatus>("");

  const demoData: LogRow[] = useMemo(
    () => [
      {
        request_id: "req_01H-demo-001",
        device_key: "dev-1",
        command: "door.unlock",
        status: "ok",
        attempts: 1,
        created_at: new Date(now - 1000 * 60 * 12).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 12).toISOString(),
      },
      {
        request_id: "req_01H-demo-002",
        device_key: "dev-2",
        command: "light.set",
        status: "timeout",
        attempts: 3,
        created_at: new Date(now - 1000 * 60 * 40).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 38).toISOString(),
      },
      {
        request_id: "req_01H-demo-003",
        device_key: "dev-3",
        command: "light.set",
        status: "pending",
        attempts: 1,
        created_at: new Date(now - 1000 * 60 * 2).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 1).toISOString(),
      },
      {
        request_id: "req_01H-demo-004",
        device_key: "dev-4",
        command: "door.unlock",
        status: "error",
        attempts: 1,
        created_at: new Date(now - 1000 * 60 * 85).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 84).toISOString(),
      },
    ],
    [now],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth?.token) return;
      setLoading(true);
      setDemoMode(false);
      try {
        const resp = await apiListControlLogs(auth.token, { limit: 50, offset: 0 });
        if (cancelled) return;
        setItems(resp.items);
        setTotal(resp.total);
      } catch {
        if (!cancelled) {
          setDemoMode(true);
          setItems(demoData);
          setTotal(demoData.length);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth?.token, demoData]);

  const filtered = items.filter((x) => {
    const okQ =
      !q.trim() ||
      x.request_id.toLowerCase().includes(q.trim().toLowerCase()) ||
      x.device_key.toLowerCase().includes(q.trim().toLowerCase());
    const okS = !status || x.status === status;
    return okQ && okS;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg)]">控制日志</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            控制闭环完成后，这里会展示真实审计日志（request_id 幂等、尝试次数、ack/错误）。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="muted">{demoMode ? "演示" : "接口"}</Badge>
          <Badge>{total == null ? "—" : `共 ${total} 条`}</Badge>
          {canControl ? (
            <Link
              href="/devices"
              className={cx(
                "inline-flex h-10 items-center justify-center rounded-2xl border px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md",
              )}
            >
              去下发控制
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className={cx(
                "inline-flex h-10 items-center justify-center rounded-2xl border px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70",
              )}
            >
              去下发控制
            </button>
          )}
        </div>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">搜索</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none placeholder:text-[color-mix(in_srgb,var(--muted)_80%,transparent)] focus:ring-2 focus:ring-[var(--ring)]"
              placeholder="按 request_id 或 device_key 搜索"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">状态</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "" | LogStatus)}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
            >
              <option value="">全部</option>
              <option value="pending">待回执</option>
              <option value="ok">成功</option>
              <option value="error">失败</option>
              <option value="timeout">超时</option>
            </select>
          </label>
          <div className="flex items-end justify-end">
            <Badge>{filtered.length} 条</Badge>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full">
            <thead className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-left text-xs font-semibold text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">请求</th>
                <th className="px-4 py-3">设备</th>
                <th className="px-4 py-3">命令</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3">尝试次数</th>
                <th className="px-4 py-3">创建时间</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading && items.length === 0
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-48" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-28" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-6 w-20 rounded-full" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-10" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-40" />
                      </td>
                    </tr>
                  ))
                : filtered.map((x) => (
                    <tr key={x.request_id} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-[var(--fg)]">{x.request_id}</span>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{x.device_key}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[var(--fg)]">{x.command}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(x.status)}>{statusLabel(x.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{x.attempts}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">
                        {formatApiDateTime(x.created_at)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_2%,transparent)] p-4 text-sm text-[var(--muted)]">
          {demoMode
            ? "当前为演示数据：后端控制闭环未就绪/不可达时自动回退。"
            : "提示：在设备详情页可下发 door/light 控制，日志会出现在这里。"}
        </div>
      </Card>
    </div>
  );
}
