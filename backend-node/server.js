require('dotenv').config();
const express = require('express');
const net = require('net');
const cors = require('cors');

const apiRoutes = require('./routes/api');
const matlabController = require('./controllers/matlabController');
require('./config/db'); // Inicializa e testa a conexão com o MySQL

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api', apiRoutes);

// Servidor TCP exclusivo para o cliente MATLAB (NI-USB-6003)
const tcpServer = net.createServer((socket) => {
    matlabController.handleTcpConnection(socket);
});

const HOST = process.env.HOST || '0.0.0.0';
const HTTP_PORT = Number(process.env.HTTP_PORT || 3000);
const TCP_PORT = Number(process.env.TCP_PORT || 2000);

app.listen(HTTP_PORT, HOST, () => {
    console.log(`[HTTP] API SCOM rodando em http://${HOST}:${HTTP_PORT}`);
});

tcpServer.listen(TCP_PORT, HOST, () => {
    console.log(`[TCP] Aguardando cliente MATLAB em ${HOST}:${TCP_PORT}`);
});