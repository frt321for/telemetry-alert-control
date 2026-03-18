# 物联网平台 MVP

一个面向本地联调与轻量服务器部署的物联网平台 MVP。

本项目采用以下运行方式：
- 服务器仅运行基础设施：`EMQX`、`Postgres`、`InfluxDB`、`Redis`
- 本地 Windows 机器运行后端 `FastAPI`、前端 `Next.js`、设备模拟器
- 本地通过 `SSH` 隧道访问服务器容器，避免将数据库、MQTT、时序库直接暴露到公网

## 功能概览

- 账号登录与 `RBAC`（`admin` / `operator` / `viewer`）
- 设备与区域管理
- MQTT Telemetry 接入与 InfluxDB 时序查询
- 控制闭环：门禁 `door.unlock`、照明 `light.set`
- 告警闭环：设备离线、命令失败、命令超时
- 控制日志审计
- 中文管理后台，支持 Dashboard、设备列表、设备详情实时曲线、告警页、控制日志页、用户页
- 设备模拟器，支持离线、丢包、延迟等故障注入

## 技术栈

### 后端
- Python `3.13`
- `FastAPI`
- `SQLModel`
- `psycopg`
- `InfluxDB 2`
- `paho-mqtt`
- `uvicorn`
- `uv`

### 前端
- `Next.js 16`
- `React 19`
- `TypeScript`
- `Tailwind CSS 4`
- `pnpm`

### 基础设施
- `EMQX 5`
- `Postgres 16`
- `InfluxDB 2`
- `Redis 7`
- `Docker Compose`

## 目录结构

```text
backend/                 后端服务与测试
web/                     前端管理后台
docs/runbook/            部署、隧道、手工验收文档
infra/server/            服务器 Docker Compose 与环境配置
openspec/                OpenSpec 变更记录
```

## 运行架构

```text
浏览器 -> 本地 Next.js (3000) -> 本地 FastAPI (8000)
                               -> SSH 隧道 -> 服务器容器
                                                 |- EMQX 1883
                                                 |- Postgres 5432
                                                 |- InfluxDB 8086
                                                 |- Redis 6379
```

## 环境要求

### 本地开发机
- Windows
- `Python 3.13+`
- `uv`
- `Node.js`
- `pnpm`
- `Git`
- 可用的 `ssh` 客户端

### 服务器
- Ubuntu 24.04
- 已安装 Docker
- 可用内存约 `1G`
- 已开启 `22` 端口供 SSH 使用

## 快速开始

## 1. 配置本地环境变量

在项目根目录复制：

```powershell
Copy-Item .env.example .env
```

然后按实际情况填写 `.env`，重点关注：
- `DATABASE_URL`
- `INFLUX_URL`
- `INFLUX_TOKEN`
- `MQTT_HOST`
- `MQTT_PORT`
- `BOOTSTRAP_ADMIN_USERNAME`
- `BOOTSTRAP_ADMIN_PASSWORD`

## 2. 服务器部署基础设施

先在服务器准备 `infra/server/.env`，再执行：

```bash
docker compose -f infra/server/compose.yml --env-file infra/server/.env --compatibility up -d
```

说明：
- `EMQX` 镜像使用 `emqx:5`
- 各容器都带有资源限制，适配轻量云主机
- 端口默认仅绑定到 `127.0.0.1`

详细说明见：
- `docs/runbook/server-infra.md`
- `docs/runbook/ssh-tunnel.md`

## 3. 建立 SSH 隧道

如果你使用私钥登录，请显式加 `-i`：

```powershell
ssh -i "C:/path/to/your-key.pem" -N -L 11883:127.0.0.1:1883 -L 15432:127.0.0.1:5432 -L 18086:127.0.0.1:8086 -L 16379:127.0.0.1:6379 root@ikun
```

推荐本地端口映射：
- `11883 -> MQTT`
- `15432 -> Postgres`
- `18086 -> InfluxDB`
- `16379 -> Redis`

## 4. 启动后端

```powershell
cd H:\iot\backend
uv sync
uv run --project backend uvicorn iot_platform.main:app --reload --port 8000
```

## 5. 启动前端

```powershell
cd H:\iot\web
pnpm install
pnpm dev
```

打开：
- `http://localhost:3000`

## 6. 启动模拟器

```powershell
cd H:\iot\backend
uv run --project backend python -m iot_platform.simulator
```

更丝滑的曲线演示可用：

```powershell
uv run --project backend python -m iot_platform.simulator --interval-seconds 0.5
```

### 故障注入

设备离线：

```powershell
uv run --project backend python -m iot_platform.simulator --offline-device dev-3
```

命令回执丢包：

```powershell
uv run --project backend python -m iot_platform.simulator --drop-ack-rate 0.8
```

回执延迟：

```powershell
uv run --project backend python -m iot_platform.simulator --ack-delay-ms 500
```

注意：做故障注入前，请先关闭旧的模拟器进程，避免多个实例同时上报导致测试结果互相覆盖。

## 默认登录信息

默认情况下可使用：
- 用户名：`admin`
- 密码：`admin123`

以你本地 `.env` 中的配置为准。

## 页面说明

- `Dashboard`：设备统计、未处理告警、依赖状态
- `Devices`：设备列表、在线状态、最近在线时间
- `Device Detail`：设备详情、实时曲线、控制操作
- `Alerts`：告警查看、确认、解决
- `Control Logs`：控制审计日志
- `Users`：真实用户数据列表（仅管理员）

## 测试与验证

### 后端测试

```powershell
cd H:\iot\backend
uv run --project backend pytest -q
```

### 前端检查

```powershell
cd H:\iot\web
pnpm lint
pnpm build
```

### 手工验收

详细步骤见：
- `docs/runbook/manual-test.md`

## 已解决的关键运行问题

本次收尾已补上以下稳定性问题：
- Influx 写入连接陈旧导致的“有在线状态但无曲线”问题
- 数据库会话未及时释放导致的 `idle in transaction` 锁阻塞问题
- Postgres 连接增加事务空闲超时与锁等待超时，避免整站被单个脏事务拖死

## 文档索引

- `docs/runbook/server-infra.md`：服务器基础设施部署
- `docs/runbook/ssh-tunnel.md`：SSH 隧道建立方式
- `docs/runbook/manual-test.md`：完整手工验收清单

## 当前交付状态

当前业务 MVP 已完成，可直接提交。

可选但非必须的后续项：
- GitHub Actions / CI
- OpenSpec 变更归档
- 提交前的 Git 清理与分组提交说明

如果你只想先完成项目交付，这三个都不是阻塞项。