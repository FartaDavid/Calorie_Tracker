// ==================== APP STATE & WIRING ====================
// Owns shared state (goal, macro targets, today's date) and creates every component.
// Components are reachable from inline handlers as app.<component>.<method>().
class TrackerApp {
    static get MEAL_CATEGORIES() {
        return [
            { key: 'breakfast', label: 'Breakfast' },
            { key: 'lunch', label: 'Lunch' },
            { key: 'dinner', label: 'Dinner' },
            { key: 'snack', label: 'Snack' }
        ];
    }

    constructor(config) {
        this.appearance = new AppearanceSettings(config.themeMode, config.accentColor);
        this.appearance.init();

        this.dailyGoal = config.dailyGoal;
        this.macroTargets = config.macroTargets;
        this.todayStr = DateUtils.getLocalISODate(0);

        this.views = new ViewManager(this);
        this.dates = new DateNavigator(this);
        this.food = new FoodSearch(this);
        this.meals = new MealLog(this);
        this.friends = new FriendsManager(this);
        this.profile = new ProfileManager(this);
        this.weight = new WeightLog(this);
        this.health = new HealthSync(this);
        this.workouts = new WorkoutLog(this);
        this.exercises = new ExerciseLibrary();

        this.dates.registerOutsideClickHandler();
        this.food.registerOutsideClickHandler();
    }

    // Initialize UI
    init() {
        this.dates.updateDateUI();
        this.meals.loadMeals();
        this.friends.loadFriendsList();
        this.workouts.init();
        this.exercises.load();
    }

    applyMacroTargetsToUI(targets) {
        if (!targets) return;
        this.macroTargets = targets;
        document.getElementById('target-protein').innerText = targets.protein;
        document.getElementById('target-carbs').innerText = targets.carbs;
        document.getElementById('target-fat').innerText = targets.fat;
        document.getElementById('target-fiber').innerText = targets.fiber;

        document.getElementById('profile-macro-protein').innerText = targets.protein;
        document.getElementById('profile-macro-carbs').innerText = targets.carbs;
        document.getElementById('profile-macro-fat').innerText = targets.fat;
        document.getElementById('profile-macro-fiber').innerText = targets.fiber;
    }
}
