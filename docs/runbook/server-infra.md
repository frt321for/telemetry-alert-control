# 服务器基础设施（Docker Compose，乞丐版）

目标：在 Ubuntu 24.04 的轻量云服务器上，用最小资源跑起 EMQX / Postgres / InfluxDB / Redis，且端口默认仅监听 `127.0.0.1`，通过 SSH 隧道联调。

## 1) 首次部署

在服务器项目目录下：

1. 准备环境变量文件（不要提交）

   - 复制示例：`cp infra/server/.env.example infra/server/.env`
   - 修改所有 `change_me` 为真实值

2. 启动（推荐带资源兼容模式）

```bash
docker compose -f infra/server/compose.yml --env-file infra/server/.env --compatibility up -d
```

3. 查看运行状态

```bash
docker compose -f infra/server/compose.yml ps
docker stats
```

说明：
- `--compatibility`：让 `deploy.resources.limits` 的 CPU/内存限制在非 Swarm 场景也生效。
- 如遇 OOM，优先下调 InfluxDB 写入频率/设备数量，其次再调大 `INFLUXDB_MEM_LIMIT`。

## 2) 端口策略（默认不对公网暴露）

本项目在 `compose.yml` 中将端口映射写成 `127.0.0.1:host:container`，因此外网无法直连。

本地访问方式见：`docs/runbook/ssh-tunnel.md`。

## 3) 重置环境（危险）

将容器与卷一起删除（会清空 Postgres/InfluxDB 数据）：

```bash
docker compose -f infra/server/compose.yml down -v
```
