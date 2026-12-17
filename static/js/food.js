// ==================== FOOD SEARCH & LOGGING LOGIC ====================
class FoodSearch {
    // Matches the weight/volume part of a portion label, e.g. "~120g" or "250ml"
    static get WEIGHT_REGEX() {
        return /(~?\s*)(\d+(?:\.\d+)?)\s*(g|ml)\b/i;
    }

    constructor(app) {
        this.app = app;
        this.searchTimeout = null;
        this.aiSearchTimeout = null;
        this.searchRequest = 0;
        this.searchResults = { saved: null, ai: null };
        this.selectedFood = null;
        this.currentPreviewPortions = 1;
        this.measureMode = 'serving';
        this.activeMealType = 'breakfast';

        // The highlight in "By Serving / Custom" glides between its two options
        this.modePill = new TabPill(document.getElementById('unit-mode-switch'), { items: ':scope > button' });
        this.modePill.select(document.getElementById('mode-serving-btn'), false);
    }

    // Hide the suggestions dropdown when clicking outside the command box
    registerOutsideClickHandler() {
        document.addEventListener('click', (e) => {
            const container = document.getElementById('food-command-box');
            if (container && !container.contains(e.target)) {
                Motion.closePop(document.getElementById('suggestions-box'));
            }
        });
    }

    // Pause after the last keystroke before searching
    static get SEARCH_DELAY_MS() {
        return 250;
    }

    // Gemini waits longer than the saved foods, so a half-typed word does not get searched
    static get AI_SEARCH_DELAY_MS() {
        return 800;
    }

    static extractWeightInfo(portionStr) {
        const match = portionStr.match(FoodSearch.WEIGHT_REGEX);
        if (match) {
            return {
                hasWeight: true,
                amount: parseFloat(match[2]),
                unit: match[3].toLowerCase()
            };
        }
        return { hasWeight: false, amount: 0, unit: 'g' };
    }

    static formatScaledPortion(basePortion, portions) {
        const regex = FoodSearch.WEIGHT_REGEX;
        const match = basePortion.match(regex);
        let scaledText = basePortion;

        if (match) {
            const prefix = match[1];
            const num = parseFloat(match[2]);
            const unit = match[3];
            const scaledVal = Math.round(num * portions);
            scaledText = basePortion.replace(regex, `${prefix}${scaledVal}${unit}`);
        }

        const cleanPortions = +portions.toFixed(2);
        return cleanPortions === 1 ? scaledText : `${cleanPortions}x ${scaledText}`;
    }

    // `trigger` is the "+" button that was pressed: the box grows out of it
    openCommandBox(mealType, trigger = null) {
        this.activeMealType = mealType;
        const labelObj = TrackerApp.MEAL_CATEGORIES.find(m => m.key === mealType);
        const labelText = labelObj ? labelObj.label : mealType;

        document.getElementById('active-meal-label').innerText = labelText;
        document.getElementById('confirm-meal-btn-label').innerText = labelText;

        const cmdBox = document.getElementById('food-command-box');
        const field = document.getElementById('food-search-field');
        const alreadyOpen = Motion.isOpen(cmdBox);
        // A fresh box starts with the search as a round icon; it unrolls once the box has grown
        if (!alreadyOpen) SearchField.collapse(field, true);
        Motion.openPop(cmdBox, trigger, { scale: 0.9, duration: 340 });

        const inputEl = document.getElementById('food-name');
        inputEl.placeholder = `Search food for ${labelText.toLowerCase()} (e.g. eggs, oats, chicken)...`;
        cmdBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => {
            SearchField.expand(field);
            inputEl.focus({ preventScroll: true });
        }, alreadyOpen || Motion.reduced ? 0 : 200);
    }

    closeCommandBox() {
        this.resetSelection();
        Motion.closePop(document.getElementById('food-command-box'));
    }

    clearSearchInput() {
        clearTimeout(this.searchTimeout);
        clearTimeout(this.aiSearchTimeout);
        this.searchRequest++;
        document.getElementById('loading-spinner').classList.add('hidden');
        this.resetSelection();
        document.getElementById('food-name').focus();
    }

    handleSearch() {
        clearTimeout(this.searchTimeout);
        clearTimeout(this.aiSearchTimeout);
        this.searchRequest++;
        const query = document.getElementById('food-name').value.trim();
        const box = document.getElementById('suggestions-box');
        const clearBtn = document.getElementById('clear-search-btn');
        const spinner = document.getElementById('loading-spinner');

        if (query.length > 0) {
            clearBtn.classList.remove('hidden');
        } else {
            clearBtn.classList.add('hidden');
            spinner.classList.add('hidden');
            this.resetSelection();
            return;
        }

        Motion.toggleHidden(document.getElementById('preview-card'), false);
        this.selectedFood = null;

        if (query.length < 2) {
            Motion.closePop(box);
            spinner.classList.add('hidden');
            return;
        }

        spinner.classList.remove('hidden');
        this.searchResults = { saved: null, ai: null };
        const requestId = this.searchRequest;
        this.searchTimeout = setTimeout(
            () => this.fetchSuggestions(query, requestId, '/api/search', 'saved'), FoodSearch.SEARCH_DELAY_MS);
        this.aiSearchTimeout = setTimeout(
            () => this.fetchSuggestions(query, requestId, '/api/search/ai', 'ai'), FoodSearch.AI_SEARCH_DELAY_MS);
    }

    // Saved foods and AI suggestions are fetched separately. Saved foods are shown as soon
    // as they arrive; the AI suggestions are added below them. `requestId` identifies the
    // keystroke that scheduled the fetch, so answers to an older search are dropped.
    async fetchSuggestions(query, requestId, path, key) {
        const isCurrent = () => requestId === this.searchRequest;
        if (!isCurrent()) return;

        let list = [];
        try {
            const response = await ApiClient.get(`${path}?q=${encodeURIComponent(query)}`);
            if (response.ok) list = await response.json();
        } catch (error) {
            console.error("Server error:", error);
        }
        if (!isCurrent()) return;

        this.searchResults[key] = list;
        const { saved, ai } = this.searchResults;
        this.renderSuggestions(saved || [], ai || [], ai === null);
        if (ai !== null) {
            document.getElementById('loading-spinner').classList.add('hidden');
        }
    }

    renderSuggestions(saved, ai, aiPending) {
        const box = document.getElementById('suggestions-box');
        const savedNames = new Set(saved.map(p => p.name.toLowerCase()));
        const products = [...saved, ...ai.filter(p => !savedNames.has(p.name.toLowerCase()))];

        if (products.length === 0) {
            box.innerHTML = aiPending
                ? `<div class="p-3 text-xs text-gray-500 text-center">Searching...</div>`
                : `<div class="p-3 text-xs text-gray-500 text-center">No match found. Try describing it differently.</div>`;
            Motion.openPop(box, document.getElementById('food-name'), { scale: 0.94, duration: 220 });
            return;
        }

        const items = products.map(product => `
            <div onclick='app.food.selectFoodItem(${JSON.stringify(product)})' 
                 class="px-4 py-3 hover:bg-indigo-50 cursor-pointer text-sm transition">
                <div class="flex justify-between items-center">
                    <p class="font-semibold text-gray-800 pr-2">${product.name}</p>
                    <span class="text-indigo-600 font-bold text-xs whitespace-nowrap bg-indigo-50 px-2 py-0.5 rounded-md">${product.kcal} kcal</span>
                </div>
                <div class="flex justify-between items-center mt-1 text-[11px] text-gray-400">
                    <span>${product.portion}</span>
                    <span>P: ${product.protein}g • C: ${product.carbs}g • F: ${product.fat}g • Fib: ${product.fiber}g</span>
                </div>
            </div>
        `).join('');
        const pending = aiPending ? `<div class="p-2 text-[11px] text-gray-400 text-center">Looking for more suggestions...</div>` : '';

        box.innerHTML = items + pending;
        Motion.openPop(box, document.getElementById('food-name'), { scale: 0.94, duration: 220 });
    }

    selectFoodItem(product) {
        this.searchRequest++; // a late AI answer must not reopen the list
        const cleanPortion = product.portion.replace('⭐ ', '');
        const weightInfo = FoodSearch.extractWeightInfo(cleanPortion);

        this.selectedFood = {
            name: product.name,
            portion: cleanPortion,
            kcal: product.kcal,
            protein: product.protein,
            fat: product.fat,
            carbs: product.carbs,
            fiber: product.fiber,
            weightInfo: weightInfo
        };

        this.currentPreviewPortions = 1;
        document.getElementById('food-name').value = this.selectedFood.name;
        document.getElementById('clear-search-btn').classList.remove('hidden');
        Motion.closePop(document.getElementById('suggestions-box'));
        document.getElementById('preview-name').innerText = this.selectedFood.name;

        const modeSwitch = document.getElementById('unit-mode-switch');
        if (weightInfo.hasWeight) {
            modeSwitch.classList.remove('hidden');
            document.getElementById('weight-unit-label').innerText = weightInfo.unit;
            document.getElementById('custom-weight-suffix').innerText = weightInfo.unit;
            document.getElementById('custom-weight-input').value = weightInfo.amount;
        } else {
            modeSwitch.classList.add('hidden');
        }

        this.setMeasureMode('serving');
        Motion.toggleHidden(document.getElementById('preview-card'), true);
    }

    setMeasureMode(mode) {
        this.measureMode = mode;
        const servingBtn = document.getElementById('mode-serving-btn');
        const weightBtn = document.getElementById('mode-weight-btn');
        const servingCtrl = document.getElementById('serving-control');
        const weightCtrl = document.getElementById('weight-control');

        this.modePill.select(mode === 'serving' ? servingBtn : weightBtn);
        if (mode === 'serving') {
            servingCtrl.classList.remove('hidden');
            weightCtrl.classList.add('hidden');
        } else {
            weightCtrl.classList.remove('hidden');
            servingCtrl.classList.add('hidden');
            document.getElementById('custom-weight-input').focus();
        }
        this.updatePreviewTotals();
    }

    stepPreviewServings(delta) {
        let next = +(this.currentPreviewPortions + delta).toFixed(1);
        if (next < 1) next = 1;
        this.currentPreviewPortions = next;
        this.updatePreviewTotals();
    }

    isWeightMode() {
        return this.measureMode === 'weight' && this.selectedFood.weightInfo.hasWeight;
    }

    enteredWeight() {
        return parseFloat(document.getElementById('custom-weight-input').value) || 0;
    }

    getEffectiveMultiplier() {
        if (!this.selectedFood) return 1;
        if (this.isWeightMode()) {
            return this.enteredWeight() / this.selectedFood.weightInfo.amount;
        }
        return this.currentPreviewPortions;
    }

    updatePreviewTotals() {
        const food = this.selectedFood;
        if (!food) return;
        const multiplier = this.getEffectiveMultiplier();

        Odometer.set('preview-portions-display', this.currentPreviewPortions);

        if (this.isWeightMode()) {
            document.getElementById('preview-portion-label').innerText = `${this.enteredWeight()}${food.weightInfo.unit} (base: ${food.portion})`;
        } else {
            document.getElementById('preview-portion-label').innerText = FoodSearch.formatScaledPortion(food.portion, this.currentPreviewPortions);
        }

        Odometer.set('preview-kcal', Math.round(food.kcal * multiplier));
        Odometer.set('preview-protein', (food.protein * multiplier).toFixed(1));
        Odometer.set('preview-carbs', (food.carbs * multiplier).toFixed(1));
        Odometer.set('preview-fat', (food.fat * multiplier).toFixed(1));
        Odometer.set('preview-fiber', (food.fiber * multiplier).toFixed(1));
    }

    resetSelection() {
        this.searchRequest++;
        this.selectedFood = null;
        this.currentPreviewPortions = 1;
        this.measureMode = 'serving';
        document.getElementById('food-name').value = '';
        Motion.closePop(document.getElementById('suggestions-box'));
        Motion.toggleHidden(document.getElementById('preview-card'), false);
        document.getElementById('clear-search-btn').classList.add('hidden');
        document.getElementById('loading-spinner').classList.add('hidden');
    }

    async confirmAddFood() {
        const food = this.selectedFood;
        if (!food) return;
        const multiplier = this.getEffectiveMultiplier();
        if (multiplier <= 0) return;

        const totalCalories = Math.round(food.kcal * multiplier);
        const customWeightVal = this.isWeightMode() ? this.enteredWeight() : 0;

        await ApiClient.postJson('/api/add', {
            date: this.app.dates.selectedDate,
            meal_type: this.activeMealType,
            food: food.name,
            calories: totalCalories,
            protein: parseFloat((food.protein * multiplier).toFixed(1)),
            fat: parseFloat((food.fat * multiplier).toFixed(1)),
            carbs: parseFloat((food.carbs * multiplier).toFixed(1)),
            fiber: parseFloat((food.fiber * multiplier).toFixed(1)),
            portions: +multiplier.toFixed(3),
            base_name: food.name,
            base_portion: food.portion,
            measure_mode: this.measureMode,
            custom_weight: customWeightVal,
            weight_unit: food.weightInfo.unit,
            unit_kcal: food.kcal,
            unit_protein: food.protein,
            unit_fat: food.fat,
            unit_carbs: food.carbs,
            unit_fiber: food.fiber
        });

        this.closeCommandBox();
        this.app.meals.loadMeals();
    }
}
