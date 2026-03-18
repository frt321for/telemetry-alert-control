export type LoginResponse = {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  role: "admin" | "operator" | "viewer" | string;
};

export type MeResponse = {
  id: number;
  username: string;
  role: string;
};

export type Zone = {
  id: number;
  zone_key: string;
  name: string;
  description: string | null;
};

export type UserRow = {
  username: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

export type Device = {
  device_key: string;
  name: string;
  device_type: string;
  zone_key: string | null;
  status: string;
  last_seen_at: string | null;
  capabilities: Record<string, unknown> | null;
};

export type DeviceListResponse = {
  total: number;
  limit: number;
  offset: number;
  items: Device[];
};

export type AlertRow = {
  id: number;
  alert_type: string;
  title: string;
  device_key: string | null;
  severity: string;
  status: "open" | "acked" | "resolved" | string;
  request_id: string | null;
  created_at: string;
  acked_at: string | null;
  resolved_at: string | null;
};

export type AlertListResponse = {
  total: number;
  limit: number;
  offset: number;
  items: AlertRow[];
};

export type ControlLogRow = {
  request_id: string;
  device_key: string;
  command: string;
  status: "pending" | "ok" | "error" | "timeout" | string;
  attempts: number;
  created_at: string;
  updated_at: string;
};

export type ControlLogListResponse = {
  total: number;
  limit: number;
  offset: number;
  items: ControlLogRow[];
};

export type ControlCommandRequest = {
  request_id?: string;
  device_key: string;
  command: string;
  params?: Record<string, unknown>;
};

export type ControlCommandResponse = {
  request_id: string;
  device_key: string;
  command: string;
  params: Record<string, unknown> | null;
  status: string;
  attempts: number;
  last_error: string | null;
  ack_payload: Record<string, unknown> | null;
};

export type TelemetryPoint = { ts_ms: number; value: number };

export type TelemetrySeriesResponse = {
  device_key: string;
  metric: string;
  points: TelemetryPoint[];
};

export type DepsHealthResponse = {
  postgres: { ok: boolean };
  influx: { configured: boolean; ok: boolean | null };
  mqtt: {
    enabled: boolean;
    started: boolean | null;
    connected: boolean | null;
    host: string | null;
    port: number | null;
  };
};

const API_ISO_WITHOUT_TZ_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

export function parseApiDateTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = API_ISO_WITHOUT_TZ_RE.test(value) ? `${value}Z` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatApiDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = parseApiDateTime(value);
  if (!date) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

type CacheEntry = { ts_ms: number; value: unknown };

const GET_INFLIGHT = new Map<string, Promise<unknown>>();
const GET_CACHE = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 200;

function apiBaseUrl(): string {
  const direct = process.env.NEXT_PUBLIC_API_DIRECT === "1";
  if (direct) {
    return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:8000";
  }
  return "";
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function cacheKey(url: string, token?: string): string {
  return `${token ?? ""}::${url}`;
}

function cacheGet<T>(key: string, ttlMs: number): T | null {
  const entry = GET_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts_ms > ttlMs) return null;
  return entry.value as T;
}

function cacheSet(key: string, value: unknown): void {
  if (GET_CACHE.size >= MAX_CACHE_ENTRIES) GET_CACHE.clear();
  GET_CACHE.set(key, { ts_ms: Date.now(), value });
}

export function apiPeekJson<T>(path: string, token: string, ttlMs: number): T | null {
  if (!isBrowser()) return null;
  const url = `${apiBaseUrl()}${path}`;
  return cacheGet<T>(cacheKey(url, token), ttlMs);
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
  token?: string,
  opts?: { cacheTtlMs?: number },
): Promise<T> {
  const url = `${apiBaseUrl()}${path}`;
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers);
  if (init?.body != null && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  if (method === "GET" && isBrowser()) {
    const ttlMs = opts?.cacheTtlMs ?? 0;
    const key = cacheKey(url, token);
    if (ttlMs > 0) {
      const cached = cacheGet<T>(key, ttlMs);
      if (cached != null) return cached;
    }
    const inflight = GET_INFLIGHT.get(key);
    if (inflight) return (await inflight) as T;

    const p = (async () => {
      const resp = await fetch(url, { ...init, method, headers });
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        const err = new Error(text || `HTTP ${resp.status}`);
        (err as { status?: number }).status = resp.status;
        throw err;
      }
      const data = (await resp.json()) as T;
      if (ttlMs > 0) cacheSet(key, data);
      return data;
    })();

    GET_INFLIGHT.set(key, p);
    try {
      return await p;
    } finally {
      GET_INFLIGHT.delete(key);
    }
  }

  const resp = await fetch(url, { ...init, method, headers });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    const err = new Error(text || `HTTP ${resp.status}`);
    (err as { status?: number }).status = resp.status;
    throw err;
  }
  return (await resp.json()) as T;
}

export async function apiLogin(username: string, password: string): Promise<LoginResponse> {
  return fetchJson<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function apiMe(token: string): Promise<MeResponse> {
  return fetchJson<MeResponse>("/api/auth/me", { method: "GET" }, token, { cacheTtlMs: 60_000 });
}

export async function apiListZones(token: string): Promise<Zone[]> {
  return fetchJson<Zone[]>("/api/zones", { method: "GET" }, token, { cacheTtlMs: 60_000 });
}

export async function apiCreateZone(
  token: string,
  input: { zone_key: string; name: string; description?: string },
): Promise<Zone> {
  return fetchJson<Zone>(
    "/api/zones",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
}

export async function apiListUsers(token: string): Promise<UserRow[]> {
  return fetchJson<UserRow[]>("/api/users", { method: "GET" }, token, { cacheTtlMs: 5_000 });
}

export async function apiListDevices(
  token: string,
  params: {
    zone_key?: string;
    device_type?: string;
    status?: string;
    limit?: number;
    offset?: number;
  },
): Promise<DeviceListResponse> {
  const usp = new URLSearchParams();
  if (params.zone_key) usp.set("zone_key", params.zone_key);
  if (params.device_type) usp.set("device_type", params.device_type);
  if (params.status) usp.set("status", params.status);
  if (typeof params.limit === "number") usp.set("limit", String(params.limit));
  if (typeof params.offset === "number") usp.set("offset", String(params.offset));

  const qs = usp.toString();
  return fetchJson<DeviceListResponse>(
    `/api/devices${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    token,
    { cacheTtlMs: 5_000 },
  );
}

export async function apiGetDevice(token: string, deviceKey: string): Promise<Device> {
  return fetchJson<Device>(`/api/devices/${encodeURIComponent(deviceKey)}`, { method: "GET" }, token, {
    cacheTtlMs: 5_000,
  });
}

export async function apiTouchDevice(token: string, deviceKey: string): Promise<Device> {
  return fetchJson<Device>(
    `/api/devices/${encodeURIComponent(deviceKey)}/touch`,
    { method: "POST" },
    token,
  );
}

export async function apiListAlerts(
  token: string,
  params: { status?: string; limit?: number; offset?: number; alert_type?: string; severity?: string; device_key?: string },
): Promise<AlertListResponse> {
  const usp = new URLSearchParams();
  if (params.status) usp.set("status", params.status);
  if (params.alert_type) usp.set("alert_type", params.alert_type);
  if (params.severity) usp.set("severity", params.severity);
  if (params.device_key) usp.set("device_key", params.device_key);
  if (typeof params.limit === "number") usp.set("limit", String(params.limit));
  if (typeof params.offset === "number") usp.set("offset", String(params.offset));
  const qs = usp.toString();
  return fetchJson<AlertListResponse>(`/api/alerts${qs ? `?${qs}` : ""}`, { method: "GET" }, token, {
    cacheTtlMs: 2_000,
  });
}

export async function apiAckAlert(token: string, alertId: number): Promise<AlertRow> {
  return fetchJson<AlertRow>(`/api/alerts/${alertId}/ack`, { method: "POST" }, token);
}

export async function apiResolveAlert(token: string, alertId: number): Promise<AlertRow> {
  return fetchJson<AlertRow>(`/api/alerts/${alertId}/resolve`, { method: "POST" }, token);
}

export async function apiHealthDeps(token: string): Promise<DepsHealthResponse> {
  return fetchJson<DepsHealthResponse>("/api/health/deps", { method: "GET" }, token, { cacheTtlMs: 2_000 });
}

export async function apiListControlLogs(
  token: string,
  params: { q?: string; device_key?: string; status?: string; limit?: number; offset?: number },
): Promise<ControlLogListResponse> {
  const usp = new URLSearchParams();
  if (params.q) usp.set("q", params.q);
  if (params.device_key) usp.set("device_key", params.device_key);
  if (params.status) usp.set("status", params.status);
  if (typeof params.limit === "number") usp.set("limit", String(params.limit));
  if (typeof params.offset === "number") usp.set("offset", String(params.offset));
  const qs = usp.toString();
  return fetchJson<ControlLogListResponse>(
    `/api/control-logs${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    token,
    { cacheTtlMs: 0 },
  );
}

export async function apiSendControl(
  token: string,
  input: ControlCommandRequest,
): Promise<ControlCommandResponse> {
  return fetchJson<ControlCommandResponse>(
    "/api/control/commands",
    { method: "POST", body: JSON.stringify({ ...input, params: input.params ?? {} }) },
    token,
  );
}

export async function apiTelemetrySeries(
  token: string,
  deviceKey: string,
  metric: string,
  params: { range_seconds?: number; window_seconds?: number },
): Promise<TelemetrySeriesResponse> {
  const usp = new URLSearchParams();
  usp.set("metric", metric);
  if (typeof params.range_seconds === "number") usp.set("range_seconds", String(params.range_seconds));
  if (typeof params.window_seconds === "number") usp.set("window_seconds", String(params.window_seconds));
  return fetchJson<TelemetrySeriesResponse>(
    `/api/telemetry/${encodeURIComponent(deviceKey)}/series?${usp.toString()}`,
    { method: "GET" },
    token,
    { cacheTtlMs: 0 },
  );
}
