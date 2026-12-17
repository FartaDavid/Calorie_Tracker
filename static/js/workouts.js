// ==================== WORKOUT LOG ====================
class WorkoutLog {
    static get DEFAULT_SETS() {
        return 3;
    }

    constructor(app) {
        this.app = app;
        this.matches = [];
        this.selected = null;
        this.expandedIds = new Set();
        this.lastTimeTimer = null;
        this.lastTimeRequest = 0;
        this.lastSets = null;
    }

    // Escape user-entered text before inserting it as HTML
    static escapeHtml(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    init() {
        this.resetSetRows();
        document.addEventListener('click', (e) => {
            const picker = document.getElementById('exercise-picker');
            if (picker && !picker.contains(e.target)) {
                Motion.closePop(document.getElementById('exercise-suggestions'));
            }
        });
    }

    // Leaving an empty search box rolls it back up into the round icon
    onExerciseBlur() {
        setTimeout(() => {
            const input = document.getElementById('workout-exercise-input');
            if (input && document.activeElement !== input && input.value.trim() === '') {
                SearchField.collapse('exercise-search-field');
            }
        }, 160);
    }

    showMessage(text, className) {
        const msgBox = document.getElementById('workout-msg');
        msgBox.innerText = text;
        msgBox.className = className;
        msgBox.classList.remove('hidden');
    }

    setProgressBadgesHtml(currentSet, prevSet) {
        if (!prevSet) {
            return `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-600 whitespace-nowrap shrink-0">+Set</span>`;
        }

        const weightDiff = Math.round((Number(currentSet.weight_kg) - Number(prevSet.weight_kg)) * 10) / 10;
        const rawRepsDiff = Number(currentSet.reps) - Number(prevSet.reps);

        // Dacă a crescut greutatea pe acest set, nu afișăm minus la repetări
        const repsDiff = (weightDiff > 0 && rawRepsDiff < 0) ? 0 : rawRepsDiff;

        const badges = [];
        if (weightDiff > 0) {
            badges.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 whitespace-nowrap shrink-0">+${weightDiff} kg</span>`);
        } else if (weightDiff < 0) {
            badges.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-50 text-red-600 whitespace-nowrap shrink-0">${weightDiff} kg</span>`);
        }

        if (repsDiff > 0) {
            badges.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 whitespace-nowrap shrink-0">+${repsDiff} reps</span>`);
        } else if (repsDiff < 0) {
            badges.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-50 text-red-600 whitespace-nowrap shrink-0">${repsDiff} reps</span>`);
        }

        return badges.join('');
    }

    progressBadgesHtml(comparison) {
        if (!comparison) return '';
        const badges = [];

        if (comparison.weight_diff > 0) {
            badges.push(`<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 whitespace-nowrap shrink-0">+${comparison.weight_diff} kg</span>`);
        } else if (comparison.weight_diff < 0) {
            badges.push(`<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600 whitespace-nowrap shrink-0">${comparison.weight_diff} kg</span>`);
        }

        if (comparison.reps_diff > 0) {
            badges.push(`<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 whitespace-nowrap shrink-0">+${comparison.reps_diff} reps</span>`);
        } else if (comparison.reps_diff < 0) {
            badges.push(`<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600 whitespace-nowrap shrink-0">${comparison.reps_diff} reps</span>`);
        }

        return badges.length ? `<div class="flex items-center gap-1 flex-nowrap mt-1">${badges.join('')}</div>` : '';
    }

    previousSummaryHtml(comparison) {
        if (!comparison || !comparison.prev_sets || comparison.prev_sets.length === 0) return '';
        return this.lastTimeHtml('Previous', comparison.prev_date, comparison.prev_sets, 'mb-2');
    }

    lastTimeHtml(label, prevDate, prevSets, extraClass = '') {
        const [y, m, d] = prevDate.split('-');
        const dateLabel = `${d}/${m}/${y}`;
        const setsText = prevSets
            .map(s => `${s.reps}×${s.weight_kg}kg`)
            .join(' • ');
        return `<p class="text-[11px] text-gray-500 ${extraClass}">${label} (${dateLabel}), ${prevSets.length} ${prevSets.length === 1 ? 'set' : 'sets'}: <span class="font-semibold">${WorkoutLog.escapeHtml(setsText)}</span></p>`;
    }

    // Shows the sets and kg from the last time the typed exercise was logged
    scheduleLastTime() {
        clearTimeout(this.lastTimeTimer);
        this.lastTimeTimer = setTimeout(() => this.loadLastTime(), 250);
    }

    async loadLastTime() {
        const box = document.getElementById('workout-last-time');
        const name = document.getElementById('workout-exercise-input').value.trim();
        const requestId = ++this.lastTimeRequest;
        if (name.length < 2) {
            this.showLastTime(box, null);
            return;
        }

        const url = `/api/workouts/previous?exercise=${encodeURIComponent(name)}&date=${encodeURIComponent(this.app.dates.selectedDate)}`;
        const res = await ApiClient.get(url);
        // A newer request (or a cleared input) makes this answer outdated
        if (requestId !== this.lastTimeRequest) return;
        const last = res.ok ? await res.json() : null;
        if (requestId !== this.lastTimeRequest) return;

        this.showLastTime(box, last && last.prev_sets && last.prev_sets.length > 0 ? last : null);
    }

    // Shows the date line and hints the previous reps and kg in the set boxes (null clears both)
    showLastTime(box, last) {
        this.lastSets = last ? last.prev_sets : null;
        if (last) {
            box.innerHTML = this.lastTimeHtml('Last time', last.prev_date, last.prev_sets);
            box.classList.remove('hidden');
        } else {
            box.classList.add('hidden');
        }
        this.applySetPlaceholders();
    }

    // The last N sets of the previous log line up with the N rows here (same pairing the backend uses for the diffs)
    applySetPlaceholders() {
        const rows = document.querySelectorAll('#workout-set-rows .workout-set-row');
        const offset = this.lastSets ? this.lastSets.length - rows.length : 0;
        rows.forEach((row, i) => {
            const prev = this.lastSets ? this.lastSets[i + offset] : null;
            row.querySelector('.workout-set-reps').placeholder = prev ? `${prev.reps} reps` : 'Reps';
            row.querySelector('.workout-set-kg').placeholder = prev ? `${prev.weight_kg} kg` : 'kg (0 = bodyweight)';
        });
    }

    // Sets and the save button are only shown once an exercise name exists
    // Also shows the X button next to the search box while it has text
    updateSetsVisibility() {
        const hasName = document.getElementById('workout-exercise-input').value.trim().length > 0;
        document.getElementById('workout-sets-block').classList.toggle('hidden', !hasName);
        document.getElementById('workout-clear-btn').classList.toggle('hidden', !hasName);
    }

    clearExerciseInput() {
        const input = document.getElementById('workout-exercise-input');
        input.value = '';
        this.clearSelection();
        Motion.closePop(document.getElementById('exercise-suggestions'));
        this.updateSetsVisibility();
        this.scheduleLastTime();
        input.focus();
    }

    // ---------- Exercise picker ----------
    onExerciseInput() {
        const input = document.getElementById('workout-exercise-input');
        const box = document.getElementById('exercise-suggestions');

        // Typing something other than the picked exercise drops the photo
        if (this.selected && input.value.trim() !== this.selected.name) {
            this.clearSelection();
        }
        this.updateSetsVisibility();
        this.scheduleLastTime();

        const query = input.value.trim();
        if (query.length < 2 || this.selected) {
            Motion.closePop(box);
            return;
        }

        this.matches = this.app.exercises.search(query);
        if (this.matches.length === 0) {
            box.innerHTML = '<div class="p-3 text-xs text-gray-500 text-center">Not in the library. It will be saved without a photo.</div>';
        } else {
            box.innerHTML = this.matches.map((ex, i) => `
                <div onclick="app.workouts.pickExercise(${i})" class="flex items-center gap-3 px-3 py-2 hover:bg-indigo-50 cursor-pointer">
                    ${this.thumbHtml(ex.image, 'w-12 h-12')}
                    <div class="min-w-0">
                        <p class="text-sm font-semibold text-gray-800 truncate">${WorkoutLog.escapeHtml(ex.name)}</p>
                        <p class="text-[11px] text-gray-400 truncate">${WorkoutLog.escapeHtml([...ex.primaryMuscles, ex.equipment].filter(Boolean).join(' • '))}</p>
                    </div>
                </div>`).join('');
        }
        Motion.openPop(box, input, { scale: 0.94, duration: 220 });
    }

    pickExercise(index) {
        const ex = this.matches[index];
        if (!ex) return;
        this.selected = ex;
        document.getElementById('workout-exercise-input').value = ex.name;
        Motion.closePop(document.getElementById('exercise-suggestions'));
        this.updateSetsVisibility();
        this.scheduleLastTime();

        const thumb = document.getElementById('workout-selected-image');
        if (ex.image) {
            document.getElementById('workout-selected-thumb').src = ExerciseLibrary.imageUrl(ex.image);
            thumb.classList.remove('hidden');
        } else {
            thumb.classList.add('hidden');
        }
    }

    clearSelection() {
        this.selected = null;
        document.getElementById('workout-selected-image').classList.add('hidden');
    }

    thumbHtml(imagePath, sizeClass) {
        if (!imagePath) {
            return `<div class="${sizeClass} rounded-xl bg-indigo-50 flex items-center justify-center text-lg shrink-0">🏋</div>`;
        }
        return `<img src="${WorkoutLog.escapeHtml(ExerciseLibrary.imageUrl(imagePath))}" alt="" loading="lazy"
                    onerror="this.style.display='none'"
                    class="${sizeClass} rounded-xl object-cover border border-gray-100 bg-gray-50 shrink-0">`;
    }

    // ---------- Sets: one reps + kg row per set ----------
    resetSetRows() {
        document.getElementById('workout-sets-input').value = WorkoutLog.DEFAULT_SETS;
        document.getElementById('workout-set-rows').innerHTML = '';
        this.syncSetRows();
    }

    syncSetRows() {
        const countInput = document.getElementById('workout-sets-input');
        const container = document.getElementById('workout-set-rows');
        let count = parseInt(countInput.value, 10);
        if (isNaN(count)) return;
        count = Math.min(Math.max(count, 1), 100);

        const rows = container.querySelectorAll('.workout-set-row');
        // Keep what was typed; new sets start from the values of the set before them
        for (let i = rows.length; i < count; i++) {
            const previous = container.lastElementChild;
            const prevReps = previous ? previous.querySelector('.workout-set-reps').value : '';
            const prevKg = previous ? previous.querySelector('.workout-set-kg').value : '';
            container.insertAdjacentHTML('beforeend', this.setRowHtml(container.children.length + 1, prevReps, prevKg));
        }
        for (let i = rows.length; i > count; i--) {
            container.lastElementChild.remove();
        }
        this.applySetPlaceholders();
    }

    setRowHtml(setNo, reps, kg) {
        // kg is a text field so a phone's comma decimal keyboard works
        return `
        <div class="workout-set-row flex items-center gap-2">
            <span class="w-12 text-xs font-semibold text-gray-500 shrink-0">Set ${setNo}</span>
            <input type="number" class="workout-set-reps flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                placeholder="Reps" value="${reps}" min="1" max="1000" step="1" inputmode="numeric" required>
            <input type="text" class="workout-set-kg flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                placeholder="kg (0 = bodyweight)" value="${kg}" inputmode="decimal" autocomplete="off" required>
        </div>`;
    }

    // ---------- Saving and listing ----------
    async loadWorkouts() {
        const res = await ApiClient.get(`/api/workouts?date=${encodeURIComponent(this.app.dates.selectedDate)}`);
        if (!res.ok) return;
        const exercises = await res.json();

        // A card that is folding away finishes before the list is redrawn
        await Motion.settled();

        const listEl = document.getElementById('workout-list');
        if (exercises.length === 0) {
            listEl.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">No exercises logged for this day.</p>';
            return;
        }

        listEl.innerHTML = exercises.map(ex => this.renderExercise(ex)).join('');
    }

    // Collapsed: photo and name. Expanded: editable sets and a delete button.
    // Expanded state is remembered, so saving an edit does not collapse the card.
    // Collapsed: photo, name and progress badges. Expanded: previous session, editable sets with per-set diffs and delete button.
    renderExercise(ex) {
        const open = this.expandedIds.has(ex.id);
        const hasPrev = ex.comparison && Array.isArray(ex.comparison.prev_sets) && ex.comparison.prev_sets.length > 0;
        const prevBySetNo = new Map();
        // The backend pairs the last N sets of each log (current set_no -> previous set_no)
        const setMap = hasPrev ? (ex.comparison.set_map || {}) : {};
        if (hasPrev) {
            ex.comparison.prev_sets.forEach(ps => prevBySetNo.set(Number(ps.set_no), ps));
        }

        const setsHtml = ex.sets.map(s => {
            const perSetBadges = hasPrev ? this.setProgressBadgesHtml(s, prevBySetNo.get(Number(setMap[s.set_no]))) : '';
            return `
            <li class="flex items-center gap-1 bg-white px-2 py-1.5 rounded-lg border border-gray-100">
                <span class="w-9 font-semibold text-gray-600 text-xs shrink-0">Set ${s.set_no}</span>
                <input type="number" id="workout-set-reps-${s.id}" value="${s.reps}" min="1" max="1000" step="1" inputmode="numeric"
                    onchange="app.workouts.updateSet(${s.id})" aria-label="Reps"
                    class="w-10 px-1 py-1 border border-gray-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0">
                <span class="text-gray-400 text-xs shrink-0">×</span>
                <input type="text" id="workout-set-kg-${s.id}" value="${s.weight_kg}" inputmode="decimal" autocomplete="off"
                    onchange="app.workouts.updateSet(${s.id})" aria-label="Weight in kg"
                    class="w-11 px-1 py-1 border border-gray-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0">
                <span class="text-gray-500 text-[11px] shrink-0">kg</span>
                ${perSetBadges ? `<div class="ml-auto flex items-center gap-1 flex-nowrap shrink-0">${perSetBadges}</div>` : ''}
            </li>`;
        }).join('');

        const content = `
            <button type="button" onclick="app.workouts.toggleExercise(${ex.id})"
                class="w-full flex items-center gap-3 p-3 text-left">
                ${this.thumbHtml(ex.image, 'w-14 h-14')}
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-bold text-gray-800 truncate">${WorkoutLog.escapeHtml(ex.exercise)}</p>
                    ${this.progressBadgesHtml(ex.comparison)}
                </div>
                <span id="workout-chevron-${ex.id}" class="text-gray-400 text-xs transition-transform ${open ? 'rotate-180' : ''}">▼</span>
            </button>
            <div id="workout-details-${ex.id}" class="${open ? '' : 'hidden'} px-3 pb-3">
                ${this.previousSummaryHtml(ex.comparison)}
                <ul class="space-y-1.5">${setsHtml}</ul>
                <p class="text-[10px] text-gray-400 mt-1.5">Change reps or kg and tap outside the field to save.</p>
                <div class="flex justify-end mt-2">
                    <button type="button" onclick="app.workouts.deleteWorkout(${ex.id})"
                        data-hold data-hold-ms="700" data-hold-hint="Hold to delete" title="Hold to delete this exercise"
                        class="text-xs text-red-500 hover:text-red-700 font-semibold px-3 py-1.5 rounded-lg">Hold to delete</button>
                </div>
            </div>`;

        return SwipeRows.row({
            attrs: `data-workout-row="${ex.id}"`,
            contentClass: 'bg-gray-50 rounded-xl border border-gray-100 overflow-hidden',
            content,
            actions: [{ icon: 'trash', label: 'Hold', title: 'Hold to delete', hold: true, hint: 'Hold to delete', onclick: `app.workouts.deleteWorkout(${ex.id})` }]
        });
    }

    toggleExercise(id) {
        const nowOpen = !this.expandedIds.has(id);
        if (nowOpen) this.expandedIds.add(id); else this.expandedIds.delete(id);
        Motion.toggleHidden(document.getElementById(`workout-details-${id}`), nowOpen);
        document.getElementById(`workout-chevron-${id}`).classList.toggle('rotate-180', nowOpen);
    }

    async updateSet(setId) {
        const reps = document.getElementById(`workout-set-reps-${setId}`).value;
        const kg = NumberUtils.normalizeDecimal(document.getElementById(`workout-set-kg-${setId}`).value);

        const res = await ApiClient.patchJson(`/api/workout_sets/${setId}`, { reps: reps, weight_kg: kg });
        const result = await res.json();
        if (result.status !== 'updated') {
            alert(result.message || 'Could not save this set.');
        }
        // Reload either way so the list shows the stored values
        this.loadWorkouts();
    }

    async addWorkout(event) {
        event.preventDefault();
        const input = document.getElementById('workout-exercise-input');
        const exerciseName = input.value.trim();
        const image = this.selected && this.selected.name === exerciseName ? this.selected.image : '';

        const sets = [...document.querySelectorAll('#workout-set-rows .workout-set-row')].map(row => ({
            reps: row.querySelector('.workout-set-reps').value,
            weight_kg: NumberUtils.normalizeDecimal(row.querySelector('.workout-set-kg').value)
        }));

        const res = await ApiClient.postJson('/api/workouts', {
            date: this.app.dates.selectedDate,
            exercise: exerciseName,
            image: image,
            sets: sets
        });
        const result = await res.json();

        if (result.status === 'succes') {
            input.value = '';
            this.clearSelection();
            this.resetSetRows();
            this.updateSetsVisibility();
            this.scheduleLastTime();
            document.getElementById('workout-msg').classList.add('hidden');
            SearchField.collapse('exercise-search-field');
            this.loadWorkouts();
        } else {
            this.showMessage(result.message || 'Could not save exercise.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
        }
    }

    // The card folds away while the request runs; loadWorkouts waits for the fold
    async deleteWorkout(id) {
        const row = document.querySelector(`[data-workout-row="${id}"]`);
        this.expandedIds.delete(id);
        if (row) Motion.collapse(row);
        await ApiClient.delete(`/api/workouts/${id}`);
        this.loadWorkouts();
    }
}
