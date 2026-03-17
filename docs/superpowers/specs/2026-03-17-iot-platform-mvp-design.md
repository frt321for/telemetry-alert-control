# IoT Platform MVP（轻量服务器 + 本地开发）设计说明

**日期**：2026-03-17  
**OpenSpec 变更**：`openspec/changes/iot-platform-mvp/`（proposal/design/specs/tasks）  

## 1. 背景与约束

- 服务器：Ubuntu 24.04，Docker 29.3.0，内存约 1.6Gi + swap 4Gi，磁盘 40G（可用约 29G）
- 形态：基础设施部署在服务器；后端 API、Web 管理后台、设备模拟器在本地运行
- 联调：服务器端口默认仅监听 `127.0.0.1`，本地通过 SSH 隧道访问
- 目标：功能不求全，但必须“可演示闭环 + 体验好看好用 + 可演进”

## 2. MVP 范围（What）

### 2.1 数据链路

模拟设备 → MQTT(EMQX,1883) → 本地后端接入/清洗 → InfluxDB(telemetry, 24h) + Postgres(业务) → API → Web 后台

### 2.2 关键能力

- 设备与区域：Zone/Device 注册与查询、在线状态、最后活跃时间
- 遥测：统一 MQTT topic/JSON 上报；写入时序存储；提供最近值与时间范围查询
- 控制：门禁 + 照明两类；`request_id` 幂等；超时与有限重试；控制审计日志
- 告警：系统级告警（设备离线、命令失败/超时）；ack/resolved 生命周期
- 鉴权：RBAC 三角色（admin/operator/viewer）
- Web 后台：双主题 + 体验优先（loading/empty/error 一致，导航清晰，角色驱动入口）

## 3. 架构（How）

### 3.1 组件划分

- 服务器（Docker Compose）：
  - EMQX（MQTT）
  - Postgres（业务数据）
  - InfluxDB（Telemetry 24h 留存）
  - Redis（短期状态：幂等去重键/限流/在线状态加速；不作为主存储）
- 本地（uv/pnpm）：
  - Backend：FastAPI + 后台 MQTT subscriber + 控制调度器
  - Simulator：asyncio 模拟器（上报 + 执行器回执 + 故障注入）
  - Web：Next.js 管理后台（双主题）

### 3.2 MQTT 约定（MVP）

- Telemetry：
  - Topic：`iot/v1/telemetry/<device_key>`
  - Payload：`{"ts": 1710000000000, "metrics": { "<metric>": <number>, ... }}`
  - 约定：`ts` 为 **epoch 毫秒时间戳**（可选）；缺省时由服务端以接收时间补齐
- Command：
  - Downlink：`iot/v1/cmd/<device_key>`
  - Ack：`iot/v1/cmdack/<device_key>`
  - Payload（下发）：`{request_id, command, params, ts}`
  - Payload（回执）：`{request_id, status, detail?, ts}`

### 3.3 数据分层

- Postgres：Zone/Device/User/Role/ControlLog/Alert（强一致与审计）
- InfluxDB：Telemetry（低基数 tag，默认 24h 留存）
- 降级预案：InfluxDB 不稳时，Telemetry 可改落 Postgres（保持 API 输出契约不变）

## 4. 资源预算与部署策略

- 基础原则：端口不对公网暴露；容器设置 CPU/内存上限；InfluxDB 强制 24h 留存；控制写入频率与设备规模
- 运行检查：`docker stats` 观察 EMQX/Influx/Postgres 峰值；以“不触发 OOM”为优先级
- 联调方式：标准 SSH 隧道映射表见 `docs/runbook/ssh-tunnel.md`

## 5. Web 体验目标（UI/UX）

- 双主题（浅/暗）切换持久化；减少主题切换闪烁
- 清晰 IA：Dashboard / Devices / Alerts / Control Logs / Users(admin)
- 一致反馈：skeleton、空态、错误可重试、非阻塞 toast
- 基础可访问性：键盘可用、对比度合理、尊重减少动效偏好

## 6. 验收标准（Definition of Done）

- 服务器：Compose 一键启动；端口仅本机监听；资源限额生效且运行稳定
- 本地：建立 SSH 隧道后，后端可连接 Postgres/Influx/Redis 与 MQTT
- 模拟器：能持续上报 Telemetry；能响应两类控制并回执；可注入离线/延迟
- 后端：鉴权/RBAC 生效；设备/遥测/控制/告警 API 可用；控制具备幂等与重试
- 后端：告警状态机生效（open/acked/resolved），记录关键字段（如 ack_user/ack_at、resolved_at）
- Web：双主题生效；核心页面（Dashboard/Devices/Alerts/Control Logs/Users）可用且体验一致（loading/empty/error）；权限驱动导航与操作入口；键盘可用且焦点样式可见

## 7. 规格索引（与能力对齐）

- `infra-remote-compose`：`openspec/changes/iot-platform-mvp/specs/infra-remote-compose/spec.md`
- `auth-rbac`：`openspec/changes/iot-platform-mvp/specs/auth-rbac/spec.md`
- `device-registry`：`openspec/changes/iot-platform-mvp/specs/device-registry/spec.md`
- `telemetry-ingestion`：`openspec/changes/iot-platform-mvp/specs/telemetry-ingestion/spec.md`
- `control-commands`：`openspec/changes/iot-platform-mvp/specs/control-commands/spec.md`
- `system-alerts`：`openspec/changes/iot-platform-mvp/specs/system-alerts/spec.md`
- `admin-console-ui`：`openspec/changes/iot-platform-mvp/specs/admin-console-ui/spec.md`

## 8. 参考（可追溯）

- OpenSpec：`openspec/changes/iot-platform-mvp/proposal.md`
- OpenSpec：`openspec/changes/iot-platform-mvp/design.md`
- OpenSpec：`openspec/changes/iot-platform-mvp/specs/`
- OpenSpec：`openspec/changes/iot-platform-mvp/tasks.md`
