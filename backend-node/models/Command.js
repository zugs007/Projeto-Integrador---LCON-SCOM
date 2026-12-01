const db = require('../config/db');

class Command {
    // Salva um novo comando enviado pelo dashboard (status padrão no banco: 'pending')
    static async create(commandName, value, userId = null) {
        const [result] = await db.execute(
            'INSERT INTO commands (command_name, value, user_id) VALUES (?, ?, ?)',
            [commandName, value, userId]
        );
        return result.insertId;
    }

    // Atualiza o status do comando ('pending', 'sent', 'executed', 'failed')
    static async updateStatus(id, status) {
        const [result] = await db.execute(
            'UPDATE commands SET status = ? WHERE id = ?',
            [status, id]
        );
        return result.affectedRows > 0;
    }

    // Busca o comando mais recente
    static async getLatest() {
        const [rows] = await db.execute(
            'SELECT * FROM commands ORDER BY id DESC LIMIT 1'
        );
        return rows[0] || null;
    }

    // Busca o último comando ainda pendente
    static async getPending() {
        const [rows] = await db.execute(
            "SELECT * FROM commands WHERE status = 'pending' ORDER BY id DESC LIMIT 1"
        );
        return rows[0] || null;
    }
}

module.exports = Command;