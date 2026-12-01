const db = require('../config/db');

class Reading {
    // Salva a leitura do ESP32 criptografando o valor no momento do INSERT
    static async create(variableName, value, deviceId) {
        const [result] = await db.execute(
            `INSERT INTO readings (variable_name, value_encrypted, device_id) 
             VALUES (?, AES_ENCRYPT(?, ?), ?)`,
            [variableName, String(value), process.env.DEVICE_TOKEN, deviceId]
        );
        return result.insertId;
    }

    // Busca as últimas leituras descritografando os valores apenas para visualização
    static async getLatest(limit = 20) {
        const [rows] = await db.execute(
            `SELECT id, timestamp, variable_name, 
                    CAST(AES_DECRYPT(value_encrypted, ?) AS CHAR) as value, 
                    device_id 
             FROM readings 
             ORDER BY timestamp DESC 
             LIMIT ?`,
            [process.env.DEVICE_TOKEN, String(limit)]
        );
        return rows;
    }
}

module.exports = Reading;