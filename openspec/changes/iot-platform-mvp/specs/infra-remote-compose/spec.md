## ADDED Requirements

### Requirement: Server-side基础设施可一键启动且低资源可用
系统 MUST 提供服务器侧的 Docker Compose 配置，使得在 Ubuntu 24.04 + Docker 环境中可通过单条命令启动基础设施，并满足轻量资源约束（约 1.6Gi 内存 + swap）。

#### Scenario: 服务器上成功启动基础设施
- **WHEN** 运维在服务器目录执行 `docker compose up -d`
- **THEN** EMQX、Postgres、InfluxDB、Redis 容器均处于运行状态且通过健康检查（如已配置）或可被探活

### Requirement: 服务端口默认不对公网暴露
系统 MUST 将服务器侧服务端口默认绑定到 `127.0.0.1`（或仅内部网络），不得默认监听 `0.0.0.0`，以确保只能通过 SSH 隧道/私网访问。

#### Scenario: Postgres端口不对公网监听
- **WHEN** 服务器启动基础设施
- **THEN** Postgres 的 `5432` 仅监听 `127.0.0.1`，外网无法直接连接

### Requirement: 容器资源限制可配置并有推荐预算
系统 MUST 在 Compose 配置中为各服务提供可配置的资源预算（CPU/内存），并给出默认推荐值以降低 OOM 风险。

#### Scenario: InfluxDB设置内存上限
- **WHEN** 运维按文档设置 InfluxDB 的内存限制参数并启动
- **THEN** InfluxDB 进程在可用内存不足时不会拖垮整机，且可通过日志定位资源压力

### Requirement: 数据持久化与一键清理策略
系统 MUST 使用命名卷（或等价机制）持久化 Postgres/InfluxDB/Redis 的关键数据，并提供“重置环境”的清理步骤（删除卷）以便复现与演示。

#### Scenario: 重启容器后数据仍存在
- **WHEN** 运维重启基础设施容器
- **THEN** Postgres 业务数据与 InfluxDB 时序数据仍可查询到（在留存窗口内）

### Requirement: 本地联调的SSH隧道规范
系统 MUST 提供文档化的 SSH 隧道端口映射方案（建议使用本地偏移端口避免冲突），覆盖 MQTT、Postgres、InfluxDB、Redis 的访问方式。

#### Scenario: 本地通过隧道访问服务器Postgres
- **WHEN** 开发者建立到服务器的 `ssh -L` 隧道并连接本地端口
- **THEN** 本地应用可以像连接本机一样访问服务器 Postgres（通过转发端口）

### Requirement: InfluxDB默认Telemetry留存24小时
系统 MUST 将 Telemetry 默认留存策略设置为 24 小时（或等价配置），以控制磁盘与内存占用。

#### Scenario: 超过留存期的数据被自动清理
- **WHEN** Telemetry 数据写入并超过 24 小时
- **THEN** 旧数据不再可被查询到（或被降采样/清理，取决于实现）
