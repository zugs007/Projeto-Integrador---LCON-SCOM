const db = require('../config/db');

class User {
    // Busca um usuário pelo nome de usuário (usado no login)
    static async findByUsername(username) {
        const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
        return rows[0]; // Retorna o usuário ou undefined
    }

    // Busca um usuário pelo ID (usado para validar o token JWT nas rotas protegidas)
    static async findById(id) {
        const [rows] = await db.execute('SELECT id, username, role FROM users WHERE id = ?', [id]);
        return rows[0];
    }
}

module.exports = User;