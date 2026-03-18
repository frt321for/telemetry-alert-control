# 后端子项目说明

后端主说明文档请查看仓库根目录：`../README.md`。

本目录是 `FastAPI` 后端工程，常用命令：

```powershell
uv sync
uv run --project backend uvicorn iot_platform.main:app --reload --port 8000
uv run --project backend pytest -q
```