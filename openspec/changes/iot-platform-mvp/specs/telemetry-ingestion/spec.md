## ADDED Requirements

### Requirement: Telemetry上报使用统一MQTT topic 与 JSON 负载
系统 MUST 定义统一的 Telemetry 上报 topic 与负载格式，以便模拟器与后端接入解耦：
- Topic：`iot/v1/telemetry/<device_key>`
- Payload（JSON）至少包含：`metrics`（对象，key 为指标名，value 为数值）
- 可选字段：`ts`（毫秒时间戳；缺省时由服务端接收时间补齐）

#### Scenario: 设备上报温湿度Telemetry
- **WHEN** 设备向 `iot/v1/telemetry/dev-001` 发布 payload `{"ts": 1710000000000, "metrics": {"temperature_c": 23.5, "humidity_pct": 45.2}}`
- **THEN** 后端成功解析并将两条指标写入时序存储，并更新该设备的 `last_seen_at`

### Requirement: 写入时序存储并控制标签基数
系统 MUST 将 Telemetry 写入时序存储，并控制标签（tag）基数以避免资源爆炸；至少应使用 `device_key` 作为关键维度，并避免将高基数字段作为 tag。

#### Scenario: 写入时序时仅使用device_key作为主要tag
- **WHEN** 后端写入 Telemetry
- **THEN** 写入的数据可按 `device_key` 查询聚合且不会产生与请求 ID、原始 payload 等相关的高基数 tag

### Requirement: Telemetry查询API支持最近值与时间范围
系统 SHALL 提供 Telemetry 查询 API，至少支持：
- 查询某设备某指标的最近值（含时间戳）
- 查询某设备某指标在时间范围内的序列数据（可选聚合/降采样参数）

#### Scenario: 查询最近一次温度值
- **WHEN** 客户端查询 `dev-001` 的 `temperature_c` 最近值
- **THEN** 系统返回最新 value 与对应时间戳

### Requirement: 默认留存24小时并可配置
系统 MUST 默认将 Telemetry 留存设置为 24 小时，并允许通过配置调整（用于在不同服务器资源下取舍）。

#### Scenario: 留存窗口外数据不可查询
- **WHEN** 客户端查询超过 24 小时之前的 Telemetry
- **THEN** 系统返回空结果或明确提示无数据（取决于实现），且不会返回已过期数据

### Requirement: 写入失败不导致服务崩溃
系统 MUST 在 Telemetry 写入失败（例如 TSDB 不可用）时进行错误记录与降级处理，不得导致 API 进程直接崩溃退出。

#### Scenario: InfluxDB不可用时继续提供基础API
- **WHEN** InfluxDB 暂时不可用导致写入失败
- **THEN** 系统记录错误并继续保持 API 可用（例如设备列表、鉴权等功能仍可访问）
