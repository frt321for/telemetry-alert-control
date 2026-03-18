## Why

项目已经接近完工，但临门一脚仍缺少“面向验收”的可视反馈：用户需要快速确认 Postgres / InfluxDB / MQTT 是否都通，以及按文档一步步手测时应当看到什么。补上这层后，手工验收会顺畅很多，也更像一个可以交付的成品。

## What Changes

- 为后台增加系统依赖健康摘要，覆盖 Postgres、InfluxDB、MQTT 三项依赖状态。
- 在 Dashboard 增加依赖状态卡，让用户进入后台第一眼就能判断当前联调环境是否正常。
- 编写一份详细的手工测试文档，覆盖启动顺序、验收路径、预期现象与常见失败排查。

## Capabilities

### New Capabilities
- `acceptance-dashboard`: 提供验收导向的依赖健康摘要、仪表盘状态卡与配套手工测试文档。

### Modified Capabilities

(无)

## Impact

- 后端：扩展健康接口返回 MQTT 状态，并补对应测试。
- 前端：Dashboard 新增依赖状态展示。
- 文档：新增详细手工测试说明，作为最终交付验收依据。
