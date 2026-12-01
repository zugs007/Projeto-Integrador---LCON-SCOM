const Reading = require('../models/Reading');
const Log = require('../models/Log');

// O Front-end (dashboard) pede (GET) os dados históricos para preencher o gráfico inicial
exports.getDashboardData = async (req, res) => {
    try {
        const parsedLimit = parseInt(req.query.limit, 10);
        const limit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 1000) : 50;

        // O Model já cuida de descriptografar no SELECT para a exibição no painel
        const data = await Reading.getLatest(limit);

        res.status(200).json(data);
    } catch (error) {
        console.error('[MySQL] Erro ao carregar histórico de leituras:', error.message);
        res.status(500).json({ error: 'Erro ao carregar o histórico de leituras' });
    }
};

// (Somente para Administradores) Busca os logs da auditoria
exports.getLogs = async (req, res) => {
    try {
        const logs = await Log.getAll();
        res.status(200).json(logs);
    } catch (error) {
        console.error('[MySQL] Erro ao carregar logs:', error.message);
        res.status(500).json({ error: 'Erro ao carregar o sistema de logs' });
    }
};