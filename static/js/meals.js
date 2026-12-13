// ==================== DAILY MEAL LOG & SUMMARY ====================
class MealLog {
    constructor(app) {
        this.app = app;
        // Ids of logged foods whose servings/grams controls are open (kept across re-renders)
        this.expandedIds = new Set();
    }

    // Show/hide the servings/grams controls of one food
    toggleControls(id) {
        const panel = document.getElementById(`meal-controls-${id}`);
        if (!panel) return;
        const open = panel.classList.toggle('hidden') === false;
        if (open) this.expandedIds.add(id);
        else this.expandedIds.delete(id);
    }

    async updateMealPortions(id, newPortions) {
        if (!(newPortions > 0)) return;

        await ApiClient.patchJson(`/api/update_portions/${id}`, { portions: newPortions });
        this.loadMeals();
    }

    async updateMealWeight(id, newWeight) {
        const parsed = parseFloat(newWeight);
        if (isNaN(parsed) || parsed <= 0) return;

        await ApiClient.patchJson(`/api/update_portions/${id}`, { custom_weight: parsed });
        this.loadMeals();
    }

    // Switch a logged food between servings and g/ml; the amount stays the same
    async switchMeasureMode(id, mode) {
        await ApiClient.patchJson(`/api/update_portions/${id}`, { measure_mode: mode });
        this.loadMeals();
    }

    // One button: pressing it switches between servings and g/ml
    renderModeSwitch(item) {
        if (!item.has_weight) return '';
        const isWeight = item.measure_mode === 'weight';
        const target = isWeight ? 'serving' : 'weight';
        const active = 'bg-indigo-600 text-white';
        const idle = 'text-gray-500';
        return `
        <button type="button" title="Switch to ${isWeight ? 'servings' : item.weight_unit}"
            onclick="app.meals.switchMeasureMode(${item.id}, '${target}')"
            class="w-full h-8 flex items-center bg-gray-100 rounded-lg p-0.5 text-[10px] font-bold select-none">
            <span class="flex-1 h-full flex items-center justify-center rounded-md transition ${isWeight ? idle : active}">srv</span>
            <span class="flex-1 h-full flex items-center justify-center rounded-md transition ${isWeight ? active : idle}">${item.weight_unit}</span>
        </button>`;
    }

    async deleteFood(id) {
        await ApiClient.delete(`/api/delete/${id}`);
        this.loadMeals();
    }

    // Small pill using the same colors as the macro cards (protein blue, carbs amber, fat rose, fiber emerald)
    renderMacroChip(label, grams, color) {
        return `<span class="flex items-baseline justify-between gap-2 px-1.5 py-0.5 rounded-md bg-${color}-50/80 border border-${color}-100/70 text-[10px] leading-none">
            <span class="font-bold text-${color}-700">${label}</span>
            <span class="font-semibold text-gray-700">${grams}g</span>
        </span>`;
    }

    renderSingleMealItem(item) {
        let rightControl = '';
        if (item.can_edit) {
            if (item.measure_mode === 'weight') {
                rightControl = `
                <div class="w-full h-8 flex items-center justify-between bg-white border border-gray-200 rounded-lg px-2">
                    <input type="number" step="1" min="1" inputmode="numeric" value="${item.custom_weight}" 
                        onchange="app.meals.updateMealWeight(${item.id}, this.value)"
                        class="w-12 text-center text-xs font-bold text-gray-700 focus:outline-none">
                    <span class="text-[11px] font-semibold text-gray-400">${item.weight_unit}</span>
                </div>`;
            } else {
                // Switching from grams can leave a fraction (e.g. 150g of a 100g serving = 1.5)
                const pVal = +item.portions.toFixed(2);
                rightControl = `
                <div class="w-full h-8 flex items-center justify-between bg-white border border-gray-200 rounded-lg px-1.5 select-none">
                    <button onclick="app.meals.updateMealPortions(${item.id}, ${+(pVal - 1).toFixed(2)})" 
                        ${pVal <= 1 ? 'disabled' : ''}
                        class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-indigo-600 disabled:opacity-30 font-bold text-xs">−</button>
                    <span class="text-center text-xs font-bold text-gray-700">${pVal}</span>
                    <button onclick="app.meals.updateMealPortions(${item.id}, ${+(pVal + 1).toFixed(2)})" 
                        class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-indigo-600 font-bold text-xs">+</button>
                </div>`;
            }
            rightControl = this.renderModeSwitch(item) + rightControl;
        }

        const open = this.expandedIds.has(item.id);
        return `
        <div class="bg-white p-2.5 rounded-xl border border-gray-100">
            <div ${rightControl ? `onclick="app.meals.toggleControls(${item.id})" class="cursor-pointer"` : ''}>
                <div class="flex justify-between items-start gap-2">
                    <p class="flex-1 min-w-0 font-medium text-sm text-gray-800 leading-tight line-clamp-2 break-words">${item.name}</p>
                    <button onclick="event.stopPropagation(); app.meals.deleteFood(${item.id})" class="text-red-400 hover:text-red-600 text-xs font-bold px-1.5 -my-0.5 py-1">✕</button>
                </div>
                <div class="grid grid-cols-2 gap-2 mt-2 items-center">
                    <div class="grid grid-cols-2 gap-1">
                        ${this.renderMacroChip('P', item.protein, 'blue')}
                        ${this.renderMacroChip('C', item.carbs, 'amber')}
                        ${this.renderMacroChip('F', item.fat, 'rose')}
                        ${this.renderMacroChip('Fib', item.fiber, 'emerald')}
                    </div>
                    <p class="text-indigo-600 font-extrabold text-2xl leading-none text-center">${item.calories}<span class="block text-xs font-semibold mt-0.5">kcal</span></p>
                </div>
            </div>
            ${rightControl ? `<div id="meal-controls-${item.id}" class="grid grid-cols-2 gap-2 mt-2 ${open ? '' : 'hidden'}">${rightControl}</div>` : ''}
        </div>`;
    }

    async loadMeals() {
        const selectedDate = this.app.dates.selectedDate;
        const [response] = await Promise.all([
            ApiClient.get(`/api/meals?date=${encodeURIComponent(selectedDate)}`),
            this.app.health.fetchActiveHealthCalories(selectedDate)
        ]);
        const userItems = await response.json();

        const dailyGoal = this.app.dailyGoal;
        const macroTargets = this.app.macroTargets;
        const activeBurnedKcal = this.app.health.activeBurnedKcal;

        const sectionsContainer = document.getElementById('meal-sections-container');
        const totalElement = document.getElementById('total-calories');
        const remainingBadge = document.getElementById('calories-remaining-badge');
        const progressBar = document.getElementById('progress-bar');
        const burnedBar = document.getElementById('burned-progress-bar');

        let totalKcal = 0, totalP = 0, totalC = 0, totalF = 0, totalFib = 0;
        userItems.forEach(item => {
            totalKcal += item.calories;
            totalP += item.protein || 0;
            totalC += item.carbs || 0;
            totalF += item.fat || 0;
            totalFib += item.fiber || 0;
        });

        document.getElementById('goal-display-text').innerText = dailyGoal;

        const burnedBadge = document.getElementById('health-burned-badge');
        const combinedNote = document.getElementById('combined-kcal-note');
        const progressSpacer = document.getElementById('progress-spacer');

        if (activeBurnedKcal > 0) {
            document.getElementById('health-burned-val').innerText = activeBurnedKcal;
            burnedBadge.classList.remove('hidden');

            const netKcal = Math.max(0, totalKcal - activeBurnedKcal);
            document.getElementById('combined-kcal-val').innerText = netKcal;
            combinedNote.classList.remove('hidden');
            progressSpacer.classList.add('hidden');
        } else {
            burnedBadge.classList.add('hidden');
            combinedNote.classList.add('hidden');
            progressSpacer.classList.remove('hidden');
        }

        totalElement.innerText = totalKcal;
        document.getElementById('total-protein').innerText = totalP.toFixed(1);
        document.getElementById('total-carbs').innerText = totalC.toFixed(1);
        document.getElementById('total-fat').innerText = totalF.toFixed(1);
        document.getElementById('total-fiber').innerText = totalFib.toFixed(1);

        const netFoodKcal = Math.max(0, totalKcal - activeBurnedKcal);
        const rawDiff = dailyGoal - totalKcal;
        const netDiff = dailyGoal - netFoodKcal;

        if (netDiff >= 0) {
            if (rawDiff >= 0) {
                remainingBadge.innerText = `${rawDiff} kcal left`;
            } else {
                remainingBadge.innerText = `In target (${netDiff} burned kcal left)`;
            }
            remainingBadge.className = 'inline-block text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700';
            progressBar.className = 'bg-indigo-600 h-full transition-all duration-300';
        } else {
            remainingBadge.innerText = `${Math.abs(netDiff)} kcal over`;
            remainingBadge.className = 'inline-block text-xs font-bold px-3 py-1 rounded-full bg-red-50 text-red-600';
            progressBar.className = 'bg-red-500 h-full transition-all duration-300';
        }

        const safeGoal = dailyGoal || 1;
        const totalFoodPct = Math.min((totalKcal / safeGoal) * 100, 100);
        const netFoodPct = Math.min((netFoodKcal / safeGoal) * 100, totalFoodPct);
        const burnedPct = Math.max(0, totalFoodPct - netFoodPct);

        progressBar.style.width = `${netFoodPct}%`;
        if (burnedBar) {
            burnedBar.style.width = `${burnedPct}%`;
        }
        document.getElementById('bar-protein').style.width = `${Math.min((totalP / (macroTargets.protein || 1)) * 100, 100)}%`;
        document.getElementById('bar-carbs').style.width = `${Math.min((totalC / (macroTargets.carbs || 1)) * 100, 100)}%`;
        document.getElementById('bar-fat').style.width = `${Math.min((totalF / (macroTargets.fat || 1)) * 100, 100)}%`;
        document.getElementById('bar-fiber').style.width = `${Math.min((totalFib / (macroTargets.fiber || 1)) * 100, 100)}%`;

        sectionsContainer.innerHTML = TrackerApp.MEAL_CATEGORIES.map(cat => {
            const catItems = userItems.filter(it => (it.meal_type || 'breakfast') === cat.key);
            const catKcal = catItems.reduce((sum, it) => sum + it.calories, 0);

            const itemsHtml = catItems.length > 0
                ? `<div class="space-y-2 mt-2.5 pt-2.5 border-t border-gray-200/70">${catItems.map(it => this.renderSingleMealItem(it)).join('')}</div>`
                : '';

            return `
            <div class="bg-gray-50/90 p-3.5 rounded-2xl border border-gray-100">
                <div class="flex items-center justify-between">
                    <div>
                        <h4 class="font-bold text-sm text-gray-800">${cat.label}</h4>
                        <p class="text-[11px] text-gray-400 font-medium">${catKcal} kcal</p>
                    </div>
                    <button type="button" onclick="app.food.openCommandBox('${cat.key}')"
                        title="Add food to ${cat.label}"
                        class="w-8 h-8 flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-lg shadow-xs transition">
                        +
                    </button>
                </div>
                ${itemsHtml}
            </div>`;
        }).join('');
    }
}
