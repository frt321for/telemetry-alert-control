# IoT Platform MVP Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在“服务器仅跑基础设施 + 本地跑后端/前端/模拟器”的约束下，完成可演示的 IoT MVP 骨架（MQTT→入库→查询→控制→告警→后台 UI）。

**Architecture:** 服务器侧用 Docker Compose 部署 EMQX/Postgres/InfluxDB/Redis（端口仅本机监听，资源限额）；本地用 `uv` 启动 FastAPI（含 MQTT subscriber 与控制调度器）与模拟器，用 `pnpm` 启动 Next.js 管理后台（Premium SaaS 视觉方向 + 双主题）。

**Tech Stack:** Python 3.13、FastAPI、SQLModel + Alembic、InfluxDB Client、Redis、aiomqtt、JWT + RBAC、Next.js + TypeScript + pnpm、ECharts、Docker Compose。

---

## Chunk 1: 仓库结构与基础设施（服务器）

### Task 1: 创建仓库目录结构与统一配置样板

**Files:**
- Create: `backend/`
- Create: `web/`
- Create: `infra/server/`
- Create: `infra/server/.env.example`
- Create: `.env.example`

- [ ] **Step 1: 创建目录结构**
  - Run（PowerShell）: `mkdir backend, web, infra, infra/server`
  - Run（Bash）: `mkdir -p backend web infra/server`
  - Expected: 目录存在（注意：Git 不会跟踪空目录）

- [ ] **Step 2: 添加本地 `.env.example`（仅给本地后端/前端用）**
  - Create: `.env.example`
  - Expected: 不包含任何真实 token/密码，仅示例键

- [ ] **Step 3: 添加服务器 `infra/server/.env.example`**
  - Create: `infra/server/.env.example`
  - Expected: 包含 EMQX/Postgres/InfluxDB/Redis 的初始化变量示例

- [ ] **Step 4: 提交**
  - Run: `git add . && git commit -m "chore: scaffold repo structure and env examples"`

### Task 2: 编写“乞丐版”服务器 Docker Compose（含资源限额与本机监听）

**Files:**
- Create: `infra/server/compose.yml`
- Modify: `docs/runbook/ssh-tunnel.md`（如需补充端口/说明）

- [ ] **Step 1: 写 `infra/server/compose.yml`**
  - Requirements:
    - 服务：EMQX、Postgres、InfluxDB 2.x、Redis
    - `ports` 绑定 `127.0.0.1:<hostPort>:<containerPort>`
    - volumes 持久化数据
    - 为每个服务设置资源预算（内存/CPU），并明确采用 `docker compose --compatibility` 让限制生效

- [ ] **Step 2: 配置 InfluxDB 初始化与 24h 留存**
  - Requirements:
    - 使用 `DOCKER_INFLUXDB_INIT_*` 初始化 org/bucket/token
    - bucket 保留策略 24h（建议使用 `DOCKER_INFLUXDB_INIT_RETENTION=24h`）
  - Verify:
    - 通过 InfluxDB UI 或 CLI 查看 bucket retention 为 24h

- [ ] **Step 3: 写最小运行说明（README 或 runbook）**
  - Runbook 必须包含：
    - `cp infra/server/.env.example infra/server/.env`（不要提交）
    - `docker compose -f infra/server/compose.yml --env-file infra/server/.env --compatibility up -d`
    - `docker stats` 观测方法与“内存爆了先降级”的建议

- [ ] **Step 4: 提交**
  - Run: `git add infra/server docs/runbook/ssh-tunnel.md && git commit -m "infra: add low-resource server compose"`

## Chunk 2: 后端骨架（FastAPI + 数据模型 + 鉴权）

### Task 3: 初始化 Python 后端工程（uv + ruff + pytest）

**Files:**
- Create: `backend/pyproject.toml`
- Create: `backend/uv.lock`
- Create: `backend/src/iot_platform/main.py`
- Create: `backend/src/iot_platform/settings.py`
- Create: `backend/tests/test_health.py`

- [ ] **Step 1: 写健康检查测试（RED）**
  - Create: `backend/tests/test_health.py`
  - Test: 期望 `GET /healthz` 返回 200 与 JSON `{ "status": "ok" }`

- [ ] **Step 2: 运行测试确认失败**
  - Run: `cd backend; uv run -m pytest -q`
  - Expected: FAIL（接口/应用未实现）

- [ ] **Step 3: 写最小 FastAPI 应用（GREEN）**
  - Create: `backend/src/iot_platform/main.py`，提供 `/healthz`

- [ ] **Step 4: 再次运行测试确认通过**
  - Run: `cd backend; uv run -m pytest -q`
  - Expected: PASS

- [ ] **Step 5: 提交**
  - Run: `git add backend && git commit -m "feat(backend): add FastAPI skeleton and healthcheck"`

### Task 4: 建立 Postgres 数据模型与 Alembic 迁移

**Files:**
- Create: `backend/src/iot_platform/db/engine.py`
- Create: `backend/src/iot_platform/db/session.py`
- Create: `backend/src/iot_platform/models/*.py`
- Create: `backend/alembic.ini`
- Create: `backend/alembic/env.py`
- Create: `backend/alembic/versions/*.py`
- Test: `backend/tests/test_models_smoke.py`

- [ ] **Step 1: 写模型层 smoke test（RED）**
  - 目标：能在测试环境用 SQLite 建表并插入最小记录（Zone/Device/User/Role）

- [ ] **Step 2: 运行测试确认失败**
  - Run: `cd backend; uv run -m pytest -q`
  - Expected: FAIL（模型/DB 未实现）

- [ ] **Step 3: 实现 SQLModel 模型与 DB engine/session（GREEN）**
  - Requirements:
    - `device_key`/`zone_key` 唯一
    - ControlLog/Alert 基本字段

- [ ] **Step 4: 生成并校验 Alembic 初始迁移**
  - Run: `cd backend; uv run alembic revision --autogenerate -m \"init\"`
  - Run: `cd backend; uv run alembic upgrade head`

- [ ] **Step 5: 运行测试确保通过**
  - Run: `cd backend; uv run -m pytest -q`

- [ ] **Step 6: 提交**
  - Run: `git add backend && git commit -m "feat(backend): add SQLModel models and alembic baseline"`

### Task 5: 实现 JWT 登录 + RBAC 三角色 + 初始化管理员

**Files:**
- Create: `backend/src/iot_platform/auth/*.py`
- Create: `backend/src/iot_platform/api/routers/auth.py`
- Create: `backend/src/iot_platform/api/routers/users.py`
- Modify: `backend/src/iot_platform/main.py`
- Test: `backend/tests/test_auth_rbac.py`

- [ ] **Step 1: 写 RBAC 行为测试（RED）**
  - 覆盖：
    - 登录成功拿到 JWT
    - 未带 token 访问受保护接口返回 401
    - viewer 调用控制接口返回 403（先用占位路由也可）

- [ ] **Step 2: 运行测试确认失败**
  - Run: `cd backend; uv run -m pytest -q`
  - Expected: FAIL

- [ ] **Step 3: 实现最小 auth 模块（GREEN）**
  - JWT 签发/校验
  - 密码哈希（bcrypt）
  - FastAPI 依赖：`require_user` / `require_role(...)`

- [ ] **Step 4: 实现初始化管理员（GREEN）**
  - 机制：启动时若无用户则根据 env 创建 `admin`，并建立 `admin/operator/viewer` 三角色

- [ ] **Step 5: 运行测试确认通过**
  - Run: `cd backend; uv run -m pytest -q`

- [ ] **Step 6: 提交**
  - Run: `git add backend && git commit -m "feat(backend): add jwt auth and rbac roles"`

---

## Notes

- 本计划仅覆盖“能跑起来的骨架 + 鉴权”；MQTT 接入、Telemetry 查询、控制状态机、告警与 Web 体验实现将在后续计划 chunk 继续分解。
- UI 方向：已选择 **Premium SaaS**（浅色高级 SaaS，暗色同构），后续 web 计划将以此为基调产出视觉方案与组件体系。
