// ==================== APPLE HEALTH SYNC ====================
class HealthSync {
    constructor(app) {
        this.app = app;
        this.activeBurnedKcal = 0;
    }

    async loadHealthToken() {
        const urlInput = document.getElementById('health-endpoint-url');
        const tokenInput = document.getElementById('health-sync-token');
        if (!urlInput || !tokenInput) return;

        urlInput.value = `${window.location.origin}/api/sync_health`;
        const res = await ApiClient.get('/api/health_token');
        if (res.ok) {
            const data = await res.json();
            tokenInput.value = data.token;
        }
    }

    async regenerateHealthToken() {
        if (!confirm('Generate a new token? Your old iOS Shortcut will stop working until updated.')) return;
        const res = await ApiClient.post('/api/health_token');
        if (res.ok) {
            const data = await res.json();
            document.getElementById('health-sync-token').value = data.token;
        }
    }

    copyHealthToken() {
        const tokenInput = document.getElementById('health-sync-token');
        navigator.clipboard.writeText(tokenInput.value);
        alert('Token copied! Paste it in your iOS Shortcut.');
    }

    async fetchActiveHealthCalories(dateStr) {
        const res = await ApiClient.get(`/api/health_calories?date=${dateStr}`);
        if (res.ok) {
            const data = await res.json();
            this.activeBurnedKcal = data.active_kcal || 0;
        } else {
            this.activeBurnedKcal = 0;
        }
    }
}
