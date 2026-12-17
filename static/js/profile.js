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
            Odometer.set('goal-display-text', prof.daily_goal);
        }
        if (prof.macro_targets) {
            this.app.applyMacroTargetsToUI(prof.macro_targets);
        }
        if (prof.height_cm) {
            document.getElementById('profile-height-input').value = prof.height_cm;
            Odometer.set('profile-height-badge', prof.height_cm);
        } else {
            Odometer.set('profile-height-badge', '--');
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
            Odometer.set('goal-display-text', this.app.dailyGoal);
            if (result.macro_targets) {
                this.app.applyMacroTargetsToUI(result.macro_targets);
            }
            this.showMessage('Profile, calorie goal & macro targets updated!', 'bg-emerald-50 text-emerald-700 text-xs p-2.5 rounded-xl mb-3 font-medium');
            this.loadProfileDetails();
            if (this.app.views.isDesktop) this.app.meals.loadMeals();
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
                Odometer.set('rec-loss-val', data.weight_loss_kcal);
                Odometer.set('rec-maint-val', data.maintenance_kcal);
                Odometer.set('rec-gain-val', data.muscle_gain_kcal);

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
        this.entries = [];
        this.chartRange = 'week'; // 'week' | 'month' | 'year' | 'all'
        this.periodOffset = 0;    // 0 = perioada curentă, -1 = anterioara, etc.
        this.selectedEntryId = null;
        this.selectedPointIdx = null;
        this.calYear = new Date().getFullYear();
        this.calMonth = new Date().getMonth();

        // The Week / Month / Year / All highlight glides between the tabs
        this.rangePill = new TabPill(document.getElementById('weight-range-tabs'), {
            items: '.weight-range-btn', pillClass: 'bg-white shadow-xs',
            active: 'text-indigo-600', idle: 'text-gray-600 hover:text-indigo-600'
        });
        this.rangePill.select(document.querySelector(`.weight-range-btn[data-range="${this.chartRange}"]`), false);

        document.addEventListener('click', (e) => {
            const calWrap = document.getElementById('weight-date-picker-wrap');
            if (calWrap && !calWrap.contains(e.target)) {
                Motion.closePop(document.getElementById('weight-calendar-popover'));
            }

            const periodWrap = document.getElementById('weight-period-nav-wrap');
            if (periodWrap && !periodWrap.contains(e.target)) {
                this.closePeriodDropdown();
            }
        });
    }

    // ---------- Interactive Weight Calendar ----------
    // `origin` is the input or button that was used: the calendar grows out of it
    openWeightCalendar(origin = null) {
        const pop = document.getElementById('weight-calendar-popover');
        if (!pop) return;

        const currentEU = document.getElementById('weight-date-input')?.value?.trim();
        const currentISO = currentEU ? DateUtils.euToISO(currentEU) : null;
        const refISO = (currentISO && currentISO <= this.app.todayStr) ? currentISO : this.app.todayStr;
        const [y, m] = refISO.split('-').map(Number);
        this.calYear = y;
        this.calMonth = m - 1;

        this.renderWeightCalendar();
        Motion.openPop(pop, origin);
    }

    toggleWeightCalendar(origin = null) {
        const pop = document.getElementById('weight-calendar-popover');
        if (!pop) return;
        if (!Motion.isOpen(pop)) {
            this.openWeightCalendar(origin);
        } else {
            Motion.closePop(pop);
        }
    }

    changeWeightCalMonth(delta) {
        this.calMonth += delta;
        if (this.calMonth < 0) {
            this.calMonth = 11;
            this.calYear -= 1;
        } else if (this.calMonth > 11) {
            this.calMonth = 0;
            this.calYear += 1;
        }
        this.renderWeightCalendar();
    }

    changeWeightCalYear(deltaYears) {
        const now = new Date();
        const nextYear = this.calYear + deltaYears;
        if (nextYear > now.getFullYear()) return;
        this.calYear = nextYear;
        if (this.calYear === now.getFullYear() && this.calMonth > now.getMonth()) {
            this.calMonth = now.getMonth();
        }
        this.renderWeightCalendar();
    }

    selectWeightCalDate(isoDate) {
        if (isoDate > this.app.todayStr) return;
        const input = document.getElementById('weight-date-input');
        if (input) {
            input.value = DateUtils.isoToEU(isoDate);
        }
        Motion.closePop(document.getElementById('weight-calendar-popover'));
    }

    onDateInputTyped(inputEl) {
        DateUtils.autoFormatDateInput(inputEl);
        const iso = DateUtils.euToISO(inputEl.value.trim());
        if (iso && iso <= this.app.todayStr) {
            const [y, m] = iso.split('-').map(Number);
            this.calYear = y;
            this.calMonth = m - 1;
            const pop = document.getElementById('weight-calendar-popover');
            if (pop && Motion.isOpen(pop)) {
                this.renderWeightCalendar();
            }
        }
    }

    renderWeightCalendar() {
        const titleEl = document.getElementById('weight-cal-title');
        const gridEl = document.getElementById('weight-cal-days-grid');
        const nextMonthBtn = document.getElementById('weight-cal-next-month');
        const nextYearBtn = document.getElementById('weight-cal-next-year');
        if (!titleEl || !gridEl) return;

        const now = new Date();
        if (nextMonthBtn) {
            nextMonthBtn.disabled = (this.calYear > now.getFullYear()) ||
                (this.calYear === now.getFullYear() && this.calMonth >= now.getMonth());
        }
        if (nextYearBtn) {
            nextYearBtn.disabled = this.calYear >= now.getFullYear();
        }

        const monthDate = new Date(this.calYear, this.calMonth, 1);
        titleEl.innerText = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        const selectedEU = document.getElementById('weight-date-input')?.value?.trim();
        const selectedISO = selectedEU ? DateUtils.euToISO(selectedEU) : '';
        const loggedSet = new Set(this.entries.map(e => e.date));

        let firstDayWeekday = monthDate.getDay() - 1;
        if (firstDayWeekday < 0) firstDayWeekday = 6;

        const daysInMonth = new Date(this.calYear, this.calMonth + 1, 0).getDate();
        let html = '<div></div>'.repeat(firstDayWeekday);

        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isFuture = iso > this.app.todayStr;
            const isSelected = iso === selectedISO;
            const isToday = iso === this.app.todayStr;
            const hasWeight = loggedSet.has(iso);

            let cls = 'h-8 rounded-lg flex flex-col items-center justify-center font-medium transition ';
            if (isFuture) {
                cls += 'text-gray-300 cursor-not-allowed';
            } else if (isSelected) {
                cls += 'bg-indigo-600 text-white font-bold shadow-xs';
            } else if (isToday) {
                cls += 'bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100';
            } else {
                cls += 'text-gray-700 hover:bg-gray-100';
            }

            const dot = hasWeight
                ? `<span class="w-1 h-1 rounded-full mt-0.5 ${isSelected ? 'bg-white' : 'bg-indigo-500'}"></span>`
                : `<span class="w-1 h-1 mt-0.5"></span>`;

            html += `
                <button type="button" ${isFuture ? 'disabled' : `onclick="app.weight.selectWeightCalDate('${iso}')"`} class="${cls}">
                    <span>${day}</span>
                    ${dot}
                </button>`;
        }

        gridEl.innerHTML = html;
    }

    // ---------- Period Dropdown (Week / Month / Year) ----------
    closePeriodDropdown() {
        Motion.closePop(document.getElementById('weight-period-dropdown'));
        const chev = document.getElementById('weight-period-chevron');
        if (chev) chev.style.transform = 'rotate(0deg)';
    }

    // `origin` is the button that was pressed: the list grows out of it
    togglePeriodDropdown(origin = null) {
        if (this.chartRange === 'all') return;
        const dd = document.getElementById('weight-period-dropdown');
        if (!dd) return;

        if (Motion.isOpen(dd)) {
            this.closePeriodDropdown();
            return;
        }

        this.renderPeriodDropdown();
        Motion.openPop(dd, origin, { scale: 0.9 });
        const chev = document.getElementById('weight-period-chevron');
        if (chev) chev.style.transform = 'rotate(180deg)';

        const activeBtn = dd.querySelector('[data-period-selected="true"]');
        if (activeBtn) {
            activeBtn.scrollIntoView({ block: 'nearest' });
        }
    }

    selectChartPeriodOffset(offset) {
        if (offset > 0) offset = 0;
        this.periodOffset = offset;
        this.closePeriodDropdown();
        this.renderWeightChart(this.entries);
    }

    renderPeriodDropdown() {
        const dd = document.getElementById('weight-period-dropdown');
        if (!dd) return;

        const sortedAll = [...this.entries].sort((a, b) => a.date.localeCompare(b.date));
        const todayDate = this.parseLocalNoon(this.app.todayStr);
        const options = [];

        if (this.chartRange === 'week') {
            const curMon = this.getMondayOfWeek(todayDate);
            let minOffset = -52; // Cel puțin ultimele 52 de săptămâni
            if (sortedAll.length > 0) {
                const earliestMon = this.getMondayOfWeek(this.parseLocalNoon(sortedAll[0].date));
                const earliestOff = Math.round((earliestMon - curMon) / (7 * 24 * 60 * 60 * 1000));
                minOffset = Math.min(minOffset, earliestOff);
            }

            for (let off = 0; off >= minOffset; off--) {
                const wStart = new Date(curMon.getFullYear(), curMon.getMonth(), curMon.getDate() + off * 7, 12, 0, 0);
                const wEnd = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + 6, 12, 0, 0);
                const sISO = this.toISODate(wStart);
                const eISO = this.toISODate(wEnd);
                const inRange = sortedAll.filter(w => w.date >= sISO && w.date <= eISO);

                options.push({
                    offset: off,
                    label: this.formatWeekRangeLabel(wStart, wEnd),
                    isCurrent: off === 0,
                    count: inRange.length,
                    avg: inRange.length > 0
                        ? (inRange.reduce((s, x) => s + x.weight_kg, 0) / inRange.length).toFixed(1)
                        : null
                });
            }
        } else if (this.chartRange === 'month') {
            let minOffset = -24; // Cel puțin ultimele 24 de luni
            if (sortedAll.length > 0) {
                const earliest = this.parseLocalNoon(sortedAll[0].date);
                const earliestOff = (earliest.getFullYear() - todayDate.getFullYear()) * 12 +
                    (earliest.getMonth() - todayDate.getMonth());
                minOffset = Math.min(minOffset, earliestOff);
            }

            for (let off = 0; off >= minOffset; off--) {
                const mStart = new Date(todayDate.getFullYear(), todayDate.getMonth() + off, 1, 12, 0, 0);
                const mEnd = new Date(todayDate.getFullYear(), todayDate.getMonth() + off + 1, 0, 12, 0, 0);
                const sISO = this.toISODate(mStart);
                const eISO = this.toISODate(mEnd);
                const inRange = sortedAll.filter(w => w.date >= sISO && w.date <= eISO);

                options.push({
                    offset: off,
                    label: mStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
                    isCurrent: off === 0,
                    count: inRange.length,
                    avg: inRange.length > 0
                        ? (inRange.reduce((s, x) => s + x.weight_kg, 0) / inRange.length).toFixed(1)
                        : null
                });
            }
        } else if (this.chartRange === 'year') {
            let minOffset = -5; // Cel puțin ultimii 5 ani
            if (sortedAll.length > 0) {
                const earliestYear = this.parseLocalNoon(sortedAll[0].date).getFullYear();
                const earliestOff = earliestYear - todayDate.getFullYear();
                minOffset = Math.min(minOffset, earliestOff);
            }

            for (let off = 0; off >= minOffset; off--) {
                const yr = todayDate.getFullYear() + off;
                const sISO = `${yr}-01-01`;
                const eISO = `${yr}-12-31`;
                const inRange = sortedAll.filter(w => w.date >= sISO && w.date <= eISO);

                options.push({
                    offset: off,
                    label: `${yr}`,
                    isCurrent: off === 0,
                    count: inRange.length,
                    avg: inRange.length > 0
                        ? (inRange.reduce((s, x) => s + x.weight_kg, 0) / inRange.length).toFixed(1)
                        : null
                });
            }
        }

        dd.innerHTML = options.map(opt => {
            const selected = opt.offset === this.periodOffset;
            const currentTag = opt.isCurrent
                ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-gray-100 text-gray-500 ml-1.5">Current</span>`
                : '';
            const rightInfo = opt.count > 0
                ? `<span class="text-[11px] font-semibold ${selected ? 'text-indigo-600' : 'text-gray-400'}">${opt.avg} kg (${opt.count})</span>`
                : `<span class="text-[10px] text-gray-300">—</span>`;

            return `
                <button type="button"
                    data-period-selected="${selected}"
                    onclick="app.weight.selectChartPeriodOffset(${opt.offset})"
                    class="w-full px-3.5 py-2.5 text-left flex items-center justify-between transition ${selected ? 'bg-indigo-50/70' : 'hover:bg-gray-50'}">
                    <div class="flex items-center min-w-0 pr-2">
                        <span class="w-1.5 h-1.5 rounded-full mr-2 shrink-0 ${opt.count > 0 ? 'bg-indigo-500' : 'bg-transparent'}"></span>
                        <span class="text-xs font-bold truncate ${selected ? 'text-indigo-600' : 'text-gray-700'}">${opt.label}</span>
                        ${currentTag}
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        ${rightInfo}
                        ${selected ? '<span class="text-xs font-extrabold text-indigo-600">✓</span>' : ''}
                    </div>
                </button>
            `;
        }).join('');
    }

    // ---------- Load / Save / Delete ----------
    async loadWeightHistory() {
        const res = await ApiClient.get('/api/weight');
        const entries = await res.json();
        this.entries = entries;

        this.renderWeightChart(entries);

        const currentEl = document.getElementById('profile-current-weight');
        const diffEl = document.getElementById('profile-weight-diff');

        if (entries.length === 0) {
            Odometer.set(currentEl, '--');
            Odometer.set(diffEl, '--');
            diffEl.className = 'text-lg font-extrabold text-gray-800 mt-0.5';
            return;
        }

        const latest = entries[0].weight_kg;
        const oldest = entries[entries.length - 1].weight_kg;
        Odometer.set(currentEl, latest.toFixed(1));

        if (entries.length > 1) {
            const diff = +(latest - oldest).toFixed(1);
            const sign = diff > 0 ? '+' : '';
            Odometer.set(diffEl, `${sign}${diff}`);
            diffEl.className = `text-lg font-extrabold mt-0.5 ${diff < 0 ? 'text-emerald-600' : (diff > 0 ? 'text-amber-600' : 'text-gray-800')}`;
        } else {
            Odometer.set(diffEl, '0.0');
            diffEl.className = 'text-lg font-extrabold text-gray-800 mt-0.5';
        }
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
            Motion.closePop(document.getElementById('weight-calendar-popover'));
            this.jumpPeriodToDate(dateISO);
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

    async deleteSelectedChartPoint() {
        if (!this.selectedEntryId) return;
        const idToDelete = this.selectedEntryId;
        this.selectedEntryId = null;
        this.selectedPointIdx = null;
        await this.deleteWeightEntry(idToDelete);
    }

    // ---------- Calendar-Aligned Timeframes (Week / Month / Year / All) ----------
    setChartRange(range) {
        this.chartRange = range;
        this.periodOffset = 0;
        this.closePeriodDropdown();
        this.renderWeightChart(this.entries);
    }

    shiftChartPeriod(delta) {
        if (this.chartRange === 'all') return;
        const nextOffset = this.periodOffset + delta;
        if (nextOffset > 0) return;
        this.periodOffset = nextOffset;
        this.closePeriodDropdown();
        this.renderWeightChart(this.entries);
    }

    jumpPeriodToDate(isoDate) {
        const today = this.parseLocalNoon(this.app.todayStr);
        const target = this.parseLocalNoon(isoDate);

        if (this.chartRange === 'week') {
            const curMon = this.getMondayOfWeek(today);
            const tarMon = this.getMondayOfWeek(target);
            this.periodOffset = Math.round((tarMon - curMon) / (7 * 24 * 60 * 60 * 1000));
        } else if (this.chartRange === 'month') {
            this.periodOffset = (target.getFullYear() - today.getFullYear()) * 12 +
                (target.getMonth() - today.getMonth());
        } else if (this.chartRange === 'year') {
            this.periodOffset = target.getFullYear() - today.getFullYear();
        } else {
            this.periodOffset = 0;
        }
        if (this.periodOffset > 0) this.periodOffset = 0;
    }

    getMondayOfWeek(dateObj) {
        const day = dateObj.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + diff, 12, 0, 0);
    }

    parseLocalNoon(isoDate) {
        const [y, m, d] = isoDate.split('-').map(Number);
        return new Date(y, m - 1, d, 12, 0, 0);
    }

    toISODate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    bucketByMonth(items) {
        const groups = new Map();
        items.forEach(item => {
            const ym = item.date.slice(0, 7);
            if (!groups.has(ym)) groups.set(ym, []);
            groups.get(ym).push(item);
        });

        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return Array.from(groups.entries()).map(([ym, list]) => {
            const avg = list.reduce((s, x) => s + x.weight_kg, 0) / list.length;
            const rep = list[Math.floor(list.length / 2)];
            const [y, m] = ym.split('-');
            const isSingle = list.length === 1;
            const label = isSingle
                ? this.formatChartDate(rep.date, true)
                : `${months[parseInt(m, 10) - 1]} ${y} (avg)`;
            return {
                id: isSingle ? rep.id : null,
                date: rep.date,
                weight_kg: +avg.toFixed(1),
                displayLabel: label
            };
        });
    }

    formatWeekRangeLabel(startDate, endDate) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const d1 = startDate.getDate();
        const d2 = endDate.getDate();
        const m1 = months[startDate.getMonth()];
        const m2 = months[endDate.getMonth()];
        const y1 = startDate.getFullYear();
        const y2 = endDate.getFullYear();

        if (y1 !== y2) return `${d1} ${m1} ${y1} – ${d2} ${m2} ${y2}`;
        if (m1 !== m2) return `${d1} ${m1} – ${d2} ${m2} ${y2}`;
        return `${d1} – ${d2} ${m2} ${y2}`;
    }

    renderWeightChart(weights) {
        const container = document.getElementById('weight-chart-container');
        const wrap = document.getElementById('weight-chart-svg-wrap');
        const topLabelEl = document.getElementById('weight-chart-top-label');
        const valEl = document.getElementById('weight-chart-active-val');
        const dateEl = document.getElementById('weight-chart-active-date');
        const rangeEl = document.getElementById('weight-chart-range');
        const periodLabelEl = document.getElementById('weight-chart-period-label');
        const periodNavWrap = document.getElementById('weight-period-nav-wrap');
        const prevBtn = document.getElementById('weight-period-prev');
        const nextBtn = document.getElementById('weight-period-next');
        const delBtn = document.getElementById('weight-chart-delete-btn');

        if (!container || !wrap) return;

        if (!weights || weights.length === 0) {
            container.classList.add('hidden');
            return;
        }

        container.classList.remove('hidden');
        this.selectedPointIdx = null;
        this.selectedEntryId = null;

        const sortedAll = [...weights].sort((a, b) => a.date.localeCompare(b.date));
        const todayDate = this.parseLocalNoon(this.app.todayStr);

        this.rangePill.select(document.querySelector(`.weight-range-btn[data-range="${this.chartRange}"]`));

        let startDate;
        let endDate;
        let rawInPeriod = [];
        let filtered = [];
        let showYearInLabels = false;

        if (this.chartRange === 'week') {
            periodNavWrap?.classList.remove('hidden');
            const curMon = this.getMondayOfWeek(todayDate);
            startDate = new Date(curMon.getFullYear(), curMon.getMonth(), curMon.getDate() + this.periodOffset * 7, 12, 0, 0);
            endDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + 6, 12, 0, 0);

            periodLabelEl.textContent = this.formatWeekRangeLabel(startDate, endDate);
            const startISO = this.toISODate(startDate);
            const endISO = this.toISODate(endDate);
            rawInPeriod = sortedAll.filter(w => w.date >= startISO && w.date <= endISO);
            filtered = rawInPeriod;
        } else if (this.chartRange === 'month') {
            periodNavWrap?.classList.remove('hidden');
            startDate = new Date(todayDate.getFullYear(), todayDate.getMonth() + this.periodOffset, 1, 12, 0, 0);
            endDate = new Date(todayDate.getFullYear(), todayDate.getMonth() + this.periodOffset + 1, 0, 12, 0, 0);

            periodLabelEl.textContent = startDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            const startISO = this.toISODate(startDate);
            const endISO = this.toISODate(endDate);
            rawInPeriod = sortedAll.filter(w => w.date >= startISO && w.date <= endISO);
            filtered = rawInPeriod;
        } else if (this.chartRange === 'year') {
            periodNavWrap?.classList.remove('hidden');
            showYearInLabels = true;
            const targetYear = todayDate.getFullYear() + this.periodOffset;
            startDate = new Date(targetYear, 0, 1, 12, 0, 0);
            endDate = new Date(targetYear, 11, 31, 12, 0, 0);

            periodLabelEl.textContent = `${targetYear}`;
            const startISO = this.toISODate(startDate);
            const endISO = this.toISODate(endDate);
            rawInPeriod = sortedAll.filter(w => w.date >= startISO && w.date <= endISO);
            filtered = rawInPeriod.length > 24 ? this.bucketByMonth(rawInPeriod) : rawInPeriod;
        } else {
            periodNavWrap?.classList.add('hidden');
            this.closePeriodDropdown();
            startDate = this.parseLocalNoon(sortedAll[0].date);
            endDate = this.parseLocalNoon(sortedAll[sortedAll.length - 1].date);
            const spanDays = (endDate - startDate) / (1000 * 60 * 60 * 24);
            showYearInLabels = spanDays > 180;
            rawInPeriod = sortedAll;
            filtered = sortedAll.length > 36 ? this.bucketByMonth(sortedAll) : sortedAll;
        }

        if (nextBtn) nextBtn.disabled = this.periodOffset >= 0;
        if (prevBtn) prevBtn.disabled = false;

        const W = 360;
        const H = 165;
        const margin = { top: 14, right: 38, bottom: 24, left: 10 };
        const plotW = W - margin.left - margin.right;
        const plotH = H - margin.top - margin.bottom;

        const xLabelsHtml = this.buildCalendarXLabels(startDate, endDate, margin, plotW, H, showYearInLabels);

        if (filtered.length === 0) {
            delBtn?.classList.add('hidden');
            if (topLabelEl) topLabelEl.textContent = 'Average';
            Odometer.set(valEl, '-- kg');
            dateEl.textContent = 'No entries';
            rangeEl.textContent = '';
            wrap.innerHTML = `
                <svg viewBox="0 0 ${W} ${H}" class="w-full h-full text-gray-500 overflow-visible">
                    <line x1="${margin.left}" y1="${margin.top + plotH / 2}" x2="${W - margin.right}" y2="${margin.top + plotH / 2}"
                          stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 3" stroke-width="1" />
                    ${xLabelsHtml}
                    <text x="${margin.left + plotW / 2}" y="${margin.top + plotH / 2 - 8}" text-anchor="middle"
                          fill="currentColor" fill-opacity="0.55" font-size="11" font-weight="600">
                        No weight logged in this period
                    </text>
                </svg>
            `;
            return;
        }

        const periodAvg = rawInPeriod.reduce((sum, item) => sum + item.weight_kg, 0) / rawInPeriod.length;
        const countLabel = `${rawInPeriod.length} ${rawInPeriod.length === 1 ? 'entry' : 'entries'}`;

        const values = filtered.map(w => w.weight_kg);
        const minVal = Math.min(...values);
        const maxVal = Math.max(...values);

        const rawSpan = maxVal - minVal;
        const pad = rawSpan < 1 ? 1.0 : rawSpan * 0.2;
        const yMin = Math.floor((minVal - pad) * 10) / 10;
        const yMax = Math.ceil((maxVal + pad) * 10) / 10;
        const ySpan = Math.max(0.5, yMax - yMin);

        if (filtered.length > 1) {
            const delta = +(filtered[filtered.length - 1].weight_kg - filtered[0].weight_kg).toFixed(1);
            const sign = delta > 0 ? '+' : '';
            rangeEl.textContent = `${minVal.toFixed(1)}–${maxVal.toFixed(1)} kg (${sign}${delta})`;
        } else {
            rangeEl.textContent = `${minVal.toFixed(1)} kg`;
        }

        const startMs = startDate.getTime();
        const endMs = endDate.getTime();
        const timeSpan = endMs - startMs;

        const points = filtered.map(item => {
            const itemMs = this.parseLocalNoon(item.date).getTime();
            const ratio = timeSpan <= 0 ? 0.5 : Math.min(1, Math.max(0, (itemMs - startMs) / timeSpan));
            const x = margin.left + ratio * plotW;
            const y = margin.top + plotH - ((item.weight_kg - yMin) / ySpan) * plotH;
            return { x, y, ...item };
        });

        const linePath = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');

        const areaPath = points.length > 1
            ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(margin.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(margin.top + plotH).toFixed(1)} Z`
            : '';

        const yTicks = [yMax, (yMax + yMin) / 2, yMin];
        const gridHtml = yTicks.map(tick => {
            const ty = margin.top + plotH - ((tick - yMin) / ySpan) * plotH;
            return `
                <line x1="${margin.left}" y1="${ty.toFixed(1)}" x2="${W - margin.right}" y2="${ty.toFixed(1)}"
                      stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3" stroke-width="1" />
                <text x="${W - margin.right + 6}" y="${(ty + 3.5).toFixed(1)}"
                      fill="currentColor" fill-opacity="0.45" font-size="10" font-weight="600">
                    ${tick.toFixed(1)}
                </text>
            `;
        }).join('');

        const isDark = document.body.classList.contains('dark-mode');
        const dotBg = isDark ? '#1e293b' : '#ffffff';

        const pointsHtml = points.map((p, idx) => `
            <g class="weight-point-group cursor-pointer" data-idx="${idx}">
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="15" fill="transparent" />
                <circle class="weight-dot transition-all duration-150"
                        cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}"
                        r="4"
                        fill="${dotBg}"
                        stroke="var(--accent, #4f46e5)"
                        stroke-width="2.5" />
            </g>
        `).join('');

        wrap.innerHTML = `
            <svg viewBox="0 0 ${W} ${H}" class="w-full h-full text-gray-700 overflow-visible">
                <defs>
                    <linearGradient id="appleHealthWeightGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="var(--accent, #4f46e5)" stop-opacity="0.28" />
                        <stop offset="100%" stop-color="var(--accent, #4f46e5)" stop-opacity="0.0" />
                    </linearGradient>
                </defs>

                ${gridHtml}
                ${xLabelsHtml}

                ${areaPath ? `<path d="${areaPath}" fill="url(#appleHealthWeightGrad)" />` : ''}

                ${points.length > 1 ? `
                    <path d="${linePath}" fill="none" stroke="var(--accent, #4f46e5)"
                          stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" />
                ` : ''}

                <line id="weight-scrub-line" x1="0" y1="${margin.top}" x2="0" y2="${margin.top + plotH}"
                      stroke="var(--accent, #4f46e5)" stroke-width="1.2" stroke-dasharray="2 2" opacity="0" />

                ${pointsHtml}
            </svg>
        `;

        const svgEl = wrap.querySelector('svg');
        const scrubLine = wrap.querySelector('#weight-scrub-line');
        const dots = wrap.querySelectorAll('.weight-dot');

        const showPeriodAverage = () => {
            this.selectedPointIdx = null;
            this.selectedEntryId = null;
            if (topLabelEl) topLabelEl.textContent = 'Average';
            Odometer.set(valEl, `${periodAvg.toFixed(1)} kg`);
            dateEl.textContent = countLabel;
            delBtn?.classList.add('hidden');
            if (scrubLine) scrubLine.setAttribute('opacity', '0');
            dots.forEach(d => {
                d.setAttribute('r', '4');
                d.setAttribute('fill', dotBg);
            });
        };

        showPeriodAverage();

        svgEl?.addEventListener('click', () => {
            if (this.selectedPointIdx !== null) {
                showPeriodAverage();
            }
        });

        wrap.querySelectorAll('.weight-point-group').forEach(group => {
            group.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = Number(group.dataset.idx);

                if (this.selectedPointIdx === idx) {
                    showPeriodAverage();
                    return;
                }

                this.selectedPointIdx = idx;
                const pt = points[idx];
                if (topLabelEl) topLabelEl.textContent = 'Selected';
                Odometer.set(valEl, `${pt.weight_kg.toFixed(1)} kg`);
                dateEl.textContent = pt.displayLabel || this.formatChartDate(pt.date, showYearInLabels);
                this.selectedEntryId = pt.id || null;
                if (delBtn) delBtn.classList.toggle('hidden', !this.selectedEntryId);

                if (scrubLine) {
                    scrubLine.setAttribute('x1', pt.x.toFixed(1));
                    scrubLine.setAttribute('x2', pt.x.toFixed(1));
                    scrubLine.setAttribute('opacity', '0.6');
                }

                dots.forEach((d, i) => {
                    const active = i === idx;
                    d.setAttribute('r', active ? '5.5' : '4');
                    d.setAttribute('fill', active ? 'var(--accent, #4f46e5)' : dotBg);
                });
            });
        });
    }

    buildCalendarXLabels(startDate, endDate, margin, plotW, H, showYearInLabels) {
        let ticks = [];

        if (this.chartRange === 'week') {
            const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            for (let i = 0; i < 7; i++) {
                const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i, 12, 0, 0);
                const x = margin.left + (i / 6) * plotW;
                const anchor = i === 0 ? 'start' : i === 6 ? 'end' : 'middle';
                ticks.push({ x, label: `${dayNames[i]} ${d.getDate()}`, anchor });
            }
        } else if (this.chartRange === 'month') {
            const totalDays = endDate.getDate();
            const sampleDays = [1, 8, 15, 22, totalDays];
            sampleDays.forEach((dayNum, idx) => {
                const x = margin.left + ((dayNum - 1) / Math.max(1, totalDays - 1)) * plotW;
                const anchor = idx === 0 ? 'start' : idx === sampleDays.length - 1 ? 'end' : 'middle';
                ticks.push({ x, label: `${dayNum}`, anchor });
            });
        } else if (this.chartRange === 'year') {
            const initials = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
            for (let m = 0; m < 12; m++) {
                const x = margin.left + ((m + 0.5) / 12) * plotW;
                ticks.push({ x, label: initials[m], anchor: 'middle' });
            }
        } else {
            const startMs = startDate.getTime();
            const endMs = endDate.getTime();
            const span = endMs - startMs;
            if (span <= 0) {
                ticks.push({ x: margin.left + plotW / 2, label: this.formatChartDate(this.toISODate(startDate), true), anchor: 'middle' });
            } else {
                const count = 4;
                for (let i = 0; i < count; i++) {
                    const frac = i / (count - 1);
                    const dt = new Date(startMs + frac * span);
                    const anchor = i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle';
                    ticks.push({ x: margin.left + frac * plotW, label: this.formatChartDate(this.toISODate(dt), showYearInLabels), anchor });
                }
            }
        }

        return ticks.map(t => `
            <text x="${t.x.toFixed(1)}" y="${H - 4}" text-anchor="${t.anchor}"
                  fill="currentColor" fill-opacity="0.45" font-size="9.5" font-weight="600">
                ${t.label}
            </text>
        `).join('');
    }

    formatChartDate(isoDate, includeYear = false) {
        const parts = isoDate.split('-');
        if (parts.length !== 3) return isoDate;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const mIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const yearShort = `'${parts[0].slice(2)}`;
        return includeYear
            ? `${day} ${months[mIdx] || parts[1]} ${yearShort}`
            : `${day} ${months[mIdx] || parts[1]}`;
    }
}