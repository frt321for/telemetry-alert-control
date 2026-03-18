# 服务器基础设施（Docker Compose，乞丐版）

目标：在 Ubuntu 24.04 的轻量云服务器上，用最小资源跑起 EMQX / Postgres / InfluxDB / Redis，且端口默认仅监听 `127.0.0.1`，通过 SSH 隧道联调。

## 1) 首次部署

在服务器项目目录下：

1. 准备环境变量文件（不要提交）

   - 复制示例：`cp infra/server/.env.example infra/server/.env`
   - 修改所有 `change_me` 为真实值

2. 启动（推荐带资源兼容模式）

```bash
docker compose -f infra/server/compose.yml --env-file infra/server/.env --compatibility up -d
```

3. 查看运行状态

```bash
docker compose -f infra/server/compose.yml ps
docker stats
```

说明：
- `--compatibility`：让 `deploy.resources.limits` 的 CPU/内存限制在非 Swarm 场景也生效。
- EMQX 镜像使用 `emqx:5`（不是 `emqx/emqx:5`），避免 tag 拉取失败。
- 如遇 OOM，优先下调 InfluxDB 写入频率/设备数量，其次再调大 `INFLUXDB_MEM_LIMIT`。

## 2) 端口策略（默认不对公网暴露）

本项目在 `compose.yml` 中将端口映射写成 `127.0.0.1:host:container`，因此外网无法直连。

本地访问方式见：`docs/runbook/ssh-tunnel.md`。

## 3) 重置环境（危险）

将容器与卷一起删除（会清空 Postgres/InfluxDB 数据）：

```bash
docker compose -f infra/server/compose.yml down -v
```

## 4) MVP 联调验收（本地跑后端/前端/模拟器）

1. 建立 SSH 隧道（含私钥）：见 `docs/runbook/ssh-tunnel.md`

2. 准备本地环境变量

   - 复制：`cp .env.example .env`
   - 填写：`INFLUX_TOKEN` / `JWT_SECRET` 等（`INFLUX_TOKEN` 来自服务器 `infra/server/.env` 里 `DOCKER_INFLUXDB_INIT_ADMIN_TOKEN`）

3. 启动后端（本地）

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn iot_platform.main:app --reload --port 8000
```

4. 启动模拟器（本地）

```bash
cd backend
uv run python -m iot_platform.simulator
```

说明：
- 当前默认上报频率已是 `1s`，进入设备详情页后可直接看到曲线持续变化。
- 如果你想要更丝滑的演示效果，可改为：`uv run python -m iot_platform.simulator --interval-seconds 0.5`

可选故障注入（验证告警/重试）：
- 离线：`--offline-device dev-3`
- 丢回执：`--drop-ack-rate 0.3`
- 延迟回执：`--ack-delay-ms 500`

5. 启动前端（本地）

```bash
cd web
pnpm install
pnpm dev
```

6. 打开管理后台：`http://localhost:3000`

   - 登录：默认 `admin / admin123`（以你的 `.env` 为准）
   - 验收点：
     - Dashboard：设备数 / open 告警数
     - Dashboard：顶部会显示“实时 5 秒”与最近同步时间，无需手动刷新
     - Devices：可见设备、在线状态、最近在线按本地时间显示、详情页 Telemetry 曲线持续变化
     - Alerts：可 Ack / Resolve（operator/admin）
     - Control Logs：下发控制后可见审计日志
     - Users：admin 可见真实账号列表（不再是演示假数据）

7. 详细手工验收脚本：`docs/runbook/manual-test.md`

## 5) 乞丐版资源检查清单

- `docker stats --no-stream`：确认各容器内存未触顶（尤其 EMQX/InfluxDB）
- InfluxDB retention：保持 `24h`（避免磁盘与内存压力）
- 端口：仅绑定 `127.0.0.1`，通过 SSH 隧道访问（不要直接暴露到公网）
