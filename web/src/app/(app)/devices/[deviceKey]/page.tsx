"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/cx";
import { apiGetDevice, apiSendControl, apiTelemetrySeries, apiTouchDevice, formatApiDateTime, type Device } from "@/lib/api";

function formatTime(value: string | null) {
  return formatApiDateTime(value);
}

function formatClock(tsMs: number | null) {
  if (typeof tsMs !== "number") return "—";
  return new Date(tsMs).toLocaleTimeString("zh-CN", { hour12: false });
}

const TELEMETRY_RANGE_SECONDS = 180;
const TELEMETRY_WINDOW_SECONDS = 3;
const TELEMETRY_POLL_MS = 2_000;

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

function controlStatusLabel(status: string) {
  if (status === "pending") return "待回执";
  if (status === "ok") return "成功";
  if (status === "timeout") return "超时";
  if (status === "error") return "失败";
  return status;
}

function TelemetryPanel({ deviceKey, deviceType }: { deviceKey: string; deviceType: string | null }) {
  const { auth } = useAuth();
  const { toast } = useToast();

  const metrics = useMemo(() => {
    if (deviceType === "sensor") return ["temperature_c", "humidity_pct"];
    if (deviceType === "light") return ["brightness_pct", "power_w"];
    return ["heartbeat"];
  }, [deviceType]);

  const [metric, setMetric] = useState(() => metrics[0] ?? "heartbeat");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [live, setLive] = useState(true);
  const [lastPointTsMs, setLastPointTsMs] = useState<number | null>(null);
  const [points, setPoints] = useState<Array<{ ts_ms: number; value: number }>>([]);
  const errorShownRef = useRef(false);
  const loadRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!metrics.includes(metric)) setMetric(metrics[0] ?? "heartbeat");
  }, [metric, metrics]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const load = async (mode: "initial" | "poll") => {
      if (!auth?.token || inFlight) return;
      inFlight = true;
      if (mode === "initial") {
        setLoading(true);
        setPoints([]);
        setLastPointTsMs(null);
      }
      else setRefreshing(true);
      try {
        const resp = await apiTelemetrySeries(auth.token, deviceKey, metric, {
          range_seconds: TELEMETRY_RANGE_SECONDS,
          window_seconds: TELEMETRY_WINDOW_SECONDS,
        });
        if (cancelled) return;
        setPoints(resp.points);
        setLastPointTsMs(resp.points.at(-1)?.ts_ms ?? null);
        errorShownRef.current = false;
      } catch {
        if (!cancelled && !errorShownRef.current) {
          toast({ title: "遥测加载失败", description: "请检查后端、隧道或 InfluxDB", variant: "warning" });
          errorShownRef.current = true;
        }
      } finally {
        inFlight = false;
        if (!cancelled) {
          if (mode === "initial") setLoading(false);
          setRefreshing(false);
        }
      }
    };

    loadRef.current = async () => {
      await load("poll");
    };
    void load("initial");

    return () => {
      cancelled = true;
      loadRef.current = null;
    };
  }, [auth?.token, deviceKey, metric, toast]);

  useEffect(() => {
    if (!live) return;
    const timerId = window.setInterval(() => {
      void loadRef.current?.();
    }, TELEMETRY_POLL_MS);
    return () => {
      window.clearInterval(timerId);
    };
  }, [live]);

  const series = useMemo(() => {
    if (!points.length) return null;
    const values = points.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(1e-6, max - min);
    const w = 360;
    const left = 10;
    const right = 14;
    const top = 10;
    const bottom = 85;
    const innerW = w - left - right;
    const innerH = bottom - top;

    const samples = points.slice(-72);
    const step = samples.length > 1 ? innerW / (samples.length - 1) : innerW;
    const coords = samples.map((p, idx) => {
      const x = left + idx * step;
      const y = bottom - ((p.value - min) / span) * innerH;
      return { x, y };
    });

    const path = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`).join(" ");
    const area = `${path} L ${coords.at(-1)?.x ?? left} ${bottom} L ${left} ${bottom} Z`;
    const last = samples.at(-1);
    return { path, area, lastValue: last?.value ?? null, min, max };
  }, [points]);

  const id = useMemo(() => `t_${deviceKey.replaceAll("-", "_")}_${metric.replaceAll(".", "_")}`, [deviceKey, metric]);

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_2%,transparent)] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-sm font-semibold text-[var(--fg)]">遥测</div>
            <Badge variant="muted">{metric}</Badge>
            <Badge variant={live ? "success" : "muted"}>{live ? "实时 2 秒" : "已暂停"}</Badge>
            <Badge variant="muted">最新 {formatClock(lastPointTsMs)}</Badge>
            {series?.lastValue != null ? (
              <Badge>
                {series.lastValue.toFixed(2)} <span className="opacity-70">最近值</span>
              </Badge>
            ) : null}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">MQTT → Influx → `/api/telemetry`（最近 3 分钟，自动刷新）</div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!live) void loadRef.current?.();
              setLive((value) => !value);
            }}
            className={cx(
              "h-9 rounded-2xl border px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              live
                ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--fg)]"
                : "border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--fg)] hover:shadow-md",
            )}
          >
            {live ? (refreshing ? "刷新中…" : "暂停实时") : "恢复实时"}
          </button>
          {metrics.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={cx(
                "h-9 rounded-2xl border px-3 text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                m === metric
                  ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--fg)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--fg)] hover:shadow-md",
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
        {loading ? (
          <div className="p-4">
            <Skeleton className="h-[110px] w-full" />
          </div>
        ) : series ? (
          <svg viewBox="0 0 360 90" className="h-[110px] w-full">
            <defs>
              <linearGradient id={`${id}-line`} x1="0" x2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.95" />
                <stop offset="100%" stopColor="var(--accent-2)" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
                <stop offset="100%" stopColor="var(--accent-2)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={series.area} fill={`url(#${id}-fill)`} />
            <path d={series.path} fill="none" stroke={`url(#${id}-line)`} strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        ) : (
          <div className="p-4 text-sm text-[var(--muted)]">暂无数据：先运行模拟器上报遥测。</div>
        )}
      </div>
    </div>
  );
}

export default function DeviceDetailPage() {
  const { deviceKey } = useParams<{ deviceKey: string }>();
  const { auth, hasRole } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [device, setDevice] = useState<Device | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [sending, setSending] = useState(false);
  const [doorDurationMs, setDoorDurationMs] = useState("200");
  const [lightOn, setLightOn] = useState(true);
  const [lightBrightness, setLightBrightness] = useState("60");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!auth?.token) return;
      setLoading(true);
      setNotFound(false);
      try {
        const d = await apiGetDevice(auth.token, deviceKey);
        if (!cancelled) setDevice(d);
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (!cancelled) {
          if (status === 404) setNotFound(true);
          else toast({ title: "加载失败", description: "请检查后端/隧道/CORS", variant: "warning" });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth?.token, deviceKey, toast]);

  if (notFound) {
    return (
      <EmptyState
        title="设备不存在"
        description="请从设备列表进入，或确认 device_key 是否正确。"
        actionHref="/devices"
        actionLabel="返回设备列表"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--fg)]">
              {loading ? "加载中…" : device?.name ?? "—"}
            </h1>
            <Badge variant={statusVariant(device?.status ?? "muted")}>
              {device?.status ? statusLabel(device.status) : "—"}
            </Badge>
          </div>
          <div className="mt-1 text-sm text-[var(--muted)]">
            <span className="font-mono text-xs">{deviceKey}</span>
            {device?.zone_key ? (
              <>
                <span className="mx-2 opacity-40">·</span>
                区域 <span className="font-semibold text-[var(--fg)]">{device.zone_key}</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 sm:mt-0">
          <Link
            href="/devices"
            className="inline-flex h-10 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--fg)] shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            返回
          </Link>

          <button
            type="button"
            disabled={!hasRole("admin", "operator") || loading}
            onClick={async () => {
              if (!auth?.token) return;
              try {
                const updated = await apiTouchDevice(auth.token, deviceKey);
                setDevice(updated);
                toast({ title: "已触达设备", description: "最近在线时间已更新", variant: "success" });
              } catch {
                toast({ title: "触达失败", description: "需要管理员或操作员权限", variant: "warning" });
              }
            }}
            className={cx(
              "inline-flex h-10 items-center justify-center rounded-2xl px-4 text-sm font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              hasRole("admin", "operator")
                ? "bg-[linear-gradient(135deg,var(--accent),color-mix(in_srgb,var(--accent-2)_80%,var(--accent)_20%))] text-white hover:opacity-95"
                : "border border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] text-[var(--muted)] opacity-70",
            )}
            title={hasRole("admin", "operator") ? "更新最近在线时间" : "只读用户无权限"}
          >
            触达
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="text-sm font-semibold text-[var(--fg)]">设备信息</div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-xs font-semibold text-[var(--muted)]">设备类型</div>
              <div className="mt-1 text-sm text-[var(--fg)]">
                {loading ? <Skeleton className="h-4 w-24" /> : device?.device_type ?? "—"}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--muted)]">最近在线</div>
              <div className="mt-1 text-sm text-[var(--fg)]">
                {loading ? <Skeleton className="h-4 w-40" /> : formatTime(device?.last_seen_at ?? null)}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="text-xs font-semibold text-[var(--muted)]">能力</div>
              <pre className="mt-2 overflow-auto rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] p-3 text-xs text-[var(--fg)]">
                {loading ? "加载中…" : JSON.stringify(device?.capabilities ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-[var(--fg)]">控制</div>
            <Badge variant={hasRole("admin", "operator") ? "default" : "muted"}>
              {hasRole("admin", "operator") ? "可操作" : "只读"}
            </Badge>
          </div>
          <div className="mt-3 text-sm text-[var(--muted)]">门禁/照明 控制闭环：request_id 幂等 + 超时重试 + 回执。</div>

          {!hasRole("admin", "operator") ? (
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 text-sm text-[var(--muted)]">
              只读用户仅可查看。
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {device?.device_type === "door" ? (
                <>
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-2">
                    <span className="text-xs font-semibold text-[var(--muted)]">持续时间（ms）</span>
                    <input
                      value={doorDurationMs}
                      onChange={(e) => setDoorDurationMs(e.target.value)}
                      inputMode="numeric"
                      className="h-9 w-28 rounded-xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      placeholder="200"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={async () => {
                      if (!auth?.token) return;
                      setSending(true);
                      try {
                        const duration = Number(doorDurationMs) || 0;
                        const resp = await apiSendControl(auth.token, {
                          device_key: deviceKey,
                          command: "door.unlock",
                          params: duration > 0 ? { duration_ms: duration } : {},
                        });
                        toast({
                          title: resp.status === "ok" ? "下发成功" : "下发完成",
                          description: `${resp.request_id} · ${controlStatusLabel(resp.status)}（${resp.status}） · 尝试 ${resp.attempts} 次`,
                          variant: resp.status === "ok" ? "success" : resp.status === "timeout" ? "warning" : "danger",
                        });
                      } catch {
                        toast({ title: "下发失败", description: "请检查后端/隧道/MQTT", variant: "warning" });
                      } finally {
                        setSending(false);
                      }
                    }}
                    className="inline-flex h-11 w-full items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent),color-mix(in_srgb,var(--accent-2)_80%,var(--accent)_20%))] px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    {sending ? "正在下发…" : "开锁（door.unlock）"}
                  </button>
                </>
              ) : device?.device_type === "light" ? (
                <>
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-2">
                    <span className="text-xs font-semibold text-[var(--muted)]">开关</span>
                    <input
                      type="checkbox"
                      checked={lightOn}
                      onChange={(e) => setLightOn(e.target.checked)}
                      className="size-5 accent-[var(--accent)]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-2">
                    <span className="text-xs font-semibold text-[var(--muted)]">亮度（0-100）</span>
                    <input
                      value={lightBrightness}
                      onChange={(e) => setLightBrightness(e.target.value)}
                      inputMode="numeric"
                      className="h-9 w-28 rounded-xl border border-[var(--border)] bg-[var(--card-solid)] px-3 text-sm text-[var(--fg)] shadow-sm outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      placeholder="60"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={async () => {
                      if (!auth?.token) return;
                      setSending(true);
                      try {
                        const brightness = Number(lightBrightness);
                        const resp = await apiSendControl(auth.token, {
                          device_key: deviceKey,
                          command: "light.set",
                          params: {
                            on: lightOn,
                            ...(Number.isFinite(brightness) ? { brightness } : {}),
                          },
                        });
                        toast({
                          title: resp.status === "ok" ? "下发成功" : "下发完成",
                          description: `${resp.request_id} · ${controlStatusLabel(resp.status)}（${resp.status}） · 尝试 ${resp.attempts} 次`,
                          variant: resp.status === "ok" ? "success" : resp.status === "timeout" ? "warning" : "danger",
                        });
                      } catch {
                        toast({ title: "下发失败", description: "请检查后端/隧道/MQTT", variant: "warning" });
                      } finally {
                        setSending(false);
                      }
                    }}
                    className="inline-flex h-11 w-full items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent),color-mix(in_srgb,var(--accent-2)_80%,var(--accent)_20%))] px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    {sending ? "正在下发…" : "设置灯光 (light.set)"}
                  </button>
                </>
              ) : (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 text-sm text-[var(--muted)]">
                  该设备类型暂无可用控制命令。
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <TelemetryPanel deviceKey={deviceKey} deviceType={device?.device_type ?? null} />
    </div>
  );
}
