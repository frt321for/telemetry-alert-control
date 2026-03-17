## Why

我们需要一个可在“轻量云服务器 + 本地开发机”条件下稳定运行、并且不依赖真实硬件的 IoT 全栈 MVP，用于快速验证端到端链路（设备事件/遥测采集 → 存储 → 查询/可视化 → 控制下发 → 回执与审计）以及形成可复用的工程化骨架。当前服务器资源有限（约 1.6Gi 内存 + 4Gi swap），因此必须在架构与部署层面优先考虑“低资源、可观测、可演进”。

## What Changes

- 在服务器侧以 Docker Compose 部署“乞丐版”基础设施，并对容器做资源限制（CPU/内存），默认仅本机监听端口，通过 SSH 隧道供本地联调。
- 引入 MQTT Broker（优先 EMQX，1883 无 TLS）作为设备接入入口；设备全部由本地 Python 模拟器生成，不依赖真实硬件。
- 新增后端 API 服务（Python）：
  - 设备/区域（Zone/Device）管理与在线状态
  - 遥测数据（Telemetry）写入与查询（InfluxDB，默认 24h 留存）
  - 控制指令下发（门禁/照明两类）+ 回执 + 超时重试 + 幂等与审计日志
  - 系统级告警：设备离线、命令超时/失败等
- 新增 Web 管理后台（Next.js）：
  - 双主题（浅色/暗色）与高质感 UI/UX（功能不求全，但体验要“好看、好用”）
  - 设备列表/详情、遥测趋势、控制日志与告警概览（MVP 级）
- 引入最小鉴权与权限（RBAC）：`admin/operator/viewer` 三角色，覆盖后台与关键接口。
- 补齐工程化与协作：Git 管理、环境变量与本地启动方式文档、基础回归脚本。

## Capabilities

### New Capabilities

- `infra-remote-compose`: 服务器侧基础设施 Compose（EMQX/Postgres/InfluxDB/Redis）与资源限制、端口绑定与本地 SSH 隧道联调规范。
- `auth-rbac`: RBAC 鉴权（admin/operator/viewer）、JWT 会话、权限矩阵与最小可用的用户管理。
- `device-registry`: 园区区域与设备注册/管理、设备类型与能力（传感/执行器）、在线状态与最后心跳。
- `telemetry-ingestion`: MQTT 上报协议与 topic 规范、遥测写入 InfluxDB、查询接口与 24h 留存策略。
- `control-commands`: 门禁与照明两类控制指令：下发、回执、超时重试、幂等（request_id）与控制审计（control_log）。
- `system-alerts`: 平台级告警（设备离线、命令失败/超时），以及后台告警展示的最小闭环。
- `admin-console-ui`: 管理后台信息架构（IA）、双主题设计系统、核心页面与交互体验（以体验为第一优先级）。

### Modified Capabilities

（无）

## Impact

- 新增服务与依赖：EMQX、Postgres、InfluxDB、Redis；本地开发依赖 uv、pnpm。
- 数据模型与存储策略需明确：元数据在 Postgres；遥测在 InfluxDB（受限资源下必须控制写入频率与留存）。
- 联调方式改变：基础设施在服务器，本地通过 SSH 隧道访问；需要明确端口映射、连接串与开发流程。
- 安全边界：服务端口默认不对公网开放；MQTT 暂不启用 TLS（依赖 SSH 隧道/私网保护）。
- 可演进性：MVP 暂不引入 RabbitMQ Streams；后续可在不破坏 MQTT 接入与数据模型的前提下扩展异步事件链路。
