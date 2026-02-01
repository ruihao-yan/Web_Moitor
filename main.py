"""
Linux 系统性能监控器 - FastAPI 主程序
基于 WebSocket 实时推送系统监控数据
"""

import asyncio
import json
import time
from typing import Dict, List, Any
from contextlib import asynccontextmanager

import psutil
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse


# ============== 配置 ==============
UPDATE_INTERVAL = 5  # 数据更新间隔（秒）
HISTORY_LENGTH = 300  # 历史数据点数量


# ============== 数据采集器 ==============
class SystemMonitor:
    """系统监控数据采集器"""
    
    def __init__(self):
        self._prev_net_io = psutil.net_io_counters()
        self._prev_time = time.time()
    
    def collect_cpu_data(self) -> Dict[str, Any]:
        """采集 CPU 使用率数据"""
        per_cpu = psutil.cpu_percent(interval=None, percpu=True)
        return {
            "percent": psutil.cpu_percent(interval=None),
            "per_cpu": per_cpu,
            "count": psutil.cpu_count()
        }
    
    def collect_memory_data(self) -> Dict[str, Any]:
        """采集内存使用数据"""
        mem = psutil.virtual_memory()
        return {
            "total": mem.total,
            "used": mem.used,
            "available": mem.available,
            "percent": mem.percent,
            "cached": getattr(mem, 'cached', 0)
        }
    
    def collect_network_data(self) -> Dict[str, Any]:
        """采集网络速率数据"""
        current_io = psutil.net_io_counters()
        current_time = time.time()
        
        time_delta = current_time - self._prev_time
        if time_delta > 0:
            upload_speed = (current_io.bytes_sent - self._prev_net_io.bytes_sent) / time_delta
            download_speed = (current_io.bytes_recv - self._prev_net_io.bytes_recv) / time_delta
        else:
            upload_speed = 0
            download_speed = 0
        
        self._prev_net_io = current_io
        self._prev_time = current_time
        
        return {
            "upload_speed": upload_speed,
            "download_speed": download_speed,
            "bytes_sent": current_io.bytes_sent,
            "bytes_recv": current_io.bytes_recv
        }
    
    def collect_disk_data(self) -> List[Dict[str, Any]]:
        """采集磁盘使用数据"""
        disks = []
        for partition in psutil.disk_partitions():
            try:
                usage = psutil.disk_usage(partition.mountpoint)
                disks.append({
                    "mountpoint": partition.mountpoint,
                    "device": partition.device,
                    "total": usage.total,
                    "used": usage.used,
                    "free": usage.free,
                    "percent": usage.percent
                })
            except (PermissionError, OSError):
                # 跳过无法访问的分区
                continue
        return disks
    
    def collect_process_data(self) -> List[Dict[str, Any]]:
        """采集进程数据（Top 10）
        
        注意：psutil 的 cpu_percent 返回的是所有核心的累计值
        例如：16 核 CPU 满载时，单进程最高可达 1600%
        需要除以核心数才能得到整体 CPU 的占用百分比
        """
        cpu_count = psutil.cpu_count() or 1
        processes = []
        for proc in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_info', 'status']):
            try:
                pinfo = proc.info
                # 将 CPU 使用率归一化到整体 CPU 占用百分比（0-100%）
                raw_cpu = pinfo['cpu_percent'] or 0
                normalized_cpu = raw_cpu / cpu_count
                processes.append({
                    "pid": pinfo['pid'],
                    "name": pinfo['name'],
                    "cpu": normalized_cpu,
                    "memory": pinfo['memory_info'].rss / (1024 * 1024) if pinfo['memory_info'] else 0,
                    "status": pinfo['status']
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        
        # 按 CPU 使用率排序，取前 10 个
        processes.sort(key=lambda x: x['cpu'], reverse=True)
        return processes[:10]
    
    def collect_temp_data(self) -> Dict[str, List[Dict[str, Any]]]:
        """采集温度传感器数据，返回中文标签"""
        # 传感器名称翻译映射
        sensor_names = {
            'coretemp': 'CPU 温度',
            'cpu_thermal': 'CPU 温度',
            'cpu-thermal': 'CPU 温度',
            'acpitz': '主板温度',
            'nvme': '固态硬盘',
            'drivetemp': '硬盘温度',
            'iwlwifi_1': '无线网卡',
            'pch_skylake': '芯片组',
            'amdgpu': 'AMD 显卡',
            'nvidia': 'NVIDIA 显卡',
            'radeon': 'AMD 显卡',
            'k10temp': 'AMD CPU',
            'it8728': '主板传感器',
            'nct6775': '主板传感器',
        }
        
        temps = {}
        try:
            sensors = psutil.sensors_temperatures()
            for name, entries in sensors.items():
                # 翻译传感器名称
                display_name = sensor_names.get(name.lower(), name)
                
                temp_list = []
                for i, entry in enumerate(entries):
                    # 翻译标签名称
                    label = entry.label or ''
                    if label.lower().startswith('core'):
                        # Core 0 -> CPU 核心 0
                        core_num = label.split()[-1] if label.split() else str(i)
                        chinese_label = f"CPU 核心 {core_num}"
                    elif label.lower() == 'package id 0':
                        chinese_label = "CPU 整体"
                    elif label.lower() == 'composite':
                        chinese_label = "整体温度"
                    elif label.lower() == 'sensor 1':
                        chinese_label = "传感器 1"
                    elif label.lower() == 'sensor 2':
                        chinese_label = "传感器 2"
                    elif not label:
                        chinese_label = f"传感器 {i + 1}"
                    else:
                        chinese_label = label
                    
                    temp_list.append({
                        "label": chinese_label,
                        "current": entry.current,
                        "high": entry.high,
                        "critical": entry.critical
                    })
                
                temps[display_name] = temp_list
        except AttributeError:
            # Windows 系统不支持温度传感器
            pass
        return temps
    
    def collect_all(self) -> Dict[str, Any]:
        """采集所有监控数据"""
        return {
            "timestamp": int(time.time() * 1000),
            "cpu": self.collect_cpu_data(),
            "memory": self.collect_memory_data(),
            "network": self.collect_network_data(),
            "disk": self.collect_disk_data(),
            "processes": self.collect_process_data(),
            "temperatures": self.collect_temp_data()
        }


# ============== WebSocket 连接管理 ==============
class ConnectionManager:
    """WebSocket 连接管理器"""
    
    def __init__(self):
        self.active_connections: List[WebSocket] = []
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
    
    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
    
    async def broadcast(self, message: str):
        """向所有连接广播消息"""
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                disconnected.append(connection)
        
        for conn in disconnected:
            self.disconnect(conn)


# ============== 全局实例 ==============
monitor = SystemMonitor()
manager = ConnectionManager()


# ============== 后台任务 ==============
async def broadcast_system_data():
    """定时广播系统监控数据"""
    while True:
        if manager.active_connections:
            data = monitor.collect_all()
            await manager.broadcast(json.dumps(data))
        await asyncio.sleep(UPDATE_INTERVAL)


# ============== 应用生命周期 ==============
@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时：创建后台任务
    task = asyncio.create_task(broadcast_system_data())
    yield
    # 关闭时：取消后台任务
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


# ============== FastAPI 应用 ==============
app = FastAPI(
    title="Linux System Monitor",
    description="实时 Linux 系统性能监控器",
    version="1.0.0",
    lifespan=lifespan
)

# 挂载静态文件目录
app.mount("/static", StaticFiles(directory="static"), name="static")


# ============== 路由 ==============
@app.get("/")
async def root():
    """返回主页面"""
    return FileResponse("static/index.html")


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket 端点 - 实时系统监控数据"""
    await manager.connect(websocket)
    try:
        # 立即发送一次数据
        data = monitor.collect_all()
        await websocket.send_text(json.dumps(data))
        
        # 保持连接，接收心跳
        while True:
            try:
                message = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=30.0
                )
                # 处理心跳或其他消息
                if message == "ping":
                    await websocket.send_text("pong")
            except asyncio.TimeoutError:
                # 发送心跳检测
                await websocket.send_text(json.dumps({"type": "heartbeat"}))
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)


@app.get("/api/system")
async def get_system_data():
    """HTTP API - 获取当前系统状态（可选）"""
    return monitor.collect_all()


# ============== 主程序入口 ==============
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
