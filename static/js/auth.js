// ==================== LOGIN / REGISTER SCREEN ====================
class AuthPage {
    constructor() {
        this.authMode = 'login';
    }

    init() {
        const savedTheme = localStorage.getItem('tracker_theme_mode') || 'light';
        this.applyLoginThemeUI(savedTheme);
    }

    applyLoginThemeUI(mode) {
        const isDark = mode === 'dark';
        document.body.classList.toggle('dark-mode', isDark);
        localStorage.setItem('tracker_theme_mode', mode);

        const iconEl = document.getElementById('login-theme-icon');
        const labelEl = document.getElementById('login-theme-label');
        if (iconEl && labelEl) {
            iconEl.innerText = isDark ? '☀' : '🌙';
            labelEl.innerText = isDark ? 'Light Mode' : 'Dark Mode';
        }
    }

    toggleLoginTheme() {
        const current = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
        this.applyLoginThemeUI(current === 'dark' ? 'light' : 'dark');
    }

    toggleAuthMode(mode) {
        this.authMode = mode;
        const errorBox = document.getElementById('auth-error');
        errorBox.classList.add('hidden');

        if (mode === 'login') {
            document.getElementById('tab-login').className = 'flex-1 py-2 font-semibold rounded-lg text-sm transition bg-white shadow text-indigo-600';
            document.getElementById('tab-register').className = 'flex-1 py-2 font-semibold rounded-lg text-sm transition text-gray-600';
            document.getElementById('goal-field').classList.add('hidden');
            document.getElementById('auth-submit-btn').innerText = 'Sign In';
        } else {
            document.getElementById('tab-register').className = 'flex-1 py-2 font-semibold rounded-lg text-sm transition bg-white shadow text-indigo-600';
            document.getElementById('tab-login').className = 'flex-1 py-2 font-semibold rounded-lg text-sm transition text-gray-600';
            document.getElementById('goal-field').classList.remove('hidden');
            document.getElementById('auth-submit-btn').innerText = 'Create Account';
        }
    }

    async submitAuth(event) {
        event.preventDefault();
        const username = document.getElementById('auth-username').value;
        const password = document.getElementById('auth-password').value;
        const daily_goal = document.getElementById('auth-goal').value;
        const theme_mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
        const errorBox = document.getElementById('auth-error');

        const endpoint = this.authMode === 'login' ? '/api/login' : '/api/register';

        const response = await ApiClient.postJson(endpoint, { username, password, daily_goal, theme_mode });

        const result = await response.json();
        if (result.status === 'succes') {
            window.location.reload();
        } else {
            errorBox.innerText = result.message || 'Authentication failed.';
            errorBox.classList.remove('hidden');
        }
    }
}
