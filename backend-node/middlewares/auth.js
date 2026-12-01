const jwt = require('jsonwebtoken');

// 1. Verifica se o usuário do Dashboard está logado (Sessão JWT)
exports.verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Pega o token após "Bearer"

    if (!token) {
        return res.status(401).json({ error: 'Acesso negado: Token não fornecido' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // Salva as informações do usuário (id, role) na requisição
        next();
    } catch (error) {
        return res.status(403).json({ error: 'Token inválido ou expirado' });
    }
};

// 2. Verifica se o usuário logado tem permissão de Administrador
exports.verifyAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Acesso restrito apenas para administradores' });
    }
    next();
};