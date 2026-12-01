const db = require('../config/db');

class Log {
    // Registra um evento no banco (user_id e ip_address podem ser nulos)
    static async create(eventType, description, userId = null, ipAddress = null) {
        const [result] = await db.execute(
            'INSERT INTO logs (event_type, description, user_id, ip_address) VALUES (?, ?, ?, ?)',
            [eventType, description, userId, ipAddress]
        );
        return result.insertId;
    }

    // Retorna a lista de logs (acessível apenas para administradores depois no Controller)
    static async getAll() {
        const [rows] = await db.execute('SELECT * FROM logs ORDER BY timestamp DESC LIMIT 100');
        return rows;
    }
}

module.exports = Log;