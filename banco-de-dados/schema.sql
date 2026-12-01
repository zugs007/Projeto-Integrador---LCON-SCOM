-- Criação do Banco de Dados
CREATE DATABASE IF NOT EXISTS projeto_scom_iot DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE projeto_scom_iot;

-- 1. Tabela de Usuários (Requisito: 2 níveis de acesso e senha com hash)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL, 
    role ENUM('admin', 'user') NOT NULL DEFAULT 'user', 
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabela de Leituras (Requisito: armazenar dados do ESP32 criptografados)
CREATE TABLE IF NOT EXISTS readings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    variable_name VARCHAR(50) NOT NULL,
    value_encrypted VARBINARY(255) NOT NULL, -- VARBINARY ajuda a guardar dados criptografados com segurança
    device_id VARCHAR(100) NOT NULL
);

-- 3. Tabela de Comandos (Requisito: registrar envios do formulário para o ESP)
CREATE TABLE IF NOT EXISTS commands (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    command_name VARCHAR(50) NOT NULL,
    value VARCHAR(50) NOT NULL,
    status ENUM('pending', 'sent', 'failed') DEFAULT 'pending',
    user_id INT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 4. Tabela de Logs (Requisito: auditoria, registro de IP e interações)
CREATE TABLE IF NOT EXISTS logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    event_type VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    user_id INT NULL, 
    ip_address VARCHAR(45),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Inserção de usuários de teste (A senha de ambos é '123456' criptografada)
INSERT INTO users (username, password_hash, role) VALUES 
('admin_sistema', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGGaOAle', 'admin'),
('operador_comum', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGGaOAle', 'user')
ON DUPLICATE KEY UPDATE id=id;