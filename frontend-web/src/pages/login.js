const API_URL = 'http://localhost:3000/api';

let isRegisterMode = false;

const authForm = document.getElementById('authForm');
const formSubtitle = document.getElementById('formSubtitle');
const confirmPasswordGroup = document.getElementById('confirmPasswordGroup');
const confirmPasswordInput = document.getElementById('confirmPassword');
const feedbackDiv = document.getElementById('feedbackMessage');
const submitBtn = document.getElementById('submitBtn');
const toggleModeLink = document.getElementById('toggleModeLink');

function showFeedback(message, type = 'danger') {
    feedbackDiv.textContent = message;
    feedbackDiv.className = `alert alert-${type} py-2 small`;
}

// Alterna entre tela de Login e tela de Criar Conta
toggleModeLink.addEventListener('click', (event) => {
    event.preventDefault();
    isRegisterMode = !isRegisterMode;
    feedbackDiv.classList.add('d-none');

    if (isRegisterMode) {
        formSubtitle.textContent = 'Criar nova conta de acesso';
        confirmPasswordGroup.classList.remove('d-none');
        confirmPasswordInput.required = true;
        submitBtn.textContent = 'Cadastrar';
        submitBtn.className = 'btn btn-success w-100';
        toggleModeLink.textContent = 'Já tem uma conta? Fazer login';
    } else {
        formSubtitle.textContent = 'Monitoramento Térmico (NI-USB-6003)';
        confirmPasswordGroup.classList.add('d-none');
        confirmPasswordInput.required = false;
        confirmPasswordInput.value = '';
        submitBtn.textContent = 'Entrar';
        submitBtn.className = 'btn btn-primary w-100';
        toggleModeLink.textContent = 'Não tem uma conta? Criar conta';
    }
});

authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedbackDiv.classList.add('d-none');

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    // FLUXO DE CADASTRO
    if (isRegisterMode) {
        const confirmPassword = confirmPasswordInput.value;

        if (password !== confirmPassword) {
            showFeedback('As senhas não coincidem.');
            return;
        }

        try {
            const response = await fetch(`${API_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok) {
                showFeedback(data.error || 'Não foi possível criar a conta.');
                return;
            }

            // Volta para o modo Login e avisa que deu certo
            toggleModeLink.click();
            showFeedback(data.message || 'Conta criada! Agora faça login.', 'success');
        } catch (error) {
            showFeedback('Erro de conexão com o servidor Node.js (porta 3000).');
        }
        return;
    }

    // FLUXO DE LOGIN
    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
            showFeedback(data.error || 'Usuário ou senha inválidos.');
            return;
        }

        const userRole = data.role || (data.user && data.user.role) || 'user';

        localStorage.setItem('token', data.token);
        localStorage.setItem('role', userRole);

        window.location.href = 'dashboard.html';
    } catch (error) {
        showFeedback('Erro de conexão com o servidor Node.js (porta 3000).');
    }
});