// ==================== PROFILE & AI CALORIE ADVICE ====================
class ProfileManager {
    constructor(app) {
        this.app = app;
        this.lastAIRecommendation = null;
    }

    showMessage(text, className) {
        const msgBox = document.getElementById('profile-msg');
        msgBox.innerText = text;
        msgBox.className = className;
        msgBox.classList.remove('hidden');
    }

    async loadProfileDetails() {
        const res = await ApiClient.get('/api/profile');
        const prof = await res.json();

        if (prof.daily_goal) {
            this.app.dailyGoal = prof.daily_goal;
            document.getElementById('profile-goal-input').value = prof.daily_goal;
            document.getElementById('goal-display-text').innerText = prof.daily_goal;
        }
        if (prof.macro_targets) {
            this.app.applyMacroTargetsToUI(prof.macro_targets);
        }
        if (prof.height_cm) {
            document.getElementById('profile-height-input').value = prof.height_cm;
            document.getElementById('profile-height-badge').innerText = prof.height_cm;
        } else {
            document.getElementById('profile-height-badge').innerText = '--';
        }
        if (prof.birth_date) {
            document.getElementById('profile-dob-input').value = DateUtils.isoToEU(prof.birth_date);
        }
        if (prof.age !== null && prof.age !== undefined) {
            document.getElementById('profile-age-subtitle').innerText = `${prof.age} years old • Born ${DateUtils.isoToEU(prof.birth_date)}`;
        } else {
            document.getElementById('profile-age-subtitle').innerText = 'Complete your profile details below';
        }
        if (prof.gender) {
            document.getElementById('profile-gender-input').value = prof.gender;
        }
        if (prof.activity_level) {
            document.getElementById('profile-activity-input').value = prof.activity_level;
        }
    }

    async saveProfileSettings(event) {
        event.preventDefault();
        const msgBox = document.getElementById('profile-msg');
        msgBox.classList.add('hidden');

        const dobEU = document.getElementById('profile-dob-input').value.trim();
        let dobISO = '';
        if (dobEU) {
            dobISO = DateUtils.euToISO(dobEU);
            if (!dobISO || dobISO > this.app.todayStr) {
                this.showMessage('Please enter a valid birth date in DD/MM/YYYY format.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
                return;
            }
        }

        const payload = {
            height_cm: NumberUtils.normalizeDecimal(document.getElementById('profile-height-input').value),
            birth_date: dobISO,
            gender: document.getElementById('profile-gender-input').value,
            activity_level: document.getElementById('profile-activity-input').value,
            daily_goal: parseInt(document.getElementById('profile-goal-input').value)
        };

        const res = await ApiClient.postJson('/api/profile', payload);
        const result = await res.json();

        if (result.status === 'succes') {
            this.app.dailyGoal = result.daily_goal;
            document.getElementById('goal-display-text').innerText = this.app.dailyGoal;
            if (result.macro_targets) {
                this.app.applyMacroTargetsToUI(result.macro_targets);
            }
            this.showMessage('Profile, calorie goal & macro targets updated!', 'bg-emerald-50 text-emerald-700 text-xs p-2.5 rounded-xl mb-3 font-medium');
            this.loadProfileDetails();
        } else {
            this.showMessage(result.message || 'Could not save profile.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
        }
    }

    async getAICalorieRecommendation() {
        const btn = document.getElementById('ai-rec-btn');
        const msgBox = document.getElementById('profile-msg');
        const recBox = document.getElementById('ai-rec-box');
        msgBox.classList.add('hidden');

        const dobEU = document.getElementById('profile-dob-input').value.trim();
        const dobISO = dobEU ? DateUtils.euToISO(dobEU) : '';
        if (dobEU && (!dobISO || dobISO > this.app.todayStr)) {
            this.showMessage('Please enter a valid birth date (DD/MM/YYYY) first.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
            return;
        }

        await ApiClient.postJson('/api/profile', {
            height_cm: NumberUtils.normalizeDecimal(document.getElementById('profile-height-input').value),
            birth_date: dobISO || '',
            gender: document.getElementById('profile-gender-input').value,
            activity_level: document.getElementById('profile-activity-input').value,
            daily_goal: parseInt(document.getElementById('profile-goal-input').value) || this.app.dailyGoal
        });
        await this.loadProfileDetails();

        btn.disabled = true;
        btn.innerText = 'Calculating...';

        try {
            const res = await ApiClient.post('/api/ai_calorie_recommendation');
            const data = await res.json();
            btn.disabled = false;
            btn.innerText = '✨ AI Calorie Advice';

            if (data.status === 'succes') {
                this.lastAIRecommendation = data;
                document.getElementById('ai-rec-advice').innerText = data.advice;
                document.getElementById('rec-loss-val').innerText = data.weight_loss_kcal;
                document.getElementById('rec-maint-val').innerText = data.maintenance_kcal;
                document.getElementById('rec-gain-val').innerText = data.muscle_gain_kcal;

                if (data.macros_loss) {
                    document.getElementById('rec-loss-macros').innerText = ProfileManager.formatMacros(data.macros_loss);
                }
                if (data.macros_maint) {
                    document.getElementById('rec-maint-macros').innerText = ProfileManager.formatMacros(data.macros_maint);
                }
                if (data.macros_gain) {
                    document.getElementById('rec-gain-macros').innerText = ProfileManager.formatMacros(data.macros_gain);
                }

                recBox.classList.remove('hidden');
            } else {
                this.showMessage(data.message, 'bg-amber-50 text-amber-800 text-xs p-2.5 rounded-xl mb-3 font-medium');
            }
        } catch (e) {
            btn.disabled = false;
            btn.innerText = '✨ AI Calorie Advice';
            this.showMessage('Error connecting to AI.', 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium');
        }
    }

    static formatMacros(m) {
        return `P:${m.protein}g C:${m.carbs}g F:${m.fat}g`;
    }

    applyRecommendedGoal(type) {
        const rec = this.lastAIRecommendation;
        if (!rec) return;
        let chosen = rec.maintenance_kcal;
        let chosenMacros = rec.macros_maint;
        if (type === 'loss') {
            chosen = rec.weight_loss_kcal;
            chosenMacros = rec.macros_loss;
        } else if (type === 'gain') {
            chosen = rec.muscle_gain_kcal;
            chosenMacros = rec.macros_gain;
        }
        document.getElementById('profile-goal-input').value = chosen;
        if (chosenMacros) {
            this.app.applyMacroTargetsToUI(chosenMacros);
        }
    }
}

// ==================== BODY WEIGHT LOG ====================
class WeightLog {
    constructor(app) {
        this.app = app;
    }

    async loadWeightHistory() {
        const res = await ApiClient.get('/api/weight');
        const entries = await res.json();

        const listEl = document.getElementById('weight-history-list');
        const currentEl = document.getElementById('profile-current-weight');
        const diffEl = document.getElementById('profile-weight-diff');

        if (entries.length === 0) {
            currentEl.innerText = '--';
            diffEl.innerText = '--';
            diffEl.className = 'text-lg font-extrabold text-gray-800 mt-0.5';
            listEl.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">No weight entries yet.</p>';
            return;
        }

        const latest = entries[0].weight_kg;
        const oldest = entries[entries.length - 1].weight_kg;
        currentEl.innerText = latest.toFixed(1);

        if (entries.length > 1) {
            const diff = +(latest - oldest).toFixed(1);
            const sign = diff > 0 ? '+' : '';
            diffEl.innerText = `${sign}${diff}`;
            diffEl.className = `text-lg font-extrabold mt-0.5 ${diff < 0 ? 'text-emerald-600' : (diff > 0 ? 'text-amber-600' : 'text-gray-800')}`;
        } else {
            diffEl.innerText = '0.0';
            diffEl.className = 'text-lg font-extrabold text-gray-800 mt-0.5';
        }

        listEl.innerHTML = entries.map(item => {
            const formattedDate = item.date === this.app.todayStr ? 'Today' : DateUtils.isoToEU(item.date);

            return `
            <div class="flex justify-between items-center bg-gray-50 px-3.5 py-2.5 rounded-xl border border-gray-100">
                <div>
                    <p class="text-sm font-bold text-gray-800">${item.weight_kg.toFixed(1)} kg</p>
                    <p class="text-xs text-gray-400">${formattedDate}</p>
                </div>
                <button onclick="app.weight.deleteWeightEntry(${item.id})" class="text-red-400 hover:text-red-600 text-xs font-bold px-2 py-1">✕</button>
            </div>`;
        }).join('');
    }

    async saveWeightLog(event) {
        event.preventDefault();
        const dateEU = document.getElementById('weight-date-input').value;
        const dateISO = DateUtils.euToISO(dateEU);
        const weightVal = NumberUtils.normalizeDecimal(document.getElementById('weight-kg-input').value);
        const errBox = document.getElementById('weight-error');
        errBox.classList.add('hidden');

        if (!dateISO || dateISO > this.app.todayStr) {
            errBox.innerText = 'Please enter a valid date in DD/MM/YYYY format (not in the future).';
            errBox.classList.remove('hidden');
            return;
        }

        const res = await ApiClient.postJson('/api/weight', { date: dateISO, weight_kg: weightVal });

        const result = await res.json();
        if (result.status === 'succes') {
            document.getElementById('weight-kg-input').value = '';
            if (result.macro_targets) {
                this.app.applyMacroTargetsToUI(result.macro_targets);
            }
            this.loadWeightHistory();
        } else {
            errBox.innerText = result.message || 'Could not save weight.';
            errBox.classList.remove('hidden');
        }
    }

    async deleteWeightEntry(id) {
        const res = await ApiClient.delete(`/api/weight/${id}`);
        const result = await res.json();
        if (result.macro_targets) {
            this.app.applyMacroTargetsToUI(result.macro_targets);
        }
        this.loadWeightHistory();
    }
}
