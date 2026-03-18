# 物联网平台 MVP 手工测试文档

本文档用于项目最终验收，按顺序执行即可。建议一边测试一边勾选。

## 1. 测试目标

验证以下能力已经可用：

- 登录与 RBAC
- Dashboard 实时统计与依赖状态
- 设备列表、设备详情、最近在线本地时间显示
- 遥测曲线实时刷新
- 控制闭环（门禁 / 照明）
- 告警闭环（open / acked / resolved）
- 控制日志记录
- 用户页真实数据

## 2. 前置条件

### 2.1 服务器侧基础设施已运行

服务器上至少应有以下容器正常运行：

- `iot-postgres`
- `iot-redis`
- `iot-influxdb`
- `iot-emqx`

可在服务器检查：

```bash
docker ps
docker stats --no-stream
```

### 2.2 本地 SSH 隧道已建立

本地需要把服务器依赖映射到以下端口：

- MQTT：`11883`
- Postgres：`15432`
- InfluxDB：`18086`
- Redis：`16379`

如果你用私钥连接，记得带 `-i "你的私钥.pem"`。

### 2.3 本地环境变量已配置

确认项目根目录 `.env` 已填写正确，重点检查：

- `DATABASE_URL`
- `INFLUX_URL`
- `INFLUX_TOKEN`
- `MQTT_HOST`
- `MQTT_PORT`
- `BOOTSTRAP_ADMIN_USERNAME`
- `BOOTSTRAP_ADMIN_PASSWORD`

## 3. 启动顺序

### 3.1 启动后端

在 PowerShell 中：

```powershell
cd H:\iot\backend
uv run --project backend uvicorn iot_platform.main:app --reload --port 8000
```

预期：

- 控制台显示 `Uvicorn running on http://127.0.0.1:8000`
- 无启动异常

### 3.2 启动前端

```powershell
cd H:\iot\web
pnpm dev
```

预期：

- 控制台显示 `Ready`
- 可访问 `http://localhost:3000`

### 3.3 启动模拟器

推荐先用默认 1 秒频率：

```powershell
cd H:\iot\backend
uv run --project backend python -m iot_platform.simulator
```

如果你想要更丝滑的曲线演示：

```powershell
cd H:\iot\backend
uv run --project backend python -m iot_platform.simulator --interval-seconds 0.5
```

预期：

- 模拟器启动后持续打印 `sim.start` 等日志
- 后端开始接收 MQTT 上报

## 4. 核心验收步骤

## 4.1 登录

操作：

1. 打开 `http://localhost:3000/login`
2. 使用管理员账号登录（默认通常为 `admin / admin123`，以你的 `.env` 为准）

预期：

- 成功进入 Dashboard
- 左侧导航可见：`仪表盘 / 设备 / 告警 / 控制日志 / 用户`

## 4.2 Dashboard

操作：

1. 进入 Dashboard 页面
2. 观察顶部徽标和统计卡片 10 秒以上

预期：

- 顶部出现 `实时 5 秒` 或 `同步中`
- 显示 `最近同步：HH:mm:ss`
- 统计卡片显示：设备总数、在线设备、未确认告警
- 新增的“系统依赖状态”区域显示：`Postgres / InfluxDB / MQTT`

理想状态：

- `Postgres = 可用`
- `InfluxDB = 可用`
- `MQTT = 已连接`

若这里异常，优先排查：

- SSH 隧道是否断开
- 服务器容器是否运行
- 根目录 `.env` 是否配置正确

## 4.3 用户页真实数据

操作：

1. 点击左侧 `用户`

预期：

- 页面不是演示数据
- 至少能看到 `admin`
- 表格列包含：`用户名 / 角色 / 状态 / 创建时间`
- 创建时间按本地时间显示

补充验证：

- 如果你已创建 `viewer1` 或其他用户，应能在这里看到真实记录

## 4.4 设备列表

操作：

1. 点击左侧 `设备`
2. 观察 3 台默认模拟设备（通常为 `dev-1 / dev-2 / dev-3`）
3. 点击 `在线` 过滤

预期：

- 能看到设备名称、设备类型、区域、最近在线
- 最近在线显示为本地时间，不应出现明显 UTC 偏差
- 默认运行模拟器时，设备状态应大多为 `在线`

## 4.5 设备详情与遥测曲线

操作：

1. 打开 `dev-2` 或 `dev-3` 设备详情页
2. 停留 10～20 秒

预期：

- 页面展示 `最近在线`
- 遥测卡片显示 `实时 2 秒`
- `最新 HH:mm:ss` 持续跳动
- 曲线持续刷新，不需要手动刷新页面

可选验证：

1. 点击 `暂停实时`
2. 确认曲线停止更新
3. 点击 `恢复实时`

预期：

- 恢复后曲线继续更新

## 4.6 门禁控制闭环

操作：

1. 打开 `dev-1` 详情页（门禁设备）
2. 触发 `door.unlock`

预期：

- 页面提示控制成功
- 请求不会长时间卡死
- 稍后在 `控制日志` 中看到一条新记录
- 状态应为 `成功` 或在短时间内从 `待回执` 变成 `成功`

## 4.7 照明控制闭环

操作：

1. 打开 `dev-2` 详情页（照明设备）
2. 下发 `light.set`

预期：

- 请求成功
- 控制日志新增一条 `light.set`
- 状态正确

## 4.8 控制日志

操作：

1. 进入 `控制日志`
2. 搜索刚才的设备或 request_id

预期：

- 能看到门禁/照明控制记录
- 包含设备、命令、状态、尝试次数、创建时间
- 创建时间为本地时间显示

## 4.9 告警闭环

### 场景 A：设备离线告警

重新启动模拟器时使用：

```powershell
cd H:\iot\backend
uv run --project backend python -m iot_platform.simulator --offline-device dev-3
```

操作：

1. 等待离线阈值过去
2. 打开 `告警`

预期：

- 出现 `device.offline`
- 状态为 `未确认`

继续操作：

1. 点击 `确认`
2. 再点击 `解决`

预期：

- 告警状态依次变成 `已确认`、`已解决`

### 场景 B：控制超时/失败告警（选测）

可用丢包注入：

```powershell
cd H:\iot\backend
uv run --project backend python -m iot_platform.simulator --drop-ack-rate 0.8
```

然后再下发门禁或照明控制。

预期：

- 可能出现 `command.timeout` 或 `command.failed`
- 告警页可见对应告警
- 控制日志中状态为 `超时` 或 `失败`

## 5. 权限验收（选测）

如果你已有 `viewer` 账号，可测试：

1. 使用只读账号登录

预期：

- 可查看仪表盘、设备、告警、日志
- 无法进行控制操作
- 无法处置告警
- 无法访问 `用户` 页面

## 6. 最终通过标准

满足以下条件即可视为项目验收通过：

- 能登录后台
- Dashboard 统计正常、依赖状态正常
- 用户页展示真实账号
- 设备列表与设备详情正常
- 遥测曲线实时刷新
- 至少完成 1 次门禁或照明控制闭环
- 控制日志能看到记录
- 告警闭环至少完成 1 次 ack / resolve

## 7. 常见问题排查

### 7.1 Dashboard 里 MQTT 发红

优先检查：

- 服务器上的 EMQX 容器是否还在运行
- 本地 `11883` 端口的 SSH 隧道是否还开着
- `.env` 的 `MQTT_HOST` / `MQTT_PORT` 是否正确

### 7.2 设备详情没有曲线

优先检查：

- 模拟器是否已启动
- Dashboard 中 `InfluxDB` 是否为 `可用`
- 后端是否能正常访问 InfluxDB

### 7.3 最近在线时间不对

优先检查：

- 前端是否已更新到最新代码
- 后端是否已更新到最新代码
- 浏览器系统时间是否正确

### 7.4 控制日志没有新增记录

优先检查：

- MQTT 是否为 `已连接`
- 模拟器是否正在运行
- 下发控制的设备类型是否正确

## 8. 测试结论记录模板

你可以按下面格式记录最终结果：

```text
测试时间：
测试环境：

[ ] 登录通过
[ ] Dashboard 正常
[ ] 用户页真实数据正常
[ ] 设备列表正常
[ ] 遥测曲线实时刷新正常
[ ] 门禁控制闭环正常
[ ] 照明控制闭环正常
[ ] 控制日志正常
[ ] 告警闭环正常

备注：
```
