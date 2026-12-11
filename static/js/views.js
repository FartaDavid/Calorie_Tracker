// ==================== VIEW NAVIGATION ====================
// Switch between Tracker, Friends, Profile, and Settings
class ViewManager {
    constructor(app) {
        this.app = app;
        this.currentActiveTab = 'tracker';
        this.lastMainTab = 'tracker';

        // On wide screens every panel is shown at once (see the .dashboard CSS in index.html),
        // so data for all panels has to be loaded instead of just the active tab's.
        this.desktopQuery = window.matchMedia('(min-width: 1024px)');
        this.desktopQuery.addEventListener('change', () => this.switchView(this.currentActiveTab));
    }

    get isDesktop() {
        return this.desktopQuery.matches;
    }

    loadAllViews() {
        document.getElementById('date-nav-container').classList.remove('hidden');
        document.getElementById('weight-date-input').value = DateUtils.isoToEU(this.app.dates.selectedDate);
        this.app.meals.loadMeals();
        this.app.workouts.loadWorkouts();
        this.app.friends.loadFriendsList();
        if (this.app.friends.selectedFriendUsername) {
            this.app.friends.viewFriendProgress(this.app.friends.selectedFriendUsername);
        }
        this.app.profile.loadProfileDetails();
        this.app.weight.loadWeightHistory();
        this.app.health.loadHealthToken();
    }

    toggleSettingsView() {
        if (this.currentActiveTab === 'settings') {
            this.closeSettingsView();
        } else {
            this.lastMainTab = this.currentActiveTab;
            this.switchView('settings');
        }
    }

    closeSettingsView() {
        this.switchView(this.lastMainTab || 'tracker');
    }

    switchView(viewName) {
        this.currentActiveTab = viewName;
        const allViews = ['tracker', 'workouts', 'friends', 'profile', 'settings'];
        allViews.forEach(v => {
            const viewEl = document.getElementById(`${v}-view`);
            if (viewEl) {
                if (v === viewName) viewEl.classList.remove('hidden');
                else viewEl.classList.add('hidden');
            }
        });

        const mainTabs = ['tracker', 'workouts', 'friends', 'profile'];
        mainTabs.forEach(t => {
            const btnEl = document.getElementById(`tab-btn-${t}`);
            if (t === viewName) {
                btnEl.className = 'flex-1 py-2 text-xs font-bold rounded-xl transition bg-indigo-600 text-white shadow-xs';
            } else {
                btnEl.className = 'flex-1 py-2 text-xs font-bold rounded-xl transition text-gray-600 hover:text-indigo-600 relative';
            }
        });

        const settingsBtn = document.getElementById('header-settings-btn');
        if (viewName === 'settings') {
            settingsBtn.className = 'text-xs bg-indigo-600 text-white border border-indigo-200 font-semibold px-3 py-1.5 rounded-lg transition flex items-center gap-1 shadow-xs';
        } else {
            settingsBtn.className = 'text-xs bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 font-semibold px-3 py-1.5 rounded-lg transition flex items-center gap-1 shadow-2xs';
        }

        if (this.isDesktop) {
            this.loadAllViews();
            return;
        }

        const dateNav = document.getElementById('date-nav-container');
        if (viewName === 'profile' || viewName === 'settings') {
            dateNav.classList.add('hidden');
            if (viewName === 'profile') {
                document.getElementById('weight-date-input').value = DateUtils.isoToEU(this.app.dates.selectedDate);
                this.app.profile.loadProfileDetails();
                this.app.weight.loadWeightHistory();
                this.app.health.loadHealthToken();
            }
        } else if (viewName === 'workouts') {
            dateNav.classList.remove('hidden');
            this.app.workouts.loadWorkouts();
        } else if (viewName === 'friends') {
            dateNav.classList.remove('hidden');
            this.app.friends.loadFriendsList();
            if (this.app.friends.selectedFriendUsername) {
                this.app.friends.viewFriendProgress(this.app.friends.selectedFriendUsername);
            }
        } else {
            dateNav.classList.remove('hidden');
            this.app.meals.loadMeals();
        }
    }
}
