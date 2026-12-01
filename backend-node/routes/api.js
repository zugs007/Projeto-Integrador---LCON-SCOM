const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const matlabController = require('../controllers/matlabController');
const userController = require('../controllers/userController');

const { verifyToken, verifyAdmin } = require('../middlewares/auth');

// 1. Rota Pública
router.post('/login', authController.login);
router.post('/register', authController.register);

// 2. Rotas de Tempo Real / Status do MATLAB
router.get('/status', matlabController.getStatus);
router.get('/events', matlabController.streamEvents);

// 3. Rotas do Usuário Logado (Protegidas por JWT)
router.post('/control', verifyToken, matlabController.postControl);
router.get('/readings', verifyToken, userController.getDashboardData);

// 4. Rota Exclusiva de Administrador
router.get('/logs', verifyToken, verifyAdmin, userController.getLogs);

module.exports = router;