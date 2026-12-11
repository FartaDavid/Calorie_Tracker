// ==================== ACCOUNT-SYNCED THEME & ACCENT ENGINE ====================
class AppearanceSettings {
    constructor(themeMode, accentColor) {
        this.currentThemeMode = themeMode;
        this.currentAccentColor = accentColor;
        this.settingsSaveTimeout = null;
    }

    // Apply saved account appearance immediately on page load
    init() {
        this.setThemeMode(this.currentThemeMode, false);
        this.setAccentColor(this.currentAccentColor, false);
    }

    persistAccountSettings() {
        clearTimeout(this.settingsSaveTimeout);
        this.settingsSaveTimeout = setTimeout(() => {
            ApiClient.postJson('/api/settings', {
                theme_mode: this.currentThemeMode,
                accent_color: this.currentAccentColor
            }).catch(err => console.error('Failed to save appearance settings:', err));
        }, 250);
    }

    setAccentColor(hex, shouldPersist = true) {
        if (!hex) hex = '#4f46e5';
        this.currentAccentColor = hex;
        const { r, g, b } = ColorUtils.hexToRgb(hex);
        const hoverHex = ColorUtils.darkenHex(hex, 20);

        document.documentElement.style.setProperty('--accent', hex);
        document.documentElement.style.setProperty('--accent-hover', hoverHex);
        document.documentElement.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.12)`);
        document.documentElement.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.45)`);
        document.documentElement.style.setProperty('--accent-border', `rgba(${r}, ${g}, ${b}, 0.30)`);

        localStorage.setItem('tracker_accent_color', hex);

        const picker = document.getElementById('custom-accent-picker');
        const hexLabel = document.getElementById('custom-color-hex');
        if (picker) picker.value = hex;
        if (hexLabel) hexLabel.innerText = hex.toUpperCase();

        document.querySelectorAll('.accent-swatch').forEach(btn => {
            if (btn.dataset.color.toLowerCase() === hex.toLowerCase()) {
                btn.classList.add('ring-2', 'ring-offset-2', 'ring-gray-400', 'scale-105');
            } else {
                btn.classList.remove('ring-2', 'ring-offset-2', 'ring-gray-400', 'scale-105');
            }
        });

        if (shouldPersist) {
            this.persistAccountSettings();
        }
    }

    setThemeMode(mode, shouldPersist = true) {
        this.currentThemeMode = mode === 'dark' ? 'dark' : 'light';
        const isDark = this.currentThemeMode === 'dark';

        document.body.classList.toggle('dark-mode', isDark);
        localStorage.setItem('tracker_theme_mode', this.currentThemeMode);

        const lightBtn = document.getElementById('theme-light-btn');
        const darkBtn = document.getElementById('theme-dark-btn');
        if (lightBtn && darkBtn) {
            if (isDark) {
                darkBtn.className = 'py-3 px-4 rounded-xl border-2 border-indigo-300 bg-indigo-50 text-indigo-600 font-bold text-sm flex items-center justify-center gap-2 transition';
                lightBtn.className = 'py-3 px-4 rounded-xl border-2 border-gray-200 bg-gray-50 text-gray-500 font-bold text-sm flex items-center justify-center gap-2 transition';
            } else {
                lightBtn.className = 'py-3 px-4 rounded-xl border-2 border-indigo-300 bg-indigo-50 text-indigo-600 font-bold text-sm flex items-center justify-center gap-2 transition';
                darkBtn.className = 'py-3 px-4 rounded-xl border-2 border-gray-200 bg-gray-50 text-gray-500 font-bold text-sm flex items-center justify-center gap-2 transition';
            }
        }

        if (shouldPersist) {
            this.persistAccountSettings();
        }
    }
}
