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

    // Builds the theme toggle on first use, then only moves its knob
    syncThemeSwitch(isDark, animate) {
        const container = document.getElementById('theme-switch-container');
        if (!container) return;

        let toggle = container.querySelector('.knob-switch');
        if (!toggle) {
            container.innerHTML = `
                <div class="flex items-center justify-between bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                    <div>
                        <p id="theme-switch-title" class="text-sm font-bold text-gray-800"></p>
                        <p class="text-[11px] text-gray-400">Tap the switch to change the theme</p>
                    </div>
                    <button type="button" id="theme-switch" role="switch" class="knob-switch"
                        aria-label="Dark mode" onclick="app.appearance.toggleThemeMode(event)">
                        <span class="ks-icon ks-sun">☀</span>
                        <span class="ks-icon ks-moon">🌙</span>
                        <span class="knob"></span>
                    </button>
                </div>`;
            toggle = container.querySelector('.knob-switch');
            toggle.setAttribute('aria-checked', String(isDark));
        } else if (animate) {
            Motion.squash(toggle.querySelector('.knob'), () => toggle.setAttribute('aria-checked', String(isDark)), { duration: 560 });
        } else {
            toggle.setAttribute('aria-checked', String(isDark));
        }
        document.getElementById('theme-switch-title').textContent = isDark ? 'Dark mode' : 'Light mode';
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

    // `event` (from the click) tells the wipe where to start: the toggle that was pressed
    toggleThemeMode(event) {
        const origin = (event && event.currentTarget) || document.getElementById('theme-switch');
        this.setThemeMode(this.currentThemeMode === 'dark' ? 'light' : 'dark', true, origin);
    }

    // With an `origin` element the new theme spreads out from it like ink; without one
    // (page load) it is applied at once.
    setThemeMode(mode, shouldPersist = true, origin = null) {
        this.currentThemeMode = mode === 'dark' ? 'dark' : 'light';
        const isDark = this.currentThemeMode === 'dark';

        const apply = () => {
            document.body.classList.toggle('dark-mode', isDark);
            localStorage.setItem('tracker_theme_mode', this.currentThemeMode);
            this.syncThemeSwitch(isDark, !!origin);
        };
        if (origin) {
            Motion.themeWipe(origin, apply);
        } else {
            apply();
        }

        if (shouldPersist) {
            this.persistAccountSettings();
        }
    }
}
