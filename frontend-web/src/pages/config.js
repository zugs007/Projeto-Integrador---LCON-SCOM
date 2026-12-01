const API_URL = 'http://localhost:3000/api';
const token = localStorage.getItem('token');

if (!token) {
    window.location.href = 'login.html';
}

const feedback = document.getElementById('configFeedback');
const cfgSetpoint = document.getElementById('cfgSetpoint');
const cfgStatusSwitch = document.getElementById('cfgStatusSwitch');
const cfgStatusLabel = document.getElementById('cfgStatusLabel');

document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.clear();
    window.location.href = 'login.html';
});

function showFeedback(message, type = 'success') {
    feedback.textContent = message;
    feedback.className = `alert alert-${type} py-2 small`;
}

function updateSwitchLabel(isOn) {
    cfgStatusSwitch.checked = isOn;
    cfgStatusLabel.textContent = isOn ? 'Sistema Ligado (ON)' : 'Sistema Desligado (OFF)';
}

cfgStatusSwitch.addEventListener('change', () => updateSwitchLabel(cfgStatusSwitch.checked));

// Carrega estado atual do backend e preferências locais
async function loadCurrentConfig() {
    try {
        const res = await fetch(`${API_URL}/status`);
        if (res.ok) {
            const data = await res.json();
            if (data.control) {
                cfgSetpoint.value = Number(data.control.setpoint) || 30;
                updateSwitchLabel(data.control.status === 'ON');
            }
        }
    } catch (error) {
        showFeedback('Não foi possível carregar o status atual do servidor.', 'warning');
    }

    const savedUI = JSON.parse(localStorage.getItem('thermal_ui_config') || '{}');
    if (savedUI.alertMin !== undefined) document.getElementById('cfgAlertMin').value = savedUI.alertMin;
    if (savedUI.alertMax !== undefined) document.getElementById('cfgAlertMax').value = savedUI.alertMax;
    if (savedUI.yMin !== undefined) document.getElementById('cfgYMin').value = savedUI.yMin;
    if (savedUI.yMax !== undefined) document.getElementById('cfgYMax').value = savedUI.yMax;
}

// Salva e aplica na planta (POST /api/control)
document.getElementById('plantConfigForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const status = cfgStatusSwitch.checked ? 'ON' : 'OFF';
    const setpoint = parseFloat(cfgSetpoint.value);

    try {
        const res = await fetch(`${API_URL}/control`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status, setpoint })
        });

        const data = await res.json();
        if (!res.ok) {
            showFeedback(data.error || 'Erro ao aplicar parâmetros.', 'danger');
            return;
        }

        showFeedback(data.message || 'Parâmetros aplicados com sucesso!', data.delivered_to_matlab ? 'success' : 'warning');
    } catch (error) {
        showFeedback('Falha de comunicação com a API.', 'danger');
    }
});

// Salva preferências locais de alerta e gráfico
document.getElementById('uiConfigForm').addEventListener('submit', (e) => {
    e.preventDefault();

    const uiConfig = {
        alertMin: Number(document.getElementById('cfgAlertMin').value),
        alertMax: Number(document.getElementById('cfgAlertMax').value),
        yMin: Number(document.getElementById('cfgYMin').value),
        yMax: Number(document.getElementById('cfgYMax').value)
    };

    localStorage.setItem('thermal_ui_config', JSON.stringify(uiConfig));
    showFeedback('Preferências locais salvas com sucesso!', 'success');
});

loadCurrentConfig();