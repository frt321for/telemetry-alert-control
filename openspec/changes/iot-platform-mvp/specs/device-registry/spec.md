## ADDED Requirements

### Requirement: 系统维护Zone与Device实体
系统 MUST 维护园区区域（Zone）与设备（Device）实体，至少包含：
- Zone：`zone_key`（唯一标识）、名称、描述（可选）
- Device：`device_key`（唯一标识）、名称、类型、所属 `zone_key`、能力（遥测指标/可执行命令）、状态（online/offline）、`last_seen_at`

#### Scenario: 创建Zone与Device
- **WHEN** 管理员通过 API 创建一个 Zone 并在该 Zone 下注册一个 Device
- **THEN** 设备在设备列表中可见，并可被用于 MQTT topic 与控制下发

### Requirement: 设备列表支持过滤与分页
系统 SHALL 提供设备列表查询能力，支持按 `zone_key`、设备类型、在线状态过滤，并支持分页。

#### Scenario: 仅查看某区域的离线设备
- **WHEN** 操作员按 `zone_key` 与 `offline` 状态过滤设备列表
- **THEN** 系统仅返回该区域离线设备且结果可分页浏览

### Requirement: 在线状态基于最后心跳或最近上报推断
系统 MUST 根据设备的心跳或最近一次上报（遥测/事件）更新时间推断在线状态，并提供可配置的离线阈值（例如 N 秒无上报则离线）。

#### Scenario: 设备超过阈值未上报被标记离线
- **WHEN** 某设备超过离线阈值未产生任何上报
- **THEN** 系统将其状态更新为 `offline`，并可被告警模块使用

### Requirement: device_key为跨系统主键
系统 MUST 将 `device_key` 作为跨系统一致主键，用于：
- MQTT topic 路由
- 遥测与控制日志关联
- 管理后台路由与详情页查询

#### Scenario: 使用device_key查询设备详情
- **WHEN** 客户端通过 `device_key` 调用设备详情接口
- **THEN** 系统返回该设备元数据、状态与最近活动时间
