const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const User = require('../models/User');
const Log = require('../models/Log');

exports.login = async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findByUsername(username);

        // Se o usuário não existir ou a senha estiver incorreta
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            await Log.create('LOGIN_FAILED', `Tentativa falha para: ${username}`, null, req.ip);
            return res.status(401).json({ error: 'Credenciais inválidas' });
        }

        // Gera o token JWT seguro com a chave do seu arquivo .env
        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Registra o login bem-sucedido no banco para auditoria
        await Log.create('LOGIN_SUCCESS', 'Usuário autenticado', user.id, req.ip);

        res.status(200).json({
            message: 'Login realizado com sucesso',
            token: token,
            role: user.role
        });
    } catch (error) {
        console.error('[AUTH] Erro no login:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};

exports.register = async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Preencha usuário e senha.' });
        }

        if (password.length < 4) {
            return res.status(400).json({ error: 'A senha deve ter pelo menos 4 caracteres.' });
        }

        // Verifica se o usuário já existe no banco
        const existingUser = await User.findByUsername(username);
        if (existingUser) {
            return res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
        }

        // Criptografa a senha com bcryptjs
        const passwordHash = await bcrypt.hash(password, 10);

        // Define o perfil: padrão 'user' (ou 'admin' se terminar com @admin.com)
        const role = username.toLowerCase().endsWith('@admin.com') ? 'admin' : 'user';

        // Salva no MySQL usando a coluna 'password_hash'
        const [result] = await db.query(
            'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
            [username, passwordHash, role]
        );

        await Log.create('USER_REGISTERED', `Nova conta criada (${role}): ${username}`, result.insertId, req.ip);

        return res.status(201).json({
            message: `Conta criada com sucesso! Perfil: ${role.toUpperCase()}`,
            userId: result.insertId,
            role
        });
    } catch (error) {
        console.error('[AUTH] Erro ao registrar usuário:', error);
        return res.status(500).json({ error: 'Erro interno ao criar conta.' });
    }
};