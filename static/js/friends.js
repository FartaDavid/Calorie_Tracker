// ==================== FRIENDS LOGIC ====================
class FriendsManager {
    constructor(app) {
        this.app = app;
        this.friendMsgTimeout = null;
        this.selectedFriendUsername = null;
    }

    async loadFriendsList() {
        const res = await ApiClient.get(`/api/friends?date=${encodeURIComponent(this.app.dates.selectedDate)}`);
        if (!res.ok) return;
        const data = await res.json();

        // A row that is folding away finishes before the lists are redrawn
        await Motion.settled();

        const dot = document.getElementById('friends-incoming-dot');
        if (data.incoming && data.incoming.length > 0) {
            dot.classList.remove('hidden');
        } else {
            dot.classList.add('hidden');
        }

        const incomingCard = document.getElementById('incoming-friends-card');
        const incomingList = document.getElementById('incoming-friends-list');
        if (data.incoming && data.incoming.length > 0) {
            incomingCard.classList.remove('hidden');
            incomingList.innerHTML = data.incoming.map(uname => `
                <div class="flex items-center justify-between bg-indigo-50/60 px-3.5 py-2.5 rounded-xl border border-indigo-100">
                    <div class="flex items-center space-x-2.5">
                        <div class="w-8 h-8 rounded-full bg-indigo-200 text-indigo-800 font-bold text-xs flex items-center justify-center uppercase">
                            ${uname[0]}
                        </div>
                        <span class="text-sm font-bold text-gray-800 capitalize">${uname}</span>
                    </div>
                    <button type="button" onclick="app.friends.quickAddBack('${uname}')"
                        class="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 rounded-lg transition">
                        Add Back
                    </button>
                </div>
            `).join('');
        } else {
            incomingCard.classList.add('hidden');
        }

        const mutualList = document.getElementById('mutual-friends-list');
        if (!data.mutual || data.mutual.length === 0) {
            mutualList.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">No mutual friends yet. Add someone by username above!</p>';
        } else {
            mutualList.innerHTML = data.mutual.map(f => {
                const isSelected = this.selectedFriendUsername === f.username;
                const content = `
                    <div onclick="app.friends.viewFriendProgress('${f.username}')" class="flex items-center space-x-3 flex-1 min-w-0">
                        <div class="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-extrabold text-sm flex items-center justify-center uppercase shrink-0">
                            ${f.username[0]}
                        </div>
                        <div class="min-w-0">
                            <p class="text-sm font-bold text-gray-800 capitalize truncate">${f.username}</p>
                            <p class="text-xs text-indigo-600 font-semibold"><span data-odo="${f.calories}" data-odo-key="friend-${f.username}">${f.calories}</span> / ${f.daily_goal} kcal</p>
                        </div>
                    </div>
                    <button type="button" onclick="app.friends.removeFriend('${f.username}')" title="Hold to remove friend" aria-label="Remove friend (hold)"
                        data-hold data-hold-style="ring" data-hold-ms="800" data-hold-hint="Hold to remove"
                        class="w-8 h-8 flex items-center justify-center rounded-full text-red-400 hover:text-red-600 text-xs font-bold shrink-0">
                        ✕
                    </button>`;
                return SwipeRows.row({
                    attrs: `data-friend-row="${f.username}"`,
                    contentClass: `flex items-center justify-between p-3 rounded-xl border transition cursor-pointer hover:border-indigo-200 ${isSelected ? 'bg-indigo-50/70 border-indigo-300' : 'bg-gray-50 border-gray-100'}`,
                    content,
                    actions: [{ icon: 'trash', label: 'Hold', title: 'Hold to remove friend', hold: true, hint: 'Hold to remove', onclick: `app.friends.removeFriend('${f.username}')` }]
                });
            }).join('');
            Odometer.hydrate(mutualList);
        }

        const outgoingCard = document.getElementById('outgoing-friends-card');
        const outgoingList = document.getElementById('outgoing-friends-list');
        if (data.outgoing && data.outgoing.length > 0) {
            outgoingCard.classList.remove('hidden');
            outgoingList.innerHTML = data.outgoing.map(uname => SwipeRows.row({
                attrs: `data-friend-row="${uname}"`,
                contentClass: 'flex items-center justify-between bg-gray-50 px-3.5 py-2 rounded-xl border border-gray-100',
                content: `
                    <span class="text-xs font-semibold text-gray-700 capitalize">${uname}</span>
                    <div class="flex items-center space-x-2">
                        <span class="text-[10px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full font-semibold">Pending</span>
                        <button type="button" onclick="app.friends.removeFriend('${uname}')" title="Hold to cancel request" aria-label="Cancel request (hold)"
                            data-hold data-hold-style="ring" data-hold-ms="700" data-hold-hint="Hold to cancel"
                            class="w-7 h-7 flex items-center justify-center rounded-full text-gray-400 hover:text-red-500 text-xs font-bold">✕</button>
                    </div>`,
                actions: [{ icon: 'trash', label: 'Hold', title: 'Hold to cancel request', hold: true, hint: 'Hold to cancel', onclick: `app.friends.removeFriend('${uname}')` }]
            })).join('');
        } else {
            outgoingCard.classList.add('hidden');
        }
    }

    async submitAddFriend(event) {
        event.preventDefault();
        const inputEl = document.getElementById('friend-username-input');
        const uname = inputEl.value.trim();
        if (!uname) return;

        await this.sendFriendRequest(uname);
        inputEl.value = '';
    }

    async quickAddBack(uname) {
        await this.sendFriendRequest(uname);
    }

    async sendFriendRequest(uname) {
        const msgBox = document.getElementById('friend-msg');
        clearTimeout(this.friendMsgTimeout);
        msgBox.classList.add('hidden');

        const res = await ApiClient.postJson('/api/friends/add', { username: uname });
        const result = await res.json();

        if (result.status === 'succes') {
            msgBox.innerText = result.message;
            msgBox.className = 'bg-emerald-50 text-emerald-700 text-xs p-2.5 rounded-xl mb-3 font-medium';
            msgBox.classList.remove('hidden');
            this.friendMsgTimeout = setTimeout(() => {
                msgBox.classList.add('hidden');
            }, 3500);

            await this.loadFriendsList();
            if (result.mutual) {
                this.viewFriendProgress(uname.toLowerCase());
            }
        } else {
            msgBox.innerText = result.message || 'Could not add friend.';
            msgBox.className = 'bg-red-50 text-red-600 text-xs p-2.5 rounded-xl mb-3 font-medium';
            msgBox.classList.remove('hidden');
            this.friendMsgTimeout = setTimeout(() => {
                msgBox.classList.add('hidden');
            }, 4000);
        }
    }

    async removeFriend(uname) {
        const row = document.querySelector(`[data-friend-row="${CSS.escape(uname)}"]`);
        if (row) Motion.collapse(row);
        await ApiClient.postJson('/api/friends/remove', { username: uname });
        if (this.selectedFriendUsername === uname) {
            this.closeFriendProgress();
        }
        this.loadFriendsList();
    }

    async viewFriendProgress(friendUsername) {
        this.selectedFriendUsername = friendUsername;
        const panel = document.getElementById('friend-progress-panel');

        const res = await ApiClient.get(`/api/friends/progress/${encodeURIComponent(friendUsername)}?date=${encodeURIComponent(this.app.dates.selectedDate)}`);
        if (!res.ok) {
            this.closeFriendProgress();
            return;
        }
        const data = await res.json();

        document.getElementById('friend-prog-title').innerText = `${data.username}'s Progress`;
        Odometer.set('friend-goal-kcal', data.daily_goal);

        let totalKcal = 0, totalP = 0, totalC = 0, totalF = 0, totalFib = 0;
        data.meals.forEach(m => {
            totalKcal += m.calories;
            totalP += m.protein || 0;
            totalC += m.carbs || 0;
            totalF += m.fat || 0;
            totalFib += m.fiber || 0;
        });

        Odometer.set('friend-total-kcal', totalKcal);
        const diff = data.daily_goal - totalKcal;
        const badge = document.getElementById('friend-kcal-badge');
        const bar = document.getElementById('friend-progress-bar');

        if (diff >= 0) {
            Odometer.labelled(badge, '', diff, ' kcal left');
            badge.className = 'inline-block text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700';
            bar.className = 'bg-indigo-600 h-full transition-all duration-300';
        } else {
            Odometer.labelled(badge, '', Math.abs(diff), ' kcal over');
            badge.className = 'inline-block text-xs font-bold px-3 py-1 rounded-full bg-red-50 text-red-600';
            bar.className = 'bg-red-500 h-full transition-all duration-300';
        }
        bar.style.width = `${Math.min((totalKcal / (data.daily_goal || 1)) * 100, 100)}%`;

        const mt = data.macro_targets;
        Odometer.set('friend-p-val', totalP.toFixed(1));
        Odometer.set('friend-p-target', mt.protein);
        document.getElementById('friend-p-bar').style.width = `${Math.min((totalP / (mt.protein || 1)) * 100, 100)}%`;

        Odometer.set('friend-c-val', totalC.toFixed(1));
        Odometer.set('friend-c-target', mt.carbs);
        document.getElementById('friend-c-bar').style.width = `${Math.min((totalC / (mt.carbs || 1)) * 100, 100)}%`;

        Odometer.set('friend-f-val', totalF.toFixed(1));
        Odometer.set('friend-f-target', mt.fat);
        document.getElementById('friend-f-bar').style.width = `${Math.min((totalF / (mt.fat || 1)) * 100, 100)}%`;

        Odometer.set('friend-fib-val', totalFib.toFixed(1));
        Odometer.set('friend-fib-target', mt.fiber);
        document.getElementById('friend-fib-bar').style.width = `${Math.min((totalFib / (mt.fiber || 1)) * 100, 100)}%`;

        const sectionsEl = document.getElementById('friend-meals-sections');
        sectionsEl.innerHTML = TrackerApp.MEAL_CATEGORIES.map(cat => {
            const items = data.meals.filter(m => m.meal_type === cat.key);
            const catKcal = items.reduce((s, it) => s + it.calories, 0);
            const itemsHtml = items.length > 0
                ? `<div class="space-y-1.5 mt-2 pt-2 border-t border-gray-200/70">
                    ${items.map(it => `
                        <div class="flex justify-between items-center bg-white px-2.5 py-2 rounded-lg border border-gray-100 text-xs">
                            <span class="font-medium text-gray-800 truncate pr-2">${it.name}</span>
                            <span class="font-bold text-indigo-600 shrink-0">${it.calories} kcal</span>
                        </div>
                    `).join('')}
                   </div>`
                : '';

            return `
            <div class="bg-gray-50 p-3 rounded-xl border border-gray-100">
                <div class="flex justify-between items-center">
                    <span class="font-bold text-xs text-gray-700">${cat.label}</span>
                    <span class="text-xs font-semibold text-gray-500">${catKcal} kcal</span>
                </div>
                ${itemsHtml}
            </div>`;
        }).join('');

        panel.classList.remove('hidden');
        this.loadFriendsList();
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    closeFriendProgress() {
        this.selectedFriendUsername = null;
        document.getElementById('friend-progress-panel').classList.add('hidden');
        this.loadFriendsList();
    }
}
