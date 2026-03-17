## 1. 项目基线与工具链

- [ ] 1.1 建立仓库基础目录结构（`backend/`、`web/`、`infra/`、`docs/`）
- [ ] 1.2 配置 Python 项目骨架：`pyproject.toml` + `uv` 工作流 + `ruff` + `pytest`
- [ ] 1.3 配置 Web 项目骨架：Next.js + TypeScript + `pnpm` + lint/format
- [ ] 1.4 补齐统一配置加载（本地 `.env` + 示例 `.env.example`，不提交敏感信息）

## 2. 服务器基础设施（乞丐版）

- [ ] 2.1 编写服务器侧 `docker compose`：EMQX/Postgres/InfluxDB/Redis（端口仅绑定 `127.0.0.1`）
- [ ] 2.2 为各容器添加资源限制与默认推荐预算（CPU/内存），并记录可调参数
- [ ] 2.3 配置 InfluxDB 初始化（org/bucket/token）与 Telemetry 默认 24h 留存
- [ ] 2.4 输出联调文档：SSH 隧道端口映射表与示例命令（本地偏移端口）

## 3. 后端服务骨架（FastAPI）

- [ ] 3.1 初始化 FastAPI 应用、健康检查与结构化日志
- [ ] 3.2 建立 Postgres 数据模型（Zone/Device/User/Role/ControlLog/Alert）与 Alembic 迁移
- [ ] 3.3 建立 InfluxDB 客户端封装与连接健康检查（失败时降级不崩溃）

## 4. 鉴权与RBAC

- [ ] 4.1 实现用户名+密码登录签发 JWT（含过期时间）
- [ ] 4.2 实现 RBAC 三角色权限校验（admin/operator/viewer）并覆盖关键接口
- [ ] 4.3 实现初始化管理员机制（首次启动初始化或一次性命令）避免锁死

## 5. 设备与区域管理

- [ ] 5.1 实现 Zone CRUD（最小可用）与列表查询
- [ ] 5.2 实现 Device 注册/更新/列表过滤分页/详情查询
- [ ] 5.3 实现设备在线状态推断（离线阈值配置）与 `last_seen_at` 更新

## 6. MQTT Telemetry 接入

- [ ] 6.1 定义并实现 `iot/v1/telemetry/<device_key>` 解析与校验（`metrics` 必填）
- [ ] 6.2 将 Telemetry 写入 InfluxDB（控制 tag 基数）并处理写入失败不崩溃
- [ ] 6.3 提供 Telemetry 查询 API：最近值 + 时间范围序列（含可选聚合/降采样）

## 7. 控制闭环（门禁 + 照明）

- [ ] 7.1 实现控制下发 API（支持 `request_id` 幂等；未提供则生成）
- [ ] 7.2 实现 MQTT 下发/回执 topic：`iot/v1/cmd/<device_key>` 与 `iot/v1/cmdack/<device_key>`
- [ ] 7.3 实现控制状态机与审计日志（尝试次数、回执、错误、状态流转）
- [ ] 7.4 实现超时与有限重试（可配置 `ack_timeout_ms` / `max_attempts`）

## 8. 系统告警（最小闭环）

- [ ] 8.1 设备离线告警：离线时创建 `device.offline` 告警（open）
- [ ] 8.2 控制失败/超时告警：创建 `command.failed` / `command.timeout` 告警
- [ ] 8.3 告警 API：列表过滤分页 + ack/resolved 生命周期（记录 ack 用户与时间）

## 9. 设备模拟器

- [ ] 9.1 实现模拟器框架（asyncio）：按配置生成设备与指标上报
- [ ] 9.2 实现两类执行器行为：门禁与照明（处理命令并回执，支持幂等）
- [ ] 9.3 提供故障注入：离线/丢包/延迟（用于验证告警与重试）

## 10. Web 管理后台（体验优先）

- [ ] 10.1 搭建双主题设计系统（主题切换持久化，基础对比度与动效偏好）
- [ ] 10.2 实现导航信息架构：Dashboard / Devices / Alerts / Control Logs / Users(admin)
- [ ] 10.3 实现设备列表与详情页（含遥测趋势图、在线状态、搜索过滤）
- [ ] 10.4 实现告警列表与处置（open/acked/resolved）与概览统计入口
- [ ] 10.5 实现控制日志查看与“下发控制”最小交互（按角色显示/禁用）

## 11. 验收与回归

- [ ] 11.1 编写最小联调验收脚本/步骤：隧道→启动后端→启动模拟器→后台可见数据
- [ ] 11.2 编写后端关键路径测试（鉴权、RBAC、幂等、超时重试的核心逻辑）
- [ ] 11.3 编写“乞丐版资源预算”检查清单（容器内存、Influx 留存、写入频率建议）
