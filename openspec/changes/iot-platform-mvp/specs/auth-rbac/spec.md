## ADDED Requirements

### Requirement: 用户可使用用户名密码登录获取JWT
系统 SHALL 提供用户名+密码登录，并在认证成功后签发访问令牌（JWT）。

#### Scenario: 登录成功返回JWT
- **WHEN** 用户提供正确的用户名与密码调用登录接口
- **THEN** 系统返回可用于后续请求的 JWT（含过期时间）

### Requirement: API必须基于JWT鉴权
除明确标记为公开的健康检查等接口外，系统 MUST 对 API 请求进行 JWT 鉴权；未携带或无效令牌 MUST 返回 `401`。

#### Scenario: 未携带令牌访问受保护接口
- **WHEN** 客户端不携带 Authorization 访问受保护接口
- **THEN** 系统返回 `401 Unauthorized`

### Requirement: RBAC三角色与最小权限矩阵
系统 MUST 支持 `admin` / `operator` / `viewer` 三角色，并按最小权限原则约束能力：
- `admin`: 用户与角色管理、设备管理、控制下发、查看/处置告警
- `operator`: 设备查看、控制下发、查看/处置告警（不可管理用户/角色）
- `viewer`: 只读查看（不可控制、不可处置告警、不可管理用户/角色）

#### Scenario: viewer不可下发控制
- **WHEN** `viewer` 角色携带有效 JWT 调用控制下发接口
- **THEN** 系统返回 `403 Forbidden`

### Requirement: 角色影响后台菜单与页面访问
系统 SHALL 在管理后台中根据角色显示/隐藏（或禁用）对应菜单项与操作入口，避免用户误操作与权限困惑。

#### Scenario: operator看不到用户管理入口
- **WHEN** `operator` 登录管理后台
- **THEN** 系统不展示“用户/角色管理”菜单或明确提示无权限

### Requirement: 初始化管理员可用且避免锁死
系统 MUST 提供初始化管理员账号的机制（例如首次启动引导、环境变量、或一次性初始化命令），以确保系统可进入可管理状态。

#### Scenario: 首次启动后可使用初始管理员登录
- **WHEN** 系统首次启动并完成初始化
- **THEN** 管理员可以使用初始化凭据登录并创建/管理其他用户
