// ==================== CALENDAR & DATE LOGIC ====================
class DateNavigator {
    constructor(app) {
        this.app = app;
        this.selectedDate = app.todayStr;
        this.calendarViewYear = new Date().getFullYear();
        this.calendarViewMonth = new Date().getMonth();
        this.foodDates = new Set();
        this.workoutDates = new Set();
    }

    // Close the calendar when clicking anywhere outside the date bar
    registerOutsideClickHandler() {
        document.addEventListener('click', (e) => {
            const dateNav = document.getElementById('date-nav-container');
            if (dateNav && !dateNav.contains(e.target)) {
                Motion.closePop(document.getElementById('calendar-popover'));
            }
        });
    }

    async fetchLoggedDates() {
        try {
            const res = await ApiClient.get('/api/logged_dates');
            const dates = await res.json();
            this.foodDates = new Set(dates.food);
            this.workoutDates = new Set(dates.workouts);
        } catch (e) {
            console.error("Failed to fetch logged dates", e);
        }
    }

    updateDateUI() {
        const todayStr = this.app.todayStr;
        const yesterdayStr = DateUtils.getLocalISODate(-1);
        const labelEl = document.getElementById('date-display-label');
        const summaryHeading = document.getElementById('summary-heading');
        const listHeading = document.getElementById('list-heading');
        const nextBtn = document.getElementById('next-day-btn');

        nextBtn.disabled = (this.selectedDate >= todayStr);

        const [y, m, d] = this.selectedDate.split('-').map(Number);
        this.calendarViewYear = y;
        this.calendarViewMonth = m - 1;

        if (this.selectedDate === todayStr) {
            labelEl.innerText = 'Today';
            summaryHeading.innerText = "Today's Progress";
            listHeading.innerText = 'Consumed Today';
        } else if (this.selectedDate === yesterdayStr) {
            labelEl.innerText = 'Yesterday';
            summaryHeading.innerText = "Yesterday's Progress";
            listHeading.innerText = 'Consumed Yesterday';
        } else {
            const euFormatted = DateUtils.isoToEU(this.selectedDate);
            labelEl.innerText = euFormatted;
            summaryHeading.innerText = `${euFormatted} Progress`;
            listHeading.innerText = `Consumed on ${euFormatted}`;
        }
    }

    // `origin` is the date button that was pressed: the calendar grows out of it
    async toggleCalendar(origin = null) {
        const pop = document.getElementById('calendar-popover');
        if (!Motion.isOpen(pop)) {
            await this.fetchLoggedDates();
            this.renderCalendar();
            Motion.openPop(pop, origin);
        } else {
            Motion.closePop(pop);
        }
    }

    changeCalendarMonth(delta) {
        this.calendarViewMonth += delta;
        if (this.calendarViewMonth < 0) {
            this.calendarViewMonth = 11;
            this.calendarViewYear -= 1;
        } else if (this.calendarViewMonth > 11) {
            this.calendarViewMonth = 0;
            this.calendarViewYear += 1;
        }
        this.renderCalendar();
    }

    renderCalendar() {
        const todayStr = this.app.todayStr;
        const titleEl = document.getElementById('calendar-month-title');
        const gridEl = document.getElementById('calendar-days-grid');
        const nextMonthBtn = document.getElementById('cal-next-month-btn');

        const now = new Date();
        const isCurrentOrFutureMonth = (this.calendarViewYear > now.getFullYear()) ||
            (this.calendarViewYear === now.getFullYear() && this.calendarViewMonth >= now.getMonth());
        nextMonthBtn.disabled = isCurrentOrFutureMonth;

        const monthDate = new Date(this.calendarViewYear, this.calendarViewMonth, 1);
        titleEl.innerText = monthDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

        let firstDayWeekday = monthDate.getDay() - 1;
        if (firstDayWeekday < 0) firstDayWeekday = 6;

        const daysInMonth = new Date(this.calendarViewYear, this.calendarViewMonth + 1, 0).getDate();
        let cellsHtml = '';

        for (let i = 0; i < firstDayWeekday; i++) {
            cellsHtml += `<div></div>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const mStr = String(this.calendarViewMonth + 1).padStart(2, '0');
            const dStr = String(day).padStart(2, '0');
            const isoDate = `${this.calendarViewYear}-${mStr}-${dStr}`;

            const isFuture = isoDate > todayStr;
            const isSelected = isoDate === this.selectedDate;
            const isToday = isoDate === todayStr;
            const hasFood = this.foodDates.has(isoDate);
            const hasWorkout = this.workoutDates.has(isoDate);

            let btnClasses = 'relative h-9 rounded-xl flex flex-col items-center justify-center font-medium transition ';
            if (isFuture) {
                btnClasses += 'text-gray-300 cursor-not-allowed';
            } else if (isSelected) {
                btnClasses += 'bg-indigo-600 text-white font-bold shadow-xs';
            } else if (isToday) {
                btnClasses += 'bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100';
            } else {
                btnClasses += 'text-gray-700 hover:bg-gray-100';
            }

            // Up to two dots: indigo for food, orange for workouts (white on the selected day)
            const foodDot = hasFood
                ? `<span class="w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-indigo-500'}"></span>`
                : `<span class="w-1 h-1"></span>`;
            const workoutDot = hasWorkout
                ? `<span class="w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-orange-500'}"></span>`
                : `<span class="w-1 h-1"></span>`;
            const dotHtml = `<span class="flex items-center gap-0.5 h-1 mt-0.5">${foodDot}${workoutDot}</span>`;

            cellsHtml += `
                <button type="button" ${isFuture ? 'disabled' : `onclick="app.dates.selectCalendarDate('${isoDate}')"`} class="${btnClasses}">
                    <span>${day}</span>
                    ${dotHtml}
                </button>`;
        }

        gridEl.innerHTML = cellsHtml;
    }

    refreshActiveDateViews() {
        this.updateDateUI();
        const views = this.app.views;
        const tab = views.currentActiveTab;
        const showAll = views.isDesktop;

        if (showAll || tab === 'friends') {
            this.app.friends.loadFriendsList();
            if (this.app.friends.selectedFriendUsername) {
                this.app.friends.viewFriendProgress(this.app.friends.selectedFriendUsername);
            }
        }
        if (showAll || tab === 'workouts') {
            this.app.workouts.loadWorkouts();
            this.app.workouts.loadLastTime();
        }
        if (showAll || (tab !== 'friends' && tab !== 'workouts')) {
            this.app.meals.loadMeals();
        }
        if (showAll) {
            document.getElementById('weight-date-input').value = DateUtils.isoToEU(this.selectedDate);
        }
    }

    selectCalendarDate(isoDate) {
        if (isoDate > this.app.todayStr) return;
        this.selectedDate = isoDate;
        Motion.closePop(document.getElementById('calendar-popover'));
        this.refreshActiveDateViews();
    }

    jumpToToday() {
        this.selectCalendarDate(this.app.todayStr);
    }

    changeDate(deltaDays) {
        const [y, m, d] = this.selectedDate.split('-').map(Number);
        const current = new Date(y, m - 1, d);
        current.setDate(current.getDate() + deltaDays);

        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, '0');
        const day = String(current.getDate()).padStart(2, '0');
        const nextStr = `${year}-${month}-${day}`;

        if (nextStr > this.app.todayStr) return;
        this.selectedDate = nextStr;
        Motion.closePop(document.getElementById('calendar-popover'));
        this.refreshActiveDateViews();
    }
}
