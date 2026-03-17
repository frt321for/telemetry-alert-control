## ADDED Requirements

### Requirement: 设备离线产生系统告警
系统 MUST 在设备超过离线阈值未上报（心跳/遥测/事件）时生成“设备离线”告警，并关联 `device_key`。

#### Scenario: 设备离线触发告警
- **WHEN** `dev-001` 超过离线阈值未产生上报并被标记为 `offline`
- **THEN** 系统创建一条类型为 `device.offline` 的告警记录，状态为 `open`

### Requirement: 控制失败或超时产生系统告警
系统 MUST 在控制命令最终 `failed` 或 `timeout` 时生成告警，并关联 `device_key` 与 `request_id`（如适用）。

#### Scenario: 控制超时触发告警
- **WHEN** 某控制命令达到最大重试次数仍未收到回执并被标记为 `timeout`
- **THEN** 系统创建一条类型为 `command.timeout` 的告警记录并可在后台查看

### Requirement: 告警生命周期open/acked/resolved
系统 MUST 支持告警生命周期至少包含：
- `open`: 未确认
- `acked`: 已确认（已有人接手）
- `resolved`: 已恢复/已处理完成
并记录确认人、确认时间与可选备注。

#### Scenario: 操作员确认告警
- **WHEN** `operator` 在后台对某条 `open` 告警执行“确认/ack”
- **THEN** 告警状态变为 `acked`，并记录 ack 用户与时间

### Requirement: 告警查询支持过滤与概览
系统 SHALL 提供告警列表查询能力，支持按状态、类型、级别、设备过滤，并提供概览统计（例如 open 数量）。

#### Scenario: 仅查看未确认告警
- **WHEN** 用户按状态 `open` 过滤告警列表
- **THEN** 系统仅返回未确认告警，并返回总数用于分页/徽标展示
