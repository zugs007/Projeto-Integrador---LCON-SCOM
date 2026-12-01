const API_URL = 'http://localhost:3000/api';
const token = localStorage.getItem('token');
const role = localStorage.getItem('role');

// Proteção básica de rota no front-end
if (!token) {
    window.location.href = 'login.html';
}

let activeSetpoint = 30.0;
let lastChartRender = 0;
let historyChartInstance = null;

// Elementos da interface
const matlabBadge = document.getElementById('matlabBadge');
const currentTempDisplay = document.getElementById('currentTempDisplay');
const currentTempHeading = document.getElementById('currentTempHeading');
const lastUpdateText = document.getElementById('lastUpdateText');
const statusSwitch = document.getElementById('statusSwitch');
const statusLabel = document.getElementById('statusLabel');
const setpointInput = document.getElementById('setpointInput');
const controlForm = document.getElementById('controlForm');
const controlFeedback = document.getElementById('controlFeedback');
const tempAlertBanner = document.getElementById('tempAlertBanner');

// Lê as preferências salvas na página de Configurações
function getUIConfig() {
    try {
        const saved = JSON.parse(localStorage.getItem('thermal_ui_config') || '{}');
        return {
            alertMin: Number.isFinite(Number(saved.alertMin)) ? Number(saved.alertMin) : 25,
            alertMax: Number.isFinite(Number(saved.alertMax)) ? Number(saved.alertMax) : 80,
            yMin: Number.isFinite(Number(saved.yMin)) ? Number(saved.yMin) : 20,
            yMax: Number.isFinite(Number(saved.yMax)) ? Number(saved.yMax) : 100
        };
    } catch {
        return { alertMin: 25, alertMax: 80, yMin: 20, yMax: 100 };
    }
}

// Verifica os limites de alerta e exibe/oculta o banner no topo
function checkTemperatureAlert(currentTemp) {
    if (!Number.isFinite(currentTemp) || !tempAlertBanner) return;

    const { alertMin, alertMax } = getUIConfig();

    if (currentTemp > alertMax) {
        tempAlertBanner.textContent = `⚠️ ALERTA: Temperatura atual (${currentTemp.toFixed(2)} °C) acima do limite máximo de ${alertMax} °C!`;
        tempAlertBanner.className = 'alert alert-danger fw-bold mb-4';
        if (currentTempHeading) currentTempHeading.className = 'display-4 fw-bold text-danger my-2';
    } else if (currentTemp < alertMin) {
        tempAlertBanner.textContent = `⚠️ ALERTA: Temperatura atual (${currentTemp.toFixed(2)} °C) abaixo do limite mínimo de ${alertMin} °C!`;
        tempAlertBanner.className = 'alert alert-warning fw-bold mb-4';
        if (currentTempHeading) currentTempHeading.className = 'display-4 fw-bold text-warning my-2';
    } else {
        tempAlertBanner.textContent = `✅ Temperatura dentro da faixa operacional (${alertMin} °C a ${alertMax} °C).`;
        tempAlertBanner.className = 'alert alert-success fw-bold mb-4';
        if (currentTempHeading) currentTempHeading.className = 'display-4 fw-bold text-primary my-2';
    }
}

// Aplica a escala do Eixo Y salva nas configurações ao gráfico em tempo real
function applyRealtimeChartScale() {
    const { yMin, yMax } = getUIConfig();
    if (typeof tempChartInstance !== 'undefined' && tempChartInstance) {
        tempChartInstance.options.scales.y.min = yMin;
        tempChartInstance.options.scales.y.max = yMax;
        tempChartInstance.update('none');
    }
}

// Botão de Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    window.location.href = 'login.html';
});

// Atualiza o texto ao lado do switch ON/OFF
function updateSwitchUI(isOn) {
    statusSwitch.checked = isOn;
    statusLabel.textContent = isOn ? 'Sistema Ligado (ON)' : 'Sistema Desligado (OFF)';
    statusLabel.classList.toggle('text-success', isOn);
    statusLabel.classList.toggle('text-muted', !isOn);
}

statusSwitch.addEventListener('change', () => {
    updateSwitchUI(statusSwitch.checked);
});

// Atualiza o selo de conexão do MATLAB
function updateMatlabBadge(connected) {
    if (connected) {
        matlabBadge.textContent = 'MATLAB: Conectado (TCP 2000)';
        matlabBadge.className = 'badge bg-success me-2';
    } else {
        matlabBadge.textContent = 'MATLAB: Desconectado';
        matlabBadge.className = 'badge bg-danger me-2';
    }
}

// Formata hora curta (HH:MM:SS)
function formatTime(isoString) {
    const date = isoString ? new Date(isoString) : new Date();
    return date.toLocaleTimeString('pt-BR');
}

// 1. Carrega status inicial e histórico do MySQL
async function loadInitialData() {
    try {
        const statusRes = await fetch(`${API_URL}/status`);
        if (statusRes.ok) {
            const statusData = await statusRes.json();
            updateMatlabBadge(statusData.matlab_connected);

            if (statusData.control) {
                activeSetpoint = Number(statusData.control.setpoint) || 30.0;
                setpointInput.value = activeSetpoint;
                updateSwitchUI(statusData.control.status === 'ON');
            }

            if (statusData.latest_reading?.variables?.temperature !== undefined) {
                const temp = Number(statusData.latest_reading.variables.temperature);
                currentTempDisplay.textContent = temp.toFixed(2);
                lastUpdateText.textContent = `Última leitura: ${formatTime(statusData.latest_reading.timestamp)}`;
                checkTemperatureAlert(temp);
            }
        }

        const histRes = await fetch(`${API_URL}/readings?limit=50`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (histRes.status === 401 || histRes.status === 403) {
            localStorage.clear();
            window.location.href = 'login.html';
            return;
        }

        if (histRes.ok) {
            const readings = await histRes.json();
            if (Array.isArray(readings) && readings.length > 0) {
                const ordered = [...readings].reverse();
                const labels = ordered.map(r => formatTime(r.created_at || r.timestamp));
                const temps = ordered.map(r => Number(r.value ?? r.temperature));
                const setpoints = ordered.map(() => activeSetpoint);

                setChartInitialData(labels, temps, setpoints);
            }
        }
    } catch (error) {
        console.error('Erro ao carregar dados iniciais:', error);
    }
}

// 2. Conecta ao stream em tempo real (SSE) do Node.js
function connectSSE() {
    const eventSource = new EventSource(`${API_URL}/events`);

    eventSource.addEventListener('status', (event) => {
        const data = JSON.parse(event.data);
        updateMatlabBadge(data.matlab_connected);
        if (data.control) {
            activeSetpoint = Number(data.control.setpoint) || activeSetpoint;
            setpointInput.value = activeSetpoint;
            updateSwitchUI(data.control.status === 'ON');
        }
    });

    eventSource.addEventListener('connection', (event) => {
        const data = JSON.parse(event.data);
        updateMatlabBadge(data.matlab_connected);
    });

    eventSource.addEventListener('control', (event) => {
        const data = JSON.parse(event.data);
        activeSetpoint = Number(data.setpoint) || activeSetpoint;
        setpointInput.value = activeSetpoint;
        updateSwitchUI(data.status === 'ON');
    });

    eventSource.addEventListener('reading', (event) => {
        const reading = JSON.parse(event.data);
        const temp = Number(reading.variables?.temperature);
        if (!Number.isFinite(temp)) return;

        currentTempDisplay.textContent = temp.toFixed(2);
        lastUpdateText.textContent = `Atualizado às ${formatTime(reading.timestamp)}`;
        checkTemperatureAlert(temp);

        const now = Date.now();
        if (now - lastChartRender >= 250) {
            lastChartRender = now;
            addChartPoint(formatTime(reading.timestamp), temp, activeSetpoint);
        }
    });

    eventSource.onerror = () => {
        updateMatlabBadge(false);
    };
}

// 3. Envio de comando (ON/OFF e Setpoint) para o Node -> MATLAB
controlForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const status = statusSwitch.checked ? 'ON' : 'OFF';
    const setpoint = parseFloat(setpointInput.value);

    controlFeedback.classList.add('d-none');

    try {
        const response = await fetch(`${API_URL}/control`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status, setpoint })
        });

        const data = await response.json();

        if (!response.ok) {
            controlFeedback.textContent = data.error || 'Erro ao enviar comando.';
            controlFeedback.className = 'alert alert-danger py-2 small';
            return;
        }

        activeSetpoint = setpoint;
        controlFeedback.textContent = data.message;
        controlFeedback.className = data.delivered_to_matlab
            ? 'alert alert-success py-2 small'
            : 'alert alert-warning py-2 small';

        if (role === 'admin') {
            loadAdminLogs();
        }
    } catch (error) {
        controlFeedback.textContent = 'Falha de comunicação com a API.';
        controlFeedback.className = 'alert alert-danger py-2 small';
    }
});

// 4. Carregamento de Logs (Somente Admin)
async function loadAdminLogs() {
    const tbody = document.getElementById('logsTableBody');

    try {
        const response = await fetch(`${API_URL}/logs`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-danger text-center">Erro ao carregar logs.</td></tr>';
            return;
        }

        const logs = await response.json();

        if (!Array.isArray(logs) || logs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum registro encontrado.</td></tr>';
            return;
        }

        tbody.innerHTML = logs.map(log => `
            <tr>
                <td>${new Date(log.created_at || log.timestamp).toLocaleString('pt-BR')}</td>
                <td><span class="badge bg-secondary">${log.event_type || log.action || 'EVENTO'}</span></td>
                <td>${log.description || log.details || '-'}</td>
                <td>${log.user_id ?? '-'}</td>
                <td>${log.ip_address || log.ip || '-'}</td>
            </tr>
        `).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-danger text-center">Falha ao conectar com o servidor.</td></tr>';
    }
}

// 5. Séries Históricas, Estatística Descritiva, Outliers e Anomalias
function getPercentile(sorted, p) {
    const index = (sorted.length - 1) * p;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function calculateDescriptiveStats(values) {
    const n = values.length;
    if (n === 0) return null;

    const sorted = [...values].sort((a, b) => a - b);
    const mean = values.reduce((acc, v) => acc + v, 0) / n;

    // Variância amostral (n - 1) quando n > 1
    const sqDiffSum = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0);
    const variance = n > 1 ? sqDiffSum / (n - 1) : 0;
    const stdDev = Math.sqrt(variance);

    // Assimetria (Skewness) e Excesso de Curtose (Kurtosis)
    let skewness = 0;
    let kurtosis = 0;
    if (stdDev > 0) {
        const m3 = values.reduce((acc, v) => acc + Math.pow((v - mean) / stdDev, 3), 0) / n;
        const m4 = values.reduce((acc, v) => acc + Math.pow((v - mean) / stdDev, 4), 0) / n;
        skewness = m3;
        kurtosis = m4 - 3; // Excesso de curtose (0 = distribuição normal)
    }

    // Outliers via método IQR (Tukey)
    const q1 = getPercentile(sorted, 0.25);
    const q3 = getPercentile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;

    const { alertMin, alertMax } = getUIConfig();
    const jumpThreshold = 5.0; // Salto brusco > 5 °C entre leituras consecutivas

    const outlierPoints = [];
    const anomalyPoints = [];

    values.forEach((v, i) => {
        const isOutlier = v < lowerFence || v > upperFence;
        const isOutOfBounds = v < alertMin || v > alertMax;
        const isSuddenJump = i > 0 && Math.abs(v - values[i - 1]) > jumpThreshold;
        const isAnomaly = isOutOfBounds || isSuddenJump;

        outlierPoints.push(isOutlier ? v : null);
        anomalyPoints.push(isAnomaly ? v : null);
    });

    const outlierCount = outlierPoints.filter(v => v !== null).length;
    const anomalyCount = anomalyPoints.filter(v => v !== null).length;

    return {
        n,
        mean,
        variance,
        stdDev,
        skewness,
        kurtosis,
        outlierCount,
        anomalyCount,
        outlierPoints,
        anomalyPoints,
        lowerFence,
        upperFence
    };
}

function renderHistoryChart(labels, temps, outlierPoints, anomalyPoints) {
    const ctx = document.getElementById('historyChart').getContext('2d');
    const { yMin, yMax } = getUIConfig();

    if (historyChartInstance) {
        historyChartInstance.destroy();
    }

    historyChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'Histórico de Temperatura (°C)',
                    data: temps,
                    borderColor: '#198754',
                    backgroundColor: 'rgba(25, 135, 84, 0.12)',
                    borderWidth: 2,
                    tension: 0.2,
                    fill: true,
                    pointRadius: temps.length > 100 ? 0 : 2
                },
                {
                    label: 'Outliers (IQR)',
                    data: outlierPoints,
                    borderColor: '#dc3545',
                    backgroundColor: '#dc3545',
                    showLine: false,
                    pointRadius: 5,
                    pointHoverRadius: 7
                },
                {
                    label: 'Anomalias (Limite/Salto)',
                    data: anomalyPoints,
                    borderColor: '#fd7e14',
                    backgroundColor: '#fd7e14',
                    showLine: false,
                    pointRadius: 4,
                    pointStyle: 'triangle'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            scales: {
                x: { ticks: { maxTicksLimit: 10 } },
                y: {
                    min: yMin,
                    max: yMax,
                    title: { display: true, text: 'Temperatura (°C)' }
                }
            }
        }
    });
}

async function loadHistoricalAnalysis() {
    const limit = document.getElementById('historyLimitSelect')?.value || 200;

    try {
        const res = await fetch(`${API_URL}/readings?limit=${limit}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!res.ok) return;

        const readings = await res.json();
        if (!Array.isArray(readings) || readings.length === 0) return;

        const ordered = [...readings].reverse();
        const labels = ordered.map(r => formatTime(r.created_at || r.timestamp));
        const temps = ordered.map(r => Number(r.value ?? r.temperature)).filter(Number.isFinite);

        const stats = calculateDescriptiveStats(temps);
        if (stats) {
            document.getElementById('statCountBadge').textContent = `N = ${stats.n}`;
            document.getElementById('statMean').textContent = `${stats.mean.toFixed(2)} °C`;
            document.getElementById('statVariance').textContent = stats.variance.toFixed(2);
            document.getElementById('statSkewness').textContent = stats.skewness.toFixed(3);
            document.getElementById('statKurtosis').textContent = stats.kurtosis.toFixed(3);
            document.getElementById('statOutliers').textContent = stats.outlierCount;
            document.getElementById('statAnomalies').textContent = stats.anomalyCount;

            const summaryEl = document.getElementById('anomalySummary');
            if (stats.outlierCount > 0 || stats.anomalyCount > 0) {
                summaryEl.className = 'alert alert-warning py-2 small mb-3';
                summaryEl.textContent = `Detectados ${stats.outlierCount} outlier(s) [faixa IQR: ${stats.lowerFence.toFixed(1)} °C a ${stats.upperFence.toFixed(1)} °C] e ${stats.anomalyCount} anomalia(s) operacional(is). Os pontos estão destacados no gráfico abaixo.`;
            } else {
                summaryEl.className = 'alert alert-success py-2 small mb-3';
                summaryEl.textContent = `Nenhum outlier ou anomalia detectada nas últimas ${stats.n} leituras (faixa IQR: ${stats.lowerFence.toFixed(1)} °C a ${stats.upperFence.toFixed(1)} °C).`;
            }

            renderHistoryChart(labels, temps, stats.outlierPoints, stats.anomalyPoints);
        }
    } catch (error) {
        console.error('Erro ao carregar análise histórica:', error);
    }
}

// Inicialização da página
initTempChart();
applyRealtimeChartScale();
loadInitialData();
connectSSE();
loadHistoricalAnalysis();

document.getElementById('loadHistoryBtn')?.addEventListener('click', loadHistoricalAnalysis);

if (role === 'admin') {
    document.getElementById('adminLogsCard').classList.remove('d-none');
    loadAdminLogs();
    document.getElementById('refreshLogsBtn').addEventListener('click', loadAdminLogs);
}