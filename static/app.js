/**
 * Linux 系统监控器 - 前端逻辑
 * 使用 Chart.js 和 WebSocket 实现实时数据可视化
 */

// ============== 配置 ==============
const CONFIG = {
    wsUrl: `ws://${window.location.host}/ws`,
    historyLength: 60,  // 显示最近 60 秒的数据
    reconnectInterval: 3000,
    chartColors: {
        blue: 'rgba(88, 166, 255, 1)',
        blueAlpha: 'rgba(88, 166, 255, 0.2)',
        green: 'rgba(63, 185, 80, 1)',
        greenAlpha: 'rgba(63, 185, 80, 0.2)',
        red: 'rgba(248, 81, 73, 1)',
        redAlpha: 'rgba(248, 81, 73, 0.2)',
        yellow: 'rgba(210, 153, 34, 1)',
        purple: 'rgba(163, 113, 247, 1)',
        orange: 'rgba(240, 136, 62, 1)'
    }
};

// ============== 状态管理 ==============
const state = {
    ws: null,
    connected: false,
    history: {
        cpu: [],
        memory: [],
        networkUpload: [],
        networkDownload: [],
        labels: []
    },
    latestProcesses: []
};

// ============== 工具函数 ==============
function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + ' ' + sizes[i];
}

function formatSpeed(bytesPerSec) {
    return formatBytes(bytesPerSec) + '/s';
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getUsageClass(percent) {
    if (percent >= 80) return 'high';
    if (percent >= 50) return 'medium';
    return 'low';
}

// ============== Chart.js 配置 ==============
const chartDefaults = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
        duration: 300
    },
    plugins: {
        legend: {
            labels: {
                color: '#8b949e'
            }
        }
    },
    scales: {
        x: {
            ticks: { color: '#6e7681' },
            grid: { color: 'rgba(48, 54, 61, 0.5)' }
        },
        y: {
            ticks: { color: '#6e7681' },
            grid: { color: 'rgba(48, 54, 61, 0.5)' },
            min: 0,
            max: 100
        }
    }
};

// ============== 图表实例 ==============
let charts = {};

function initCharts() {
    // CPU 时间线图
    charts.cpuTimeline = new Chart(document.getElementById('cpu-timeline-chart'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'CPU 使用率 (%)',
                data: [],
                borderColor: CONFIG.chartColors.blue,
                backgroundColor: CONFIG.chartColors.blueAlpha,
                fill: true,
                tension: 0.4
            }]
        },
        options: { ...chartDefaults }
    });

    // CPU 饼状图
    charts.cpuPie = new Chart(document.getElementById('cpu-pie-chart'), {
        type: 'doughnut',
        data: {
            labels: [],
            datasets: [{
                data: [],
                backgroundColor: [
                    CONFIG.chartColors.blue,
                    CONFIG.chartColors.green,
                    CONFIG.chartColors.yellow,
                    CONFIG.chartColors.purple,
                    CONFIG.chartColors.orange,
                    CONFIG.chartColors.red
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#8b949e',
                        boxWidth: 12,
                        generateLabels: (chart) => {
                            const data = chart.data;
                            return data.labels.map((label, i) => ({
                                text: `${label}: ${data.datasets[0].data[i].toFixed(1)}%`,
                                fillStyle: data.datasets[0].backgroundColor[i],
                                hidden: false,
                                index: i
                            }));
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            return `${label}: ${value.toFixed(1)}%`;
                        }
                    }
                }
            }
        }
    });

    // 内存时间线图
    charts.memoryTimeline = new Chart(document.getElementById('memory-timeline-chart'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: '内存使用率 (%)',
                data: [],
                borderColor: CONFIG.chartColors.green,
                backgroundColor: CONFIG.chartColors.greenAlpha,
                fill: true,
                tension: 0.4
            }]
        },
        options: { ...chartDefaults }
    });

    // 内存饼状图
    charts.memoryPie = new Chart(document.getElementById('memory-pie-chart'), {
        type: 'doughnut',
        data: {
            labels: ['已用', '可用', '缓存'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: [
                    CONFIG.chartColors.red,
                    CONFIG.chartColors.green,
                    CONFIG.chartColors.yellow
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#8b949e', boxWidth: 12 }
                }
            }
        }
    });

    // 网络速率图
    charts.network = new Chart(document.getElementById('network-chart'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: '下载速率',
                    data: [],
                    borderColor: CONFIG.chartColors.green,
                    backgroundColor: CONFIG.chartColors.greenAlpha,
                    fill: true,
                    tension: 0.4
                },
                {
                    label: '上传速率',
                    data: [],
                    borderColor: CONFIG.chartColors.blue,
                    backgroundColor: CONFIG.chartColors.blueAlpha,
                    fill: true,
                    tension: 0.4
                }
            ]
        },
        options: {
            ...chartDefaults,
            scales: {
                ...chartDefaults.scales,
                y: {
                    ...chartDefaults.scales.y,
                    min: 0,
                    max: undefined,
                    ticks: {
                        color: '#6e7681',
                        callback: (value) => formatBytes(value) + '/s'
                    }
                }
            }
        }
    });
}

// ============== 数据更新函数 ==============
function updateCPU(data) {
    // 更新历史记录
    state.history.cpu.push(data.percent);
    if (state.history.cpu.length > CONFIG.historyLength) {
        state.history.cpu.shift();
    }

    // 更新时间标签
    const now = new Date();
    const label = now.toLocaleTimeString('zh-CN', { minute: '2-digit', second: '2-digit' });
    state.history.labels.push(label);
    if (state.history.labels.length > CONFIG.historyLength) {
        state.history.labels.shift();
    }

    // 更新时间线图
    charts.cpuTimeline.data.labels = [...state.history.labels];
    charts.cpuTimeline.data.datasets[0].data = [...state.history.cpu];
    charts.cpuTimeline.update('none');

    // 更新饼状图 - 使用进程 CPU 占用数据
    updateCPUPieChart(data.percent);

    // 更新统计信息
    const statsHtml = `
        <div class="stat-item">
            <span class="stat-label">总使用率</span>
            <span class="stat-value ${getUsageClass(data.percent)}">${data.percent.toFixed(1)}%</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">核心数</span>
            <span class="stat-value">${data.count}</span>
        </div>
    `;
    document.getElementById('cpu-stats').innerHTML = statsHtml;
}

function updateCPUPieChart(totalCpuPercent) {
    // 使用最新的进程数据来显示 CPU 占用分布
    if (!state.latestProcesses || state.latestProcesses.length === 0) {
        return;
    }

    // 取 Top 5 进程用于饼状图显示
    const topProcesses = state.latestProcesses.slice(0, 5);
    const topCpuSum = topProcesses.reduce((sum, p) => sum + p.cpu, 0);

    // 计算空闲/其他部分
    const idle = Math.max(0, 100 - totalCpuPercent);
    const other = Math.max(0, totalCpuPercent - topCpuSum);

    // 构建饼状图数据
    const labels = topProcesses.map(p => p.name);
    const chartData = topProcesses.map(p => p.cpu);

    // 添加"其他"和"空闲"
    if (other > 0.1) {
        labels.push('其他');
        chartData.push(other);
    }
    labels.push('空闲');
    chartData.push(idle);

    // 更新图表
    charts.cpuPie.data.labels = labels;
    charts.cpuPie.data.datasets[0].data = chartData;

    // 动态生成颜色（Top 5 用主题色，其他用灰色，空闲用深色）
    const colors = [
        CONFIG.chartColors.blue,
        CONFIG.chartColors.green,
        CONFIG.chartColors.yellow,
        CONFIG.chartColors.purple,
        CONFIG.chartColors.orange
    ];
    while (colors.length < chartData.length - 1) {
        colors.push('rgba(139, 148, 158, 0.8)');
    }
    colors.push('rgba(33, 38, 45, 0.8)');  // 空闲用深色

    charts.cpuPie.data.datasets[0].backgroundColor = colors;
    charts.cpuPie.update('none');
}

function updateMemory(data) {
    // 更新历史记录
    state.history.memory.push(data.percent);
    if (state.history.memory.length > CONFIG.historyLength) {
        state.history.memory.shift();
    }

    // 更新时间线图
    charts.memoryTimeline.data.labels = [...state.history.labels];
    charts.memoryTimeline.data.datasets[0].data = [...state.history.memory];
    charts.memoryTimeline.update('none');

    // 更新饼状图
    const used = data.used - (data.cached || 0);
    charts.memoryPie.data.datasets[0].data = [used, data.available, data.cached || 0];
    charts.memoryPie.update('none');

    // 更新统计信息
    const statsHtml = `
        <div class="stat-item">
            <span class="stat-label">使用率</span>
            <span class="stat-value ${getUsageClass(data.percent)}">${data.percent.toFixed(1)}%</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">已用</span>
            <span class="stat-value">${formatBytes(data.used)}</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">总量</span>
            <span class="stat-value">${formatBytes(data.total)}</span>
        </div>
    `;
    document.getElementById('memory-stats').innerHTML = statsHtml;
}

function updateNetwork(data) {
    // 更新历史记录
    state.history.networkUpload.push(data.upload_speed);
    state.history.networkDownload.push(data.download_speed);
    if (state.history.networkUpload.length > CONFIG.historyLength) {
        state.history.networkUpload.shift();
        state.history.networkDownload.shift();
    }

    // 更新图表
    charts.network.data.labels = [...state.history.labels];
    charts.network.data.datasets[0].data = [...state.history.networkDownload];
    charts.network.data.datasets[1].data = [...state.history.networkUpload];
    charts.network.update('none');

    // 更新统计信息
    const statsHtml = `
        <div class="stat-item">
            <span class="stat-label">下载速率</span>
            <span class="stat-value">${formatSpeed(data.download_speed)}</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">上传速率</span>
            <span class="stat-value">${formatSpeed(data.upload_speed)}</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">总下载</span>
            <span class="stat-value">${formatBytes(data.bytes_recv)}</span>
        </div>
        <div class="stat-item">
            <span class="stat-label">总上传</span>
            <span class="stat-value">${formatBytes(data.bytes_sent)}</span>
        </div>
    `;
    document.getElementById('network-stats').innerHTML = statsHtml;
}

function updateDisk(data) {
    const container = document.getElementById('disk-list');
    if (!data || data.length === 0) {
        container.innerHTML = '<p class="no-data">暂无磁盘数据</p>';
        return;
    }

    container.innerHTML = data.map(disk => `
        <div class="disk-item">
            <div class="disk-header">
                <span class="disk-name">${disk.mountpoint} (${disk.device})</span>
                <span class="disk-usage">${formatBytes(disk.used)} / ${formatBytes(disk.total)}</span>
            </div>
            <div class="disk-progress">
                <div class="disk-progress-bar ${getUsageClass(disk.percent)}" 
                     style="width: ${disk.percent}%"></div>
            </div>
        </div>
    `).join('');
}

function updateProcesses(data) {
    const tbody = document.getElementById('process-tbody');
    if (!data || data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="no-data">暂无进程数据</td></tr>';
        state.latestProcesses = [];
        return;
    }

    // 保存进程数据供 CPU 饼状图使用
    state.latestProcesses = data;

    tbody.innerHTML = data.map(proc => `
        <tr>
            <td>${proc.pid}</td>
            <td>${proc.name}</td>
            <td class="${getUsageClass(proc.cpu)}">${proc.cpu.toFixed(1)}%</td>
            <td>${proc.memory.toFixed(1)}</td>
            <td>${proc.status}</td>
        </tr>
    `).join('');
}

function updateTemperatures(data) {
    const container = document.getElementById('temp-list');
    if (!data || Object.keys(data).length === 0) {
        container.innerHTML = '<p class="no-data">暂无温度数据（仅支持 Linux）</p>';
        return;
    }

    let html = '';
    for (const [sensor, readings] of Object.entries(data)) {
        // 添加设备分类标题
        html += `<div class="temp-group">`;
        html += `<div class="temp-group-title">${sensor}</div>`;
        html += `<div class="temp-group-items">`;

        for (const reading of readings) {
            let tempClass = 'normal';
            if (reading.high && reading.current >= reading.high) {
                tempClass = 'hot';
            } else if (reading.high && reading.current >= reading.high * 0.7) {
                tempClass = 'warm';
            }

            html += `
                <div class="temp-item">
                    <div class="temp-label">${reading.label}</div>
                    <div class="temp-value ${tempClass}">${reading.current.toFixed(1)}°C</div>
                </div>
            `;
        }
        html += `</div></div>`;
    }
    container.innerHTML = html;
}

// ============== WebSocket 连接 ==============
function connectWebSocket() {
    state.ws = new WebSocket(CONFIG.wsUrl);

    state.ws.onopen = () => {
        console.log('WebSocket 连接成功');
        state.connected = true;
        updateConnectionStatus(true);
    };

    state.ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);

            // 忽略心跳消息
            if (data.type === 'heartbeat') return;

            // 更新各项数据
            if (data.cpu) updateCPU(data.cpu);
            if (data.memory) updateMemory(data.memory);
            if (data.network) updateNetwork(data.network);
            if (data.disk) updateDisk(data.disk);
            if (data.processes) updateProcesses(data.processes);
            if (data.temperatures) updateTemperatures(data.temperatures);

            // 更新时间
            if (data.timestamp) {
                document.getElementById('update-time').textContent =
                    `最后更新: ${formatTime(data.timestamp)}`;
            }
        } catch (e) {
            console.error('解析数据失败:', e);
        }
    };

    state.ws.onclose = () => {
        console.log('WebSocket 连接断开，尝试重连…');
        state.connected = false;
        updateConnectionStatus(false);
        setTimeout(connectWebSocket, CONFIG.reconnectInterval);
    };

    state.ws.onerror = (error) => {
        console.error('WebSocket 错误:', error);
    };
}

function updateConnectionStatus(connected) {
    const badge = document.getElementById('connection-status');
    if (connected) {
        badge.textContent = '已连接';
        badge.classList.remove('disconnected');
        badge.classList.add('connected');
    } else {
        badge.textContent = '断开连接';
        badge.classList.remove('connected');
        badge.classList.add('disconnected');
    }
}

// ============== 初始化 ==============
document.addEventListener('DOMContentLoaded', () => {
    initCharts();
    connectWebSocket();
});
