"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/cx";
import {
  apiListDevices,
  apiListZones,
  apiPeekJson,
  apiTouchDevice,
  formatApiDateTime,
  type Device,
  type DeviceListResponse,
  type Zone,
} from "@/lib/api";

function formatTime(value: string | null) {
  return formatApiDateTime(value);
}

function statusVariant(status: string) {
  if (status === "online") return "success";
  if (status === "offline") return "muted";
  if (status === "error") return "danger";
  return "default";
}

function statusLabel(status: string) {
  if (status === "online") return "在线";
  if (status === "offline") return "离线";
  if (status === "error") return "异常";
  return status;
}

export default function DevicesPage() {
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
      <DevicesPageInner />
    </Suspense>
  );
}

function DevicesPageInner() {
  const { auth, hasRole } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const params = useSearchParams();

  const limit = 20;
  const offset = Number(params.get("offset") ?? "0") || 0;
  const status = params.get("status") ?? "";
  const zoneKey = params.get("zone_key") ?? "";
  const deviceType = params.get("device_type") ?? "";
  const q = params.get("q") ?? "";

  const devicesPath = (() => {
    const usp = new URLSearchParams();
    if (zoneKey) usp.set("zone_key", zoneKey);
    if (deviceType) usp.set("device_type", deviceType);
    if (status) usp.set("status", status);
    usp.set("limit", String(limit));
    usp.set("offset", String(offset));
    return `/api/devices?${usp.toString()}`;
  })();

  const cachedZones = auth?.token ? apiPeekJson<Zone[]>("/api/zones", auth.token, 60_000) : null;
  const cachedList = auth?.token ? apiPeekJson<DeviceListResponse>(devicesPath, auth.token, 5_000) : null;

  const [loading, setLoading] = useState(true);
  const [zones, setZones] = useState<Zone[]>(() => cachedZones ?? []);
  const [total, setTotal] = useState(() => cachedList?.total ?? 0);
  const [items, setItems] = useState<Device[]>(() => cachedList?.items ?? []);
  const [reloadKey, setReloadKey] = useState(0);
  const initialLoadRef = useRef(true);
  const hasInitialCacheRef = useRef(Boolean(cachedList));

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  const filteredItems = useMemo(() => {
    if (!q.trim()) return items;
    const needle = q.trim().toLowerCase();
    return items.filter(
      (d) => d.device_key.toLowerCase().includes(needle) || d.name.toLowerCase().includes(needle),
    );
  }, [items, q]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth?.token) return;
      if (initialLoadRef.current && !hasInitialCacheRef.current) setLoading(true);
      try {
        const [z, d] = await Promise.all([
          apiListZones(auth.token),
          apiListDevices(auth.token, {
            zone_key: zoneKey || undefined,
            device_type: deviceType || undefined,
            status: status || undefined,
            limit,
            offset,
          }),
        ]);
        if (cancelled) return;
        setZones(z);
        setTotal(d.total);
        setItems(d.items);
      } catch {
        if (!cancelled) {
          toast({ title: "设备列表加载失败", description: "请检查后端/CORS/隧道", variant: "warning" });
        }
      } finally {
        if (!cancelled) setLoading(false);
        initialLoadRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth?.token, deviceType, offset, reloadKey, status, toast, zoneKey]);

  function setParam(next: Record<string, string>) {
    const usp = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (!v) usp.delete(k);
      else usp.set(k, v);
    });
    if (!("offset" in next)) usp.set("offset", "0");
    router.push(`/devices?${usp.toString()}`);
  }

  if (!loading && items.length === 0 && !status && !zoneKey && !deviceType) {
    return (
      <EmptyState
        title="还没有设备"
        description="先在后端创建区域与设备（或等模拟器接入），这里会展示在线状态与最近活跃时间。"
        actionHref="/dashboard"
        actionLabel="返回仪表盘"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg)]">设备</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            支持过滤分页；在线状态由 last_seen 推断（可调阈值）。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="muted">每页 {limit}</Badge>
          <Badge>共 {total}</Badge>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">搜索（本页内）</span>
            <input
              value={q}
              onChange={(e) => setParam({ q: e.target.value })}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none placeholder:text-[color-mix(in_srgb,var(--muted)_80%,transparent)] focus:ring-2 focus:ring-[var(--ring)]"
              placeholder="设备标识 / 名称"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">状态</span>
            <select
              value={status}
              onChange={(e) => setParam({ status: e.target.value })}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
            >
              <option value="">全部</option>
              <option value="online">在线</option>
              <option value="offline">离线</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">区域</span>
            <select
              value={zoneKey}
              onChange={(e) => setParam({ zone_key: e.target.value })}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
            >
              <option value="">全部</option>
              {zones.map((z) => (
                <option key={z.zone_key} value={z.zone_key}>
                  {z.name} · {z.zone_key}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--muted)]">设备类型</span>
            <input
              value={deviceType}
              onChange={(e) => setParam({ device_type: e.target.value })}
              className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none placeholder:text-[color-mix(in_srgb,var(--muted)_80%,transparent)] focus:ring-2 focus:ring-[var(--ring)]"
              placeholder="door / light / ..."
            />
          </label>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full">
            <thead className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-left text-xs font-semibold text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">设备</th>
                <th className="px-4 py-3">类型</th>
                <th className="px-4 py-3">区域</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3">最近在线</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading && items.length === 0
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-52" />
                        <Skeleton className="mt-2 h-3 w-28" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-32" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-6 w-16 rounded-full" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-40" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Skeleton className="ml-auto h-9 w-20 rounded-2xl" />
                      </td>
                    </tr>
                  ))
                : filteredItems.map((d) => (
                    <tr key={d.device_key} className="border-b border-[var(--border)] last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--fg)]">{d.name}</div>
                        <div className="text-xs text-[var(--muted)]">{d.device_key}</div>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{d.device_type}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">{d.zone_key ?? "—"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(d.status)}>{statusLabel(d.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{formatTime(d.last_seen_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/devices/${encodeURIComponent(d.device_key)}`}
                            className="inline-flex h-9 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--fg)] shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          >
                            详情
                          </Link>
                          <button
                            type="button"
                            disabled={!hasRole("admin", "operator")}
                          onClick={async () => {
                              if (!auth?.token) return;
                              try {
                                await apiTouchDevice(auth.token, d.device_key);
                                toast({
                                  title: "已触达设备",
                                  description: "最近在线时间已更新（用于在线推断）",
                                  variant: "success",
                                });
                                setReloadKey((x) => x + 1);
                              } catch {
                                toast({
                                  title: "触达失败",
                                  description: "请检查后端/隧道或权限（operator/admin）",
                                  variant: "warning",
                                });
                              }
                            }}
                            className={cx(
                              "inline-flex h-9 items-center justify-center rounded-2xl px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                              hasRole("admin", "operator")
                                ? "border border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md"
                                : "border border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70",
                            )}
                            title={hasRole("admin", "operator") ? "更新最近在线时间" : "只读用户无权限"}
                          >
                            触达
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] p-4 text-sm text-[var(--muted)]">
          <div>
            第 <span className="font-semibold text-[var(--fg)]">{currentPage}</span> / {totalPages} 页
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setParam({ offset: String(Math.max(0, offset - limit)) })}
              disabled={offset <= 0}
              className={cx(
                "h-10 rounded-2xl border px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                offset <= 0
                  ? "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md",
              )}
            >
              上一页
            </button>
            <button
              type="button"
              onClick={() => setParam({ offset: String(offset + limit) })}
              disabled={offset + limit >= total}
              className={cx(
                "h-10 rounded-2xl border px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                offset + limit >= total
                  ? "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:shadow-md",
              )}
            >
              下一页
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
