"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/toast/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiHealthDeps, apiListAlerts, apiListDevices, apiPeekJson, type AlertListResponse, type DepsHealthResponse, type DeviceListResponse } from "@/lib/api";

type Stat = { label: string; value: string; hint?: string; href?: string };
type DependencyCard = { name: string; summary: string; detail: string; variant: "success" | "warning" | "danger" | "muted" };

const DASHBOARD_POLL_MS = 5_000;

function roleLabel(role: string | null | undefined) {
  if (!role) return "—";
  if (role === "admin") return "管理员";
  if (role === "operator") return "操作员";
  if (role === "viewer") return "只读用户";
  return role;
}

export default function DashboardPage() {
  const { auth } = useAuth();
  const { toast } = useToast();

  const cachedAll = auth?.token ? apiPeekJson<DeviceListResponse>("/api/devices?limit=1&offset=0", auth.token, 5_000) : null;
  const cachedOnline = auth?.token
    ? apiPeekJson<DeviceListResponse>("/api/devices?status=online&limit=1&offset=0", auth.token, 5_000)
    : null;
  const cachedAlerts = auth?.token
    ? apiPeekJson<AlertListResponse>("/api/alerts?status=open&limit=1&offset=0", auth.token, 2_000)
    : null;
  const hasInitialCache = Boolean(cachedAll || cachedOnline || cachedAlerts);
  const hasInitialCacheRef = useRef(hasInitialCache);
  const toastShownRef = useRef(false);

  const [loading, setLoading] = useState(() => !hasInitialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [totalDevices, setTotalDevices] = useState<number | null>(() => cachedAll?.total ?? null);
  const [onlineDevices, setOnlineDevices] = useState<number | null>(() => cachedOnline?.total ?? null);
  const [openAlerts, setOpenAlerts] = useState<number | null>(() => cachedAlerts?.total ?? null);
  const [deps, setDeps] = useState<DepsHealthResponse | null>(null);

  useEffect(() => {
    hasInitialCacheRef.current = hasInitialCache;
  }, [hasInitialCache]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const load = async (mode: "initial" | "poll") => {
      if (!auth?.token || inFlight) return;
      inFlight = true;
      if (mode === "initial") {
        if (!hasInitialCacheRef.current) setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const [all, online] = await Promise.all([
          apiListDevices(auth.token, { limit: 1, offset: 0 }),
          apiListDevices(auth.token, { status: "online", limit: 1, offset: 0 }),
        ]);
        const [alerts, health] = await Promise.all([
          apiListAlerts(auth.token, { status: "open", limit: 1, offset: 0 }),
          apiHealthDeps(auth.token),
        ]);
        if (cancelled) return;
        setTotalDevices(all.total);
        setOnlineDevices(online.total);
        setOpenAlerts(alerts.total);
        setDeps(health);
        setLastSyncAt(Date.now());
        toastShownRef.current = false;
      } catch {
        if (!cancelled && !toastShownRef.current) {
          toast({ title: "仪表盘加载失败", description: "请确认后端可达且已建隧道", variant: "warning" });
          toastShownRef.current = true;
        }
      } finally {
        inFlight = false;
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load("initial");
    const timerId = window.setInterval(() => {
      void load("poll");
    }, DASHBOARD_POLL_MS);

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearInterval(timerId);
    };
  }, [auth?.token, toast]);

  const stats: Stat[] = useMemo(
    () => [
      {
        label: "设备总数",
        value: totalDevices == null ? "—" : String(totalDevices),
        hint: "来自设备注册表",
        href: "/devices",
      },
      {
        label: "在线设备",
        value: onlineDevices == null ? "—" : String(onlineDevices),
        hint: "基于 last_seen 推断",
        href: "/devices?status=online",
      },
      {
        label: "未确认告警",
        value: openAlerts == null ? "—" : String(openAlerts),
        hint: "device.offline / command.*",
        href: "/alerts?status=open",
      },
    ],
    [onlineDevices, openAlerts, totalDevices],
  );

  const dependencyCards: DependencyCard[] = useMemo(() => {
    if (!deps) {
      return [
        { name: "Postgres", summary: "待检测", detail: "正在读取依赖状态", variant: "muted" },
        { name: "InfluxDB", summary: "待检测", detail: "正在读取依赖状态", variant: "muted" },
        { name: "MQTT", summary: "待检测", detail: "正在读取依赖状态", variant: "muted" },
      ];
    }

    const postgres: DependencyCard = {
      name: "Postgres",
      summary: deps.postgres.ok ? "可用" : "异常",
      detail: deps.postgres.ok ? "数据库连接正常，可读写元数据" : "数据库连通异常，请先检查隧道或密码",
      variant: deps.postgres.ok ? "success" : "danger",
    };

    const influxConfigured = deps.influx.configured;
    const influxOk = deps.influx.ok;
    const influx: DependencyCard = !influxConfigured
      ? { name: "InfluxDB", summary: "未配置", detail: "未配置 Influx，遥测接口会返回空数据", variant: "warning" }
      : influxOk
        ? { name: "InfluxDB", summary: "可用", detail: "遥测写入/查询通路正常", variant: "success" }
        : { name: "InfluxDB", summary: "异常", detail: "Influx 已配置但健康检查失败", variant: "danger" };

    const mqttEnabled = deps.mqtt.enabled;
    const mqttConnected = deps.mqtt.connected;
    const mqttTarget = deps.mqtt.host && deps.mqtt.port ? `${deps.mqtt.host}:${deps.mqtt.port}` : "未提供地址";
    const mqtt: DependencyCard = !mqttEnabled
      ? { name: "MQTT", summary: "未启用", detail: "MQTT 被禁用，模拟器与控制闭环不可用", variant: "warning" }
      : mqttConnected
        ? { name: "MQTT", summary: "已连接", detail: `Broker ${mqttTarget} 已连接`, variant: "success" }
        : { name: "MQTT", summary: deps.mqtt.started ? "连接中断" : "未启动", detail: `目标 ${mqttTarget}，请检查 EMQX 与隧道`, variant: "danger" };

    return [postgres, influx, mqtt];
  }, [deps]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg)]">仪表盘</h1>
          <Badge variant="muted">MVP</Badge>
          <Badge>{roleLabel(auth?.role)}</Badge>
          <Badge variant={refreshing ? "warning" : "success"}>{refreshing ? "同步中" : "实时 5 秒"}</Badge>
        </div>
        <p className="text-sm text-[var(--muted)]">
          基础设施跑在服务器，本地通过 SSH 隧道联调。这里先把“可演示闭环”的骨架搭起来。
        </p>
        <p className="text-xs text-[var(--muted)]">{lastSyncAt ? `最近同步：${new Date(lastSyncAt).toLocaleTimeString("zh-CN", { hour12: false })}` : "正在等待首轮同步…"}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--muted)]">{s.label}</div>
                <div className="mt-2 text-3xl font-semibold tracking-tight text-[var(--fg)]">
                  {loading ? <Skeleton className="h-9 w-20" /> : s.value}
                </div>
                {s.hint ? <div className="mt-2 text-xs text-[var(--muted)]">{s.hint}</div> : null}
              </div>
              {s.href ? (
                <Link
                  href={s.href}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--fg)] shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  查看
                </Link>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">系统依赖状态</div>
            <div className="mt-1 text-sm text-[var(--muted)]">用于判断现在是否适合开始手工验收；若这里发红，优先检查隧道、容器与 `.env`。</div>
          </div>
          <Badge variant={refreshing ? "warning" : "muted"}>{refreshing ? "状态同步中" : "自动同步"}</Badge>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {dependencyCards.map((item) => (
            <div key={item.name} className="rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_2%,transparent)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[var(--fg)]">{item.name}</div>
                <Badge variant={item.variant}>{item.summary}</Badge>
              </div>
              <div className="mt-3 text-sm text-[var(--muted)]">{loading && !deps ? <Skeleton className="h-4 w-full" /> : item.detail}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">接下来</div>
            <div className="mt-1 text-sm text-[var(--muted)]">
              现在已经具备轻量实时视角：设备状态、告警数量会自动同步，适合本地联调和现场演示。
            </div>
          </div>
          <Link
            href="/devices"
            className="mt-3 inline-flex h-10 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent),color-mix(in_srgb,var(--accent-2)_80%,var(--accent)_20%))] px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:mt-0"
          >
            去看设备
          </Link>
        </div>
      </Card>
    </div>
  );
}
