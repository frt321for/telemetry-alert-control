# Backend（FastAPI）

## 本地运行

1) 安装依赖（uv）

```powershell
cd backend
uv sync
```

2) 启动

```powershell
uv run uvicorn iot_platform.main:app --reload --port 8000
```

3) 健康检查

- `GET http://127.0.0.1:8000/healthz`

