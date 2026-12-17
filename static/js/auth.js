// ==================== LOGIN / REGISTER SCREEN ====================
class AuthPage {
    constructor() {
        this.authMode = 'login';
        this.tabPill = null;
    }

    init() {
        const savedTheme = localStorage.getItem('tracker_theme_mode') || 'light';
        this.applyLoginThemeUI(savedTheme);

        this.tabPill = new TabPill(document.getElementById('auth-tabs'), {
            items: '.auth-tab', pillClass: 'bg-white shadow',
            active: 'text-indigo-600', idle: 'text-gray-600'
        });
        this.tabPill.select(document.getElementById('tab-login'), false);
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

    // The new theme spreads out from the button that was pressed
    toggleLoginTheme(event) {
        const current = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        const origin = (event && event.currentTarget) || document.getElementById('login-theme-toggle');
        Motion.themeWipe(origin, () => this.applyLoginThemeUI(next));
    }

    toggleAuthMode(mode) {
        this.authMode = mode;
        const errorBox = document.getElementById('auth-error');
        errorBox.classList.add('hidden');

        const isLogin = mode === 'login';
        this.tabPill.select(document.getElementById(isLogin ? 'tab-login' : 'tab-register'));
        document.getElementById('goal-field').classList.toggle('hidden', isLogin);
        document.getElementById('auth-submit-btn').innerText = isLogin ? 'Sign In' : 'Create Account';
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
