# Linux 系统性能监控器 - 技术方案

## 项目概述
一个基于Web的实时Linux系统性能监控器，支持Docker部署到CasaOS。

## 推荐技术栈

### 后端：Python + FastAPI
**选择理由：**
- ✅ `psutil` 库提供完善的系统监控API
- ✅ FastAPI 原生支持 WebSocket，性能优秀
- ✅ 异步编程，支持实时数据推送
- ✅ 容易打包成Docker镜像
- ✅ 代码简洁，开发效率高

### 前端：HTML + Vanilla JavaScript + Chart.js
**选择理由：**
- ✅ 无需复杂构建工具，单文件即可运行
- ✅ Chart.js 提供丰富的图表类型（折线图、饼图）
- ✅ 轻量级，适合嵌入式设备
- ✅ 符合 Web Interface Guidelines

### 通信：WebSocket
**选择理由：**
- ✅ 实时双向通信
- ✅ 低延迟数据推送
- ✅ 自动重连机制

---

## 功能需求

### 1. CPU 使用率监控
- **时间线图**：展示最近N分钟的CPU使用率变化趋势
- **饼状图**：显示当前时刻各CPU核心的使用率分布
- 数据采集：`psutil.cpu_percent(interval=1, percpu=True)`

### 2. 内存使用率监控
- **时间线图**：展示最近N分钟的内存使用趋势
- **饼状图**：显示当前已用/可用/缓存内存占比
- 数据采集：`psutil.virtual_memory()`

### 3. 网络速率监控
- **双线图**：上传速率（Upload）和下载速率（Download）
- 实时计算：通过前后两次 `psutil.net_io_counters()` 计算差值
- 单位转换：自动显示 KB/s, MB/s

### 4. 磁盘使用率监控
- **列表 + 进度条**：展示所有挂载点的使用情况
- 显示信息：挂载点、总容量、已用、可用、使用率
- 数据采集：`psutil.disk_partitions()` + `psutil.disk_usage()`

### 5. 进程列表监控
- **实时列表**：展示占用 CPU 和内存最高的前 10 个进程
- 显示信息：PID、名称、CPU 使用率、内存占用、状态
- 数据采集：`psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_info', 'status'])`

### 6. 温度监控
- **实时数值**：CPU 核心温度检测
- 显示信息：各传感器名称、当前温度、临界温度
- 数据采集：`psutil.sensors_temperatures()` (主要支持 Linux)

---

## 项目结构

```
linux-monitor/
├── Dockerfile
├── requirements.txt
├── main.py              # FastAPI 主程序
├── static/
│   ├── index.html       # 前端页面
│   ├── style.css        # 样式文件
│   └── app.js           # 前端逻辑
└── README.md
```

---

## 技术实现要点

### 后端 (FastAPI)
```python
# 主要功能模块
1. WebSocket 端点：/ws
2. 静态文件服务：/static
3. 数据采集器：
   - collect_cpu_data()
   - collect_memory_data()
   - collect_network_data()
   - collect_disk_data()
   - collect_process_data()
   - collect_temp_data()
4. 定时推送：每1秒通过WebSocket发送JSON数据
```

### 前端 (Chart.js)
```javascript
// 图表配置
1. CPU时间线图：Line Chart (动态更新)
2. CPU饼状图：Doughnut Chart (实时刷新)
3. 内存时间线图：Line Chart (动态更新)
4. 内存饼状图：Doughnut Chart (实时刷新)
5. 网络速率图：Line Chart (双Y轴)
6. 磁盘列表：HTML Table + Progress Bar
7. 进程列表：HTML Table (按 CPU/内存 排序)
8. 温度显示：Badge 或 Simple Gauge 图表
```

### Web Interface Guidelines 合规性

#### ✅ 可访问性 (Accessibility)
- 所有图表添加 `aria-label` 描述
- 使用语义化 HTML：`<main>`, `<section>`, `<h1>-<h6>`
- 键盘导航支持

#### ✅ 性能 (Performance)
- 使用 Chart.js 的 `update()` 而非重绘
- 限制历史数据点数量（最多保留300个点）
- WebSocket 自动重连和心跳检测

#### ✅ 响应式设计
- 使用 CSS Grid 布局
- 适配移动端和桌面端
- `touch-action: manipulation` 优化触摸体验

#### ✅ 暗黑模式
- CSS 变量定义主题色
- `color-scheme: dark` 自动适配
- `prefers-color-scheme` 媒体查询

#### ✅ 文案规范
- 使用数字：`8 cores` 而非 `eight cores`
- 省略号：`Loading…` 而非 `Loading...`
- 主动语态：`Monitoring system` 而非 `System is being monitored`

---

## Docker 配置

### Dockerfile
```dockerfile
FROM python:3.11-slim

WORKDIR /app

# 安装依赖
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 复制代码
COPY . .

# 暴露端口
EXPOSE 8000

# 启动命令
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### requirements.txt
```
fastapi==0.109.0
uvicorn[standard]==0.27.0
websockets==12.0
psutil==5.9.8
```

---

## CasaOS 部署配置

### 环境变量
- `PORT`: 8000 (默认)
- `UPDATE_INTERVAL`: 1 (数据更新间隔，秒)
- `HISTORY_LENGTH`: 300 (历史数据点数量)

### 端口映射
- 容器端口：8000
- 主机端口：自定义（如 8888）

### 卷挂载
- 无需持久化存储

---

## 数据格式示例

### WebSocket 推送数据结构
```json
{
  "timestamp": 1706745600000,
  "cpu": {
    "percent": 45.2,
    "per_cpu": [42.1, 48.3, 43.7, 47.0],
    "count": 4
  },
  "memory": {
    "total": 8589934592,
    "used": 4294967296,
    "available": 4294967296,
    "percent": 50.0,
    "cached": 1073741824
  },
  "network": {
    "upload_speed": 102400,
    "download_speed": 512000,
    "bytes_sent": 1048576000,
    "bytes_recv": 5242880000
  },
  "disk": [
    {
      "mountpoint": "/",
      "device": "/dev/sda1",
      "total": 107374182400,
      "used": 53687091200,
      "free": 53687091200,
   ,
  "processes": [
    {
      "pid": 1234,
      "name": "python",
      "cpu": 12.5,
      "memory": 256.0,
      "status": "running"
    }
  ],
  "temperatures": {
    "cpu-thermal": [
      {
        "label": "core 0",
        "current": 45.0,
        "high": 80.0,
        "critical": 100.0
      }
    ]
  }   "percent": 50.0
    }
  ]
}
```

---

## 开发步骤

1. **搭建后端框架**
   - 创建 FastAPI 应用
   - 配置 WebSocket 端点
   - 实现数据采集函数

2. **开发前端界面**
   - 设计响应式布局
   - 初始化 Chart.js 图表
   - 建立 WebSocket 连接

3. **集成实时更新**
   - 后端定时推送数据
   - 前端接收并更新图表
   - 错误处理和重连机制

4. **Docker 化**
   - 编写 Dockerfile
   - 测试镜像构建
   - 优化镜像大小

5. **测试部署**
   - 本地 Docker 测试
   - CasaOS 部署验证
   - 性能优化

---

## 预期性能指标

- **CPU 占用**：< 2%
- **内存占用**：< 50MB
- **网络带宽**：< 10KB/s
- **更新延迟**：< 100ms
- **镜像大小**：< 150MB

---

## 扩展功能

- ✅ **进程列表监控**：实时展示 Top 10 资源占用进程
- ✅ **温度传感器数据**：CPU 核心温度实时监测
- [ ] GPU 使用率（如有）
- [ ] 历史数据持久化（SQLite）
- [ ] 告警通知（邮件/Webhook）

---

## 参考资料

- FastAPI 官方文档：https://fastapi.tiangolo.com/
- Chart.js 官方文档：https://www.chartjs.org/
- psutil 文档：https://psutil.readthedocs.io/
- Web Interface Guidelines：https://github.com/vercel-labs/web-interface-guidelines
- CasaOS 官方文档：https://casaos.io/

---

## 总结

这个方案具有以下优势：
1. **技术成熟**：所有组件都是生产级别的成熟技术
2. **易于部署**：单一Docker镜像，一键部署
3. **资源友好**：轻量级，适合嵌入式设备
4. **可扩展性**：模块化设计，易于添加新功能
5. **用户友好**：现代化界面，实时更新，响应式设计

推荐从最小可行产品（MVP）开始，先实现核心的4个监控功能，后续根据需求逐步扩展。
