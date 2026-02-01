# 🖥️ Linux 系统监控器

基于 Web 的实时 Linux 系统性能监控器，支持 Docker 部署到 CasaOS。

![Python](https://img.shields.io/badge/Python-3.11-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.109-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

## ✨ 功能特性

| 监控项 | 说明 |
|--------|------|
| **CPU** | 时间线图 + 进程占用饼状图 |
| **内存** | 时间线图 + 使用分布饼状图 |
| **网络** | 上传/下载速率双线图 |
| **磁盘** | 各挂载点使用进度条 |
| **进程** | Top 10 CPU/内存占用进程 |
| **温度** | CPU 温度传感器（仅 Linux） |

## 🚀 快速开始

### 本地运行

```bash
# 安装依赖
pip install -r requirements.txt

# 启动服务
python main.py
```

访问 http://localhost:8000

### Docker 部署

```bash
# 构建镜像
docker build -t linux-monitor .

# 运行容器
docker run -d -p 8000:8000 --name monitor linux-monitor
```

## 📁 项目结构

```
├── main.py              # FastAPI 后端 + WebSocket
├── requirements.txt     # Python 依赖
├── Dockerfile           # Docker 配置
└── static/
    ├── index.html       # 前端页面
    ├── style.css        # 暗黑主题样式
    └── app.js           # Chart.js 图表逻辑
```

## 🔧 技术栈

- **后端**: FastAPI + WebSocket + psutil
- **前端**: HTML + Vanilla JS + Chart.js
- **样式**: CSS 变量 + 响应式布局 + 暗黑主题

## 📊 数据更新

- WebSocket 实时推送，每秒更新
- 自动重连机制
- 历史数据保留 60 秒

## 📜 License

MIT
