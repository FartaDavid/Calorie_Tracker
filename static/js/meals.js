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
        const open = panel.classList.contains('hidden');
        Motion.toggleHidden(panel, open);
        if (open) this.expandedIds.add(id);
        else this.expandedIds.delete(id);
    }

    // The "Edit" swipe action: close the swipe and open the amount controls
    editFromSwipe(id) {
        SwipeRows.closeAll();
        const panel = document.getElementById(`meal-controls-${id}`);
        if (panel && panel.classList.contains('hidden')) this.toggleControls(id);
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

    // Switch a logged food between servings and g/ml; the amount stays the same.
    // `button` (optional) is the toggle: its highlight slides before the list re-renders.
    async switchMeasureMode(id, mode, button) {
        const request = ApiClient.patchJson(`/api/update_portions/${id}`, { measure_mode: mode });
        if (button) {
            SlideSwitch.set(button, mode === 'weight');
            await Promise.all([request, Motion.wait(SlideSwitch.SETTLE_MS)]);
        } else {
            await request;
        }
        this.loadMeals();
    }

    // One button: pressing it switches between servings and g/ml
    renderModeSwitch(item) {
        if (!item.has_weight) return '';
        const isWeight = item.measure_mode === 'weight';
        return SlideSwitch.render({
            left: 'srv',
            right: item.weight_unit,
            isRight: isWeight,
            title: `Switch to ${isWeight ? 'servings' : item.weight_unit}`,
            onclick: `app.meals.switchMeasureMode(${item.id}, '${isWeight ? 'serving' : 'weight'}', this)`,
            classes: 'w-full h-8 text-[10px]'
        });
    }

    // The row folds away while the request runs; loadMeals waits for the fold before re-rendering
    async deleteFood(id) {
        const row = document.querySelector(`[data-meal-row="${id}"]`);
        this.expandedIds.delete(id);
        if (row) Motion.collapse(Motion.collapseTarget(row));
        await ApiClient.delete(`/api/delete/${id}`);
        this.loadMeals();
    }

    // Small pill using the same colors as the macro cards (protein blue, carbs amber, fat rose, fiber emerald)
    renderMacroChip(label, grams, color, key) {
        return `<span class="flex items-baseline justify-between gap-2 px-1.5 py-0.5 rounded-md bg-${color}-50/80 border border-${color}-100/70 text-[10px] leading-none">
            <span class="font-bold text-${color}-700">${label}</span>
            <span class="font-semibold text-gray-700 whitespace-nowrap"><span data-odo="${grams}" data-odo-static data-odo-key="${key}">${grams}</span>g</span>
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
                    <span class="text-center text-xs font-bold text-gray-700" data-odo="${pVal}" data-odo-static data-odo-key="portions-${item.id}">${pVal}</span>
                    <button onclick="app.meals.updateMealPortions(${item.id}, ${+(pVal + 1).toFixed(2)})" 
                        class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-indigo-600 font-bold text-xs">+</button>
                </div>`;
            }
            rightControl = this.renderModeSwitch(item) + rightControl;
        }

        const open = this.expandedIds.has(item.id);
        const content = `
            <div ${rightControl ? `onclick="app.meals.toggleControls(${item.id})" class="cursor-pointer"` : ''}>
                <div class="flex justify-between items-start gap-2">
                    <p class="flex-1 min-w-0 font-medium text-sm text-gray-800 leading-tight line-clamp-2 break-words">${item.name}</p>
                    <button type="button" onclick="event.stopPropagation(); app.meals.deleteFood(${item.id})"
                        data-hold data-hold-style="ring" data-hold-ms="700" data-hold-hint="Hold to delete" title="Hold to delete" aria-label="Delete (hold)"
                        class="w-7 h-7 -my-1 -mr-1 flex items-center justify-center rounded-full text-red-400 hover:text-red-600 text-xs font-bold">✕</button>
                </div>
                <div class="grid grid-cols-2 gap-2 mt-2 items-center">
                    <div class="grid grid-cols-2 gap-1">
                        ${this.renderMacroChip('P', item.protein, 'blue', `chip-${item.id}-P`)}
                        ${this.renderMacroChip('C', item.carbs, 'amber', `chip-${item.id}-C`)}
                        ${this.renderMacroChip('F', item.fat, 'rose', `chip-${item.id}-F`)}
                        ${this.renderMacroChip('Fib', item.fiber, 'emerald', `chip-${item.id}-Fib`)}
                    </div>
                    <p class="text-indigo-600 font-extrabold text-2xl leading-none text-center"><span data-odo="${item.calories}" data-odo-key="meal-${item.id}">${item.calories}</span><span class="block text-xs font-semibold mt-0.5">kcal</span></p>
                </div>
            </div>
            ${rightControl ? `<div id="meal-controls-${item.id}" class="grid grid-cols-2 gap-2 mt-2 ${open ? '' : 'hidden'}">${rightControl}</div>` : ''}`;

        const actions = [];
        if (rightControl) {
            actions.push({ icon: 'edit', label: 'Edit', kind: 'edit', title: 'Edit amount', onclick: `app.meals.editFromSwipe(${item.id})` });
        }
        actions.push({ icon: 'trash', label: 'Hold', title: 'Hold to delete', hold: true, hint: 'Hold to delete', onclick: `app.meals.deleteFood(${item.id})` });

        return SwipeRows.row({
            attrs: `data-meal-row="${item.id}"`,
            contentClass: 'bg-white p-2.5 rounded-xl border border-gray-100',
            content,
            actions
        });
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

        Odometer.set('goal-display-text', dailyGoal);

        const burnedBadge = document.getElementById('health-burned-badge');
        const combinedNote = document.getElementById('combined-kcal-note');
        const progressSpacer = document.getElementById('progress-spacer');

        if (activeBurnedKcal > 0) {
            Odometer.set('health-burned-val', activeBurnedKcal);
            burnedBadge.classList.remove('hidden');

            const netKcal = Math.max(0, totalKcal - activeBurnedKcal);
            Odometer.set('combined-kcal-val', netKcal);
            combinedNote.classList.remove('hidden');
            progressSpacer.classList.add('hidden');
        } else {
            burnedBadge.classList.add('hidden');
            combinedNote.classList.add('hidden');
            progressSpacer.classList.remove('hidden');
        }

        Odometer.set(totalElement, totalKcal);
        Odometer.set('total-protein', totalP.toFixed(1));
        Odometer.set('total-carbs', totalC.toFixed(1));
        Odometer.set('total-fat', totalF.toFixed(1));
        Odometer.set('total-fiber', totalFib.toFixed(1));

        const netFoodKcal = Math.max(0, totalKcal - activeBurnedKcal);
        const rawDiff = dailyGoal - totalKcal;
        const netDiff = dailyGoal - netFoodKcal;

        if (netDiff >= 0) {
            if (rawDiff >= 0) {
                Odometer.labelled(remainingBadge, '', rawDiff, ' kcal left');
            } else {
                Odometer.labelled(remainingBadge, 'In target (', netDiff, ' burned kcal left)');
            }
            remainingBadge.className = 'inline-block text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700';
            progressBar.className = 'bg-indigo-600 h-full transition-all duration-300';
        } else {
            Odometer.labelled(remainingBadge, '', Math.abs(netDiff), ' kcal over');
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

        // A row that is folding away finishes before the list is redrawn
        await Motion.settled();

        sectionsContainer.innerHTML = TrackerApp.MEAL_CATEGORIES.map(cat => {
            const catItems = userItems.filter(it => (it.meal_type || 'breakfast') === cat.key);
            const catKcal = catItems.reduce((sum, it) => sum + it.calories, 0);

            const itemsHtml = catItems.length > 0
                ? `<div data-collapse-with-last class="space-y-2 mt-2.5 pt-2.5 border-t border-gray-200/70">${catItems.map(it => this.renderSingleMealItem(it)).join('')}</div>`
                : '';

            return `
            <div class="bg-gray-50/90 p-3.5 rounded-2xl border border-gray-100">
                <div class="flex items-center justify-between">
                    <div>
                        <h4 class="font-bold text-sm text-gray-800">${cat.label}</h4>
                        <p class="text-[11px] text-gray-400 font-medium"><span data-odo="${catKcal}" data-odo-key="cat-${cat.key}">${catKcal}</span> kcal</p>
                    </div>
                    <button type="button" onclick="app.food.openCommandBox('${cat.key}', this)"
                        title="Add food to ${cat.label}"
                        class="w-8 h-8 flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-lg shadow-xs transition">
                        +
                    </button>
                </div>
                ${itemsHtml}
            </div>`;
        }).join('');

        Odometer.hydrate(sectionsContainer);
    }
}
