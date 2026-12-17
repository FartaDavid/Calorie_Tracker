// ==================== TAB PILL GLIDE ====================
// One highlight pill sits behind a row of tabs and moves to the selected one. Its leading
// edge (the side it travels towards) moves first and the trailing edge catches up, so the
// pill stretches while it travels and settles at the new tab's width.
class TabPill {
    // container   element holding the tabs
    // items       selector for the tabs, relative to the container
    // pillClass   classes of the pill (its colour)
    // active/idle classes toggled on the tabs, so the label colour follows the selection
    constructor(container, { items = ':scope > button', pillClass = 'bg-indigo-600', active = 'text-white',
        idle = 'text-gray-600 hover:text-indigo-600' } = {}) {
        this.container = container;
        this.itemSelector = items;
        this.activeClasses = active.split(' ').filter(Boolean);
        this.idleClasses = idle.split(' ').filter(Boolean);
        this.activeEl = null;
        this.target = null; // last { left, right } the pill was set to

        if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
        this.pill = document.createElement('span');
        this.pill.className = `tab-pill is-hidden ${pillClass}`;
        this.pill.setAttribute('aria-hidden', 'true');
        container.prepend(this.pill);
        this.tabs.forEach(tab => tab.classList.add('tab-pill-item'));

        // Re-measure when fonts, the Tailwind styles or the layout change underneath the pill
        this.observer = new ResizeObserver(() => this.sync());
        this.observer.observe(container);
        this.tabs.forEach(tab => this.observer.observe(tab));
    }

    get tabs() {
        return [...this.container.querySelectorAll(this.itemSelector)];
    }

    // Make `tab` the selected one (null hides the pill). Animates unless `animate` is false.
    select(tab, animate = true) {
        this.activeEl = tab;
        this.tabs.forEach(t => {
            const on = t === tab;
            t.classList.remove(...(on ? this.idleClasses : this.activeClasses));
            t.classList.add(...(on ? this.activeClasses : this.idleClasses));
        });
        this.place(animate);
    }

    // Re-measure without animating (resize, first layout)
    sync() {
        this.place(false);
    }

    place(animate) {
        const tab = this.activeEl;
        const pill = this.pill;
        if (!tab) {
            pill.classList.add('is-hidden');
            return;
        }
        if (this.container.offsetWidth === 0 || tab.offsetWidth === 0) return; // not on screen

        const left = tab.offsetLeft;
        const right = this.container.clientWidth - tab.offsetLeft - tab.offsetWidth;
        const top = tab.offsetTop;
        const height = tab.offsetHeight;
        const wasHidden = pill.classList.contains('is-hidden');
        const previous = this.target;
        if (!wasHidden && previous && Math.abs(previous.left - left) < 0.5 && Math.abs(previous.right - right) < 0.5
            && pill.style.top === `${top}px`) {
            return;
        }

        pill.getAnimations().forEach(a => a.cancel());
        pill.style.top = `${top}px`;
        pill.style.height = `${height}px`;
        pill.style.borderRadius = getComputedStyle(tab).borderRadius;

        const current = previous || { left, right };
        const from = {
            left: parseFloat(getComputedStyle(pill).left) || current.left,
            right: parseFloat(getComputedStyle(pill).right) || current.right
        };
        pill.style.left = `${left}px`;
        pill.style.right = `${right}px`;
        this.target = { left, right };
        pill.classList.remove('is-hidden');

        const first = !previous;
        if (!animate || first || Motion.reduced) return;

        // Moving right: the right edge leads. Moving left: the left edge leads.
        const movingRight = left > from.left || right < from.right;
        const lead = movingRight ? 'right' : 'left';
        const trail = movingRight ? 'left' : 'right';
        const to = { left, right };
        pill.animate([{ [lead]: `${from[lead]}px` }, { [lead]: `${to[lead]}px` }],
            { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
        pill.animate([{ [trail]: `${from[trail]}px` }, { [trail]: `${to[trail]}px` }],
            { duration: 480, delay: 45, easing: 'cubic-bezier(0.3, 0.7, 0.25, 1)', fill: 'backwards' });
    }
}
