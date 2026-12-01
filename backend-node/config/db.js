const mysql = require('mysql2/promise');
require('dotenv').config(); // Carrega as variáveis do arquivo .env

// Cria um pool de conexões (melhor performance para múltiplas requisições)
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'projeto_scom_iot',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Testa a conexão ao iniciar o servidor
pool.getConnection()
    .then(connection => {
        console.log('[BANCO DE DADOS] Conectado com sucesso ao MySQL!');
        connection.release();
    })
    .catch(error => {
        console.error('[BANCO DE DADOS] Erro ao conectar:', error.message);
    });

module.exports = pool;