## ADDED Requirements

### Requirement: 管理后台支持双主题且可持久化
系统 MUST 提供浅色/暗色双主题切换，并将用户选择持久化（例如 localStorage），刷新后保持一致。

#### Scenario: 切换主题后刷新仍保持
- **WHEN** 用户在后台切换到暗色主题并刷新页面
- **THEN** 页面仍以暗色主题渲染且不会闪白（或有最小化的闪烁）

### Requirement: 角色驱动的导航与操作入口
系统 SHALL 根据 RBAC 角色控制后台导航与操作入口：
- `viewer`: 只读页面与组件
- `operator`: 可执行控制下发与告警处置
- `admin`: 额外包含用户/角色管理入口

#### Scenario: viewer不显示控制操作按钮
- **WHEN** `viewer` 打开设备详情页
- **THEN** 页面不展示“下发控制”按钮或展示为禁用并说明原因

### Requirement: MVP信息架构清晰且以体验为先
系统 SHALL 提供最小但清晰的信息架构（IA），至少包含：
- 概览 Dashboard（关键指标与快速入口）
- 设备 Devices（列表/详情/遥测趋势）
- 告警 Alerts（列表/确认/状态）
- 控制日志 Control Logs（列表/详情）
- 用户与角色 Users/Roles（仅 admin）

#### Scenario: 从概览快速进入未确认告警
- **WHEN** 用户在 Dashboard 点击“未确认告警数量”
- **THEN** 系统跳转到 Alerts 列表并自动应用 `open` 过滤

### Requirement: 基础交互体验一致（loading/empty/error）
系统 MUST 在主要页面提供一致的交互反馈：
- 加载态：skeleton 或进度指示
- 空态：清晰的空状态文案与建议动作
- 错误态：可重试与不打断用户的提示（toast/alert）

#### Scenario: 接口失败给出可重试提示
- **WHEN** 设备列表接口请求失败
- **THEN** 页面展示错误提示并提供“重试”按钮，且不出现不可理解的空白页

### Requirement: 基础可访问性与动效克制
系统 SHALL 满足基础可访问性要求（键盘可用、对比度合理），并对动效保持克制，尊重“减少动态效果”偏好（如系统设置）。

#### Scenario: 键盘可操作主要交互
- **WHEN** 用户仅使用键盘在页面中导航并触发操作
- **THEN** 主要按钮/表单/切换控件均可被聚焦并触发，且焦点样式可见
