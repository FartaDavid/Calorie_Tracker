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
                document.getElementById('exercise-suggestions').classList.add('hidden');
            }
        });
    }

    showMessage(text, className) {
        const msgBox = document.getElementById('workout-msg');
        msgBox.innerText = text;
        msgBox.className = className;
        msgBox.classList.remove('hidden');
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
        document.getElementById('exercise-suggestions').classList.add('hidden');
        this.updateSetsVisibility();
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

        const query = input.value.trim();
        if (query.length < 2 || this.selected) {
            box.classList.add('hidden');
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
        box.classList.remove('hidden');
    }

    pickExercise(index) {
        const ex = this.matches[index];
        if (!ex) return;
        this.selected = ex;
        document.getElementById('workout-exercise-input').value = ex.name;
        document.getElementById('exercise-suggestions').classList.add('hidden');
        this.updateSetsVisibility();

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

        const listEl = document.getElementById('workout-list');
        if (exercises.length === 0) {
            listEl.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">No exercises logged for this day.</p>';
            return;
        }

        listEl.innerHTML = exercises.map(ex => this.renderExercise(ex)).join('');
    }

    // Collapsed: photo and name. Expanded: editable sets and a delete button.
    // Expanded state is remembered, so saving an edit does not collapse the card.
    renderExercise(ex) {
        const open = this.expandedIds.has(ex.id);
        const setsHtml = ex.sets.map(s => `
            <li class="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-gray-100">
                <span class="w-12 font-semibold text-gray-600 text-xs shrink-0">Set ${s.set_no}</span>
                <input type="number" id="workout-set-reps-${s.id}" value="${s.reps}" min="1" max="1000" step="1" inputmode="numeric"
                    onchange="app.workouts.updateSet(${s.id})" aria-label="Reps"
                    class="w-16 px-2 py-1 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <span class="text-gray-500 text-xs">reps @</span>
                <input type="text" id="workout-set-kg-${s.id}" value="${s.weight_kg}" inputmode="decimal" autocomplete="off"
                    onchange="app.workouts.updateSet(${s.id})" aria-label="Weight in kg"
                    class="w-16 px-2 py-1 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <span class="text-gray-500 text-xs">kg</span>
            </li>`).join('');

        return `
        <div class="bg-gray-50 rounded-xl border border-gray-100 overflow-hidden">
            <button type="button" onclick="app.workouts.toggleExercise(${ex.id})"
                class="w-full flex items-center gap-3 p-3 text-left">
                ${this.thumbHtml(ex.image, 'w-14 h-14')}
                <p class="flex-1 min-w-0 text-sm font-bold text-gray-800 truncate">${WorkoutLog.escapeHtml(ex.exercise)}</p>
                <span id="workout-chevron-${ex.id}" class="text-gray-400 text-xs transition-transform ${open ? 'rotate-180' : ''}">▼</span>
            </button>
            <div id="workout-details-${ex.id}" class="${open ? '' : 'hidden'} px-3 pb-3">
                <ul class="space-y-1.5">${setsHtml}</ul>
                <p class="text-[10px] text-gray-400 mt-1.5">Change reps or kg and tap outside the field to save.</p>
                <div class="flex justify-end mt-2">
                    <button type="button" onclick="app.workouts.deleteWorkout(${ex.id})"
                        class="text-xs text-red-500 hover:text-red-700 font-semibold px-2 py-1">Delete exercise</button>
                </div>
            </div>
        </div>`;
    }

    toggleExercise(id) {
        const nowOpen = !this.expandedIds.has(id);
        if (nowOpen) this.expandedIds.add(id); else this.expandedIds.delete(id);
        document.getElementById(`workout-details-${id}`).classList.toggle('hidden', !nowOpen);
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
            document.getElementById('workout-msg').classList.add('hidden');
            this.loadWorkouts();
        } else {
            this.showMessage(result.message || 'Could not save exercise.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
        }
    }

    async deleteWorkout(id) {
        await ApiClient.delete(`/api/workouts/${id}`);
        this.loadWorkouts();
    }
}
