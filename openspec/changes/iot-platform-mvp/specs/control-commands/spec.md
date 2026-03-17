## ADDED Requirements

### Requirement: 控制下发API支持request_id幂等
系统 MUST 提供控制下发 API，支持客户端传入 `request_id` 作为幂等键；当重复提交同一 `request_id` 时 MUST 返回同一条控制记录结果，而不是创建新的控制记录。

#### Scenario: 重复提交同一request_id不产生重复命令
- **WHEN** 客户端用同一 `request_id` 对同一设备提交相同控制请求两次
- **THEN** 系统返回同一条控制记录（相同状态与结果），且不会生成第二条控制日志

### Requirement: 控制消息使用统一MQTT topic与负载
系统 MUST 定义统一的控制下发与回执 topic 与负载格式：
- 下发 Topic：`iot/v1/cmd/<device_key>`
- 回执 Topic：`iot/v1/cmdack/<device_key>`
- 下发 Payload（JSON）至少包含：`request_id`、`command`、`params`（对象）、`ts`
- 回执 Payload（JSON）至少包含：`request_id`、`status`（ok/error/timeout）、`detail`（可选）、`ts`

#### Scenario: 设备回执与请求request_id匹配
- **WHEN** 后端向 `iot/v1/cmd/dev-001` 下发 `request_id=abc` 的命令
- **THEN** 设备在 `iot/v1/cmdack/dev-001` 回执中携带相同 `request_id=abc`

### Requirement: 两类控制命令门禁与照明均可用
系统 MUST 至少支持两类执行器控制：
- 门禁：`door.unlock`（可选 `duration_ms`）
- 照明：`light.set`（参数 `on: true|false`，可选 `brightness`）

#### Scenario: 下发门禁开锁命令
- **WHEN** 操作员对某门禁设备下发 `door.unlock`
- **THEN** 系统发布对应控制消息，并在收到回执后将控制日志标记为成功或失败

### Requirement: 超时与有限重试
系统 MUST 对控制命令实现超时与有限重试：在未收到回执时按配置重试发布，达到最大次数后将控制记录标记为 `timeout`。

#### Scenario: 超时后触发重试并最终超时
- **WHEN** 后端下发控制后在 `ack_timeout_ms` 内未收到回执
- **THEN** 系统按 `max_attempts` 重试发布；若仍未收到回执则将该 `request_id` 标记为 `timeout`

### Requirement: 控制审计日志可查询与回放定位
系统 MUST 记录控制审计日志（ControlLog），至少包含：`request_id`、`device_key`、命令与参数、创建时间、当前状态、尝试次数、最后错误/回执（如有）。

#### Scenario: 管理后台查询控制日志
- **WHEN** 用户在管理后台打开“控制日志”并按设备过滤
- **THEN** 系统返回该设备相关的控制记录列表，并可查看单条记录详情（含状态变化与回执信息）
