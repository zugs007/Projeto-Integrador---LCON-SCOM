const Reading = require('../models/Reading');
const Command = require('../models/Command');
const Log = require('../models/Log');

let matlabSocket = null;
let tcpBuffer = '';
let latestReading = null;
let lastDbSaveTime = 0;
const DB_SAVE_INTERVAL_MS = 1000; // Salva no MySQL a cada 1 segundo

let controlState = {
    status: 'OFF',
    setpoint: 30.0,
    updated_at: new Date().toISOString()
};

const eventClients = new Set();

// Envia eventos em tempo real (SSE) para os dashboards conectados
function publish(eventName, data) {
    const message = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of eventClients) {
        if (!client.destroyed) client.write(message);
    }
}

// Envia o estado atual (status e setpoint) para o MATLAB via TCP
function sendControlToMatlab() {
    if (!matlabSocket || matlabSocket.destroyed) return false;

    const line = `status=${controlState.status}&setpoint=${Number(controlState.setpoint).toFixed(2)}\n`;
    try {
        matlabSocket.write(line, 'utf8');
        return true;
    } catch (error) {
        console.error('[TCP] Erro ao enviar comando ao MATLAB:', error.message);
        return false;
    }
}

// Processa a linha recebida do MATLAB (ex: temperature=35.42)
async function parseMatlabLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;

    const match = trimmed.match(/^temperature\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)$/);
    if (!match) {
        console.warn('[TCP] Mensagem MATLAB ignorada (formato desconhecido):', trimmed);
        return;
    }

    const temperature = Number(match[1]);
    if (!Number.isFinite(temperature)) return;

    const reading = {
        device_id: 'KIT_LTR701_NI_USB_6003',
        source: 'MATLAB_NI_USB_6003',
        timestamp: new Date().toISOString(),
        variables: { temperature }
    };

    latestReading = reading;
    publish('reading', reading);

    // Salva criptografado no MySQL respeitando o intervalo de 1 segundo
    const now = Date.now();
    if (now - lastDbSaveTime >= DB_SAVE_INTERVAL_MS) {
        lastDbSaveTime = now;
        try {
            await Reading.create('temperature', temperature, reading.device_id);
        } catch (error) {
            console.error('[MySQL] Erro ao salvar leitura do MATLAB:', error.message);
        }
    }
}

// ==========================================
// 1. GERENCIADOR DA CONEXÃO TCP (Chamado pelo server.js)
// ==========================================
exports.handleTcpConnection = (socket) => {
    console.log(`[TCP] MATLAB conectado: ${socket.remoteAddress}:${socket.remotePort}`);
    socket.setEncoding('utf8');
    socket.setNoDelay(true);

    if (matlabSocket && matlabSocket !== socket && !matlabSocket.destroyed) {
        matlabSocket.destroy();
    }
    matlabSocket = socket;
    tcpBuffer = '';

    sendControlToMatlab();
    publish('connection', { matlab_connected: true, timestamp: new Date().toISOString() });

    socket.on('data', (chunk) => {
        tcpBuffer += chunk;
        if (tcpBuffer.length > 65536) {
            console.warn('[TCP] Buffer excedeu o limite; descartando conteúdo incompleto.');
            tcpBuffer = '';
            return;
        }

        let newlineIndex;
        while ((newlineIndex = tcpBuffer.indexOf('\n')) !== -1) {
            const line = tcpBuffer.slice(0, newlineIndex);
            tcpBuffer = tcpBuffer.slice(newlineIndex + 1);
            parseMatlabLine(line);
        }
    });

    socket.on('close', () => {
        if (matlabSocket === socket) matlabSocket = null;
        console.log('[TCP] MATLAB desconectado.');
        publish('connection', { matlab_connected: false, timestamp: new Date().toISOString() });
    });

    socket.on('error', (error) => {
        console.error('[TCP] Erro na conexão MATLAB:', error.message);
    });
};

// ==========================================
// 2. ROTAS HTTP PARA O DASHBOARD
// ==========================================

// GET /api/status - Verifica se o MATLAB está conectado e qual o estado atual
exports.getStatus = (req, res) => {
    res.status(200).json({
        service: 'lcon-scom-gateway',
        physical_interface: 'NI-USB-6003 via MATLAB',
        matlab_connected: Boolean(matlabSocket && !matlabSocket.destroyed),
        control: controlState,
        latest_reading: latestReading
    });
};

// GET /api/events - Canal SSE para atualizar o gráfico em tempo real
exports.streamEvents = (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
    });

    res.write(`event: status\ndata: ${JSON.stringify({
        matlab_connected: Boolean(matlabSocket && !matlabSocket.destroyed),
        control: controlState
    })}\n\n`);

    eventClients.add(res);
    req.on('close', () => eventClients.delete(res));
};

// POST /api/control - Recebe status (ON/OFF) e setpoint do Dashboard, salva no banco e envia ao MATLAB
exports.postControl = async (req, res) => {
    try {
        const body = req.body;
        const userId = req.user.id;

        const requestedStatus = body.status !== undefined ? body.status : body.flag;
        let newStatus = controlState.status;

        if (requestedStatus !== undefined) {
            if (requestedStatus === 1 || requestedStatus === '1' || String(requestedStatus).toUpperCase() === 'ON') {
                newStatus = 'ON';
            } else if (requestedStatus === 0 || requestedStatus === '0' || String(requestedStatus).toUpperCase() === 'OFF') {
                newStatus = 'OFF';
            } else {
                return res.status(400).json({ error: 'status/flag deve ser ON/OFF ou 1/0.' });
            }
        }

        let newSetpoint = controlState.setpoint;
        if (body.setpoint !== undefined) {
            newSetpoint = Number(body.setpoint);
            if (!Number.isFinite(newSetpoint)) {
                return res.status(400).json({ error: 'setpoint deve ser numérico e finito.' });
            }
        }

        controlState = {
            status: newStatus,
            setpoint: newSetpoint,
            updated_at: new Date().toISOString()
        };

        // Envia imediatamente via TCP para o MATLAB
        const delivered = sendControlToMatlab();
        publish('control', { ...controlState, delivered_to_matlab: delivered });

        // Salva no MySQL (se falhar no banco, mostra o erro exato)
        const cmdId = await Command.create('control_update', JSON.stringify({ status: newStatus, setpoint: newSetpoint }), userId);
        if (delivered) {
            await Command.updateStatus(cmdId, 'sent');
        }
        await Log.create('CONTROL_SENT', `Status: ${newStatus} | Setpoint: ${newSetpoint}°C`, userId, req.ip);

        res.status(delivered ? 200 : 202).json({
            accepted: true,
            delivered_to_matlab: delivered,
            message: delivered
                ? 'Comando enviado ao MATLAB e registrado no banco.'
                : 'Comando salvo; será enviado assim que o MATLAB conectar.',
            control: controlState
        });
    } catch (error) {
        console.error('[POST /control] Erro detalhado:', error);
        res.status(500).json({ error: `Erro no servidor: ${error.sqlMessage || error.message}` });
    }
};