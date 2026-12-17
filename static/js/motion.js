// ==================== MOTION HELPERS ====================
// Shared animation primitives: origin-aware popovers, collapsing rows, squashing knobs
// and the dark-mode wipe. Every helper degrades to an instant change when the user
// asks for reduced motion.
class Motion {
    static get reduced() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    static get EASE_OUT() {
        return 'cubic-bezier(0.16, 1, 0.3, 1)';
    }

    static wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // ---------- Popovers that grow from the element that opened them ----------

    // Open means visible and not in the middle of closing
    static isOpen(el) {
        return !!el && !el.classList.contains('hidden') && el.dataset.closing !== '1';
    }

    // Shows `el`, scaling it up from the centre of `origin` (the clicked button or input).
    // Does nothing when the popover is already open, so it can be called on every keystroke.
    static openPop(el, origin = null, { scale = 0.88, duration = 260 } = {}) {
        if (!el || Motion.isOpen(el)) return;
        el.getAnimations().forEach(a => a.cancel());
        delete el.dataset.closing;
        el.classList.remove('hidden');
        if (Motion.reduced) return;

        if (origin && origin.getBoundingClientRect) {
            const o = origin.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            el.style.transformOrigin = `${o.left + o.width / 2 - r.left}px ${o.top + o.height / 2 - r.top}px`;
        } else {
            el.style.transformOrigin = '';
        }
        el.animate(
            [{ opacity: 0, transform: `scale(${scale})` }, { opacity: 1, transform: 'scale(1)' }],
            { duration, easing: Motion.EASE_OUT }
        );
    }

    // Shrinks back towards the same origin, then hides
    static closePop(el, { duration = 170 } = {}) {
        if (!el || el.classList.contains('hidden') || el.dataset.closing === '1') return;
        if (Motion.reduced) {
            el.classList.add('hidden');
            return;
        }
        el.dataset.closing = '1';
        const anim = el.animate(
            [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.92)' }],
            { duration, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
        );
        anim.onfinish = () => {
            if (el.dataset.closing === '1') {
                el.classList.add('hidden');
                delete el.dataset.closing;
            }
            anim.cancel();
        };
    }

    // ---------- Panels that open and close in place ----------
    static toggleHidden(el, show, { duration = 320 } = {}) {
        if (!el) return;
        el.getAnimations().forEach(a => a.cancel());
        el.style.overflow = '';
        const isHidden = el.classList.contains('hidden');
        if (Motion.reduced || (show && !isHidden) || (!show && isHidden)) {
            el.classList.toggle('hidden', !show);
            return;
        }

        const edges = ['marginTop', 'marginBottom', 'paddingTop', 'paddingBottom'];
        if (show) el.classList.remove('hidden');
        const cs = getComputedStyle(el);
        const full = { height: `${el.getBoundingClientRect().height}px`, opacity: 1 };
        const none = { height: '0px', opacity: 0 };
        edges.forEach(edge => {
            full[edge] = cs[edge];
            none[edge] = '0px';
        });

        el.style.overflow = 'hidden';
        const anim = el.animate(show ? [none, full] : [full, none], {
            duration: show ? duration : duration * 0.75,
            easing: show ? Motion.EASE_OUT : 'cubic-bezier(0.5, 0, 0.75, 0)',
            fill: show ? 'none' : 'forwards'
        });
        anim.onfinish = () => {
            el.style.overflow = '';
            if (!show) el.classList.add('hidden');
            anim.cancel();
        };
        anim.oncancel = () => { el.style.overflow = ''; };
    }

    // ---------- Rows that fold away while the list closes the gap ----------

    // A row that is the only one in its list takes the whole list wrapper with it,
    // so the heading border and spacing close up as well.
    static collapseTarget(row) {
        const parent = row.parentElement;
        const isOnlyChild = parent && parent.children.length === 1 && parent.dataset.collapseWithLast !== undefined;
        return isOnlyChild ? parent : row;
    }

    // Folds `el` up like a flap (rotateX), then shrinks its height and spacing to zero
    static collapse(el, { duration = 420 } = {}) {
        if (!el || !el.isConnected) return Promise.resolve();

        const done = new Promise(resolve => {
            if (Motion.reduced) {
                el.remove();
                resolve();
                return;
            }

            const cs = getComputedStyle(el);
            const props = ['marginTop', 'marginBottom', 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'];
            const open = { height: `${el.getBoundingClientRect().height}px` };
            const shut = { height: '0px' };
            props.forEach(p => {
                open[p] = cs[p];
                shut[p] = '0px';
            });

            el.style.overflow = 'hidden';
            el.style.pointerEvents = 'none';
            el.style.transformOrigin = '50% 0%';

            // 1) the row folds back and fades
            const fold = el.animate(
                [
                    { transform: 'perspective(700px) rotateX(0deg)', opacity: 1 },
                    { transform: 'perspective(700px) rotateX(-82deg)', opacity: 0 }
                ],
                { duration: duration * 0.85, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' }
            );
            // 2) shortly after it starts, the gap it leaves closes
            const gapDelay = duration * 0.18;
            const close = el.animate([open, shut], {
                duration: duration * 0.82, delay: gapDelay, easing: 'cubic-bezier(0.6, 0, 0.2, 1)', fill: 'both'
            });

            // When the first row goes, the next one loses its "space-y" margin; ease that out too
            let nextAnim = null;
            const next = el.nextElementSibling;
            if (next && !el.previousElementSibling) {
                const m = getComputedStyle(next).marginTop;
                nextAnim = next.animate([{ marginTop: m }, { marginTop: '0px' }], {
                    duration: duration * 0.82, delay: gapDelay, easing: 'cubic-bezier(0.6, 0, 0.2, 1)', fill: 'both'
                });
            }

            Promise.all([fold.finished, close.finished]).catch(() => {}).then(() => {
                if (nextAnim) nextAnim.cancel();
                el.remove();
                resolve();
            });
        });

        Motion._pending.add(done);
        done.then(() => Motion._pending.delete(done));
        return done;
    }

    // Resolves once every running collapse has finished, so a list is not re-rendered mid-fold
    static settled() {
        return Promise.allSettled([...Motion._pending]);
    }

    // ---------- Knob that stretches while it slides, then lands round ----------
    // `mutate` moves the knob to its new place (toggle a class or a style). The old position
    // is measured first and animated from, so a toggle that is pressed mid-slide still
    // continues smoothly. `base` is the knob's resting translateX after the change
    // (for knobs positioned with a transform instead of left/right).
    static squash(el, mutate, { base = '0px', stretch = 1.45, squashY = 0.78, duration = 540 } = {}) {
        if (!el) { mutate(); return; }
        const first = el.getBoundingClientRect();
        el.getAnimations().forEach(a => a.cancel());
        mutate();
        if (Motion.reduced) return;

        const last = el.getBoundingClientRect();
        const dx = (first.left + first.width / 2) - (last.left + last.width / 2);
        if (Math.abs(dx) < 2) return;

        const dir = dx > 0 ? -1 : 1; // direction of travel
        const at = px => `translateX(calc(${base} + ${px}px))`;
        el.animate([
            { offset: 0, transform: `${at(dx)} scale(1, 1)`, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
            { offset: 0.42, transform: `${at(dx * 0.34)} scale(${stretch}, ${squashY})`, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
            { offset: 0.78, transform: `${at(dir * 3)} scale(0.9, 1.1)`, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' },
            { offset: 1, transform: `${at(0)} scale(1, 1)` }
        ], { duration });
    }

    // ---------- Dark-mode wipe ----------
    // Runs `apply` (which switches the theme) inside a view transition and reveals the new
    // theme through a soft-edged circle spreading out from `origin`.
    static themeWipe(origin, apply) {
        if (!document.startViewTransition || Motion.reduced || !origin || !origin.getBoundingClientRect) {
            apply();
            return Promise.resolve();
        }

        const rect = origin.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

        const root = document.documentElement;
        root.style.setProperty('--wipe-x', `${x}px`);
        root.style.setProperty('--wipe-y', `${y}px`);
        root.classList.add('theme-wiping');

        const transition = document.startViewTransition(() => { apply(); });
        transition.ready.then(() => {
            root.animate(
                { '--wipe-r': ['0px', `${radius + 130}px`] },
                { duration: 950, easing: 'cubic-bezier(0.45, 0.05, 0.25, 1)', pseudoElement: '::view-transition-new(root)' }
            );
        }).catch(() => {});

        return transition.finished.catch(() => {}).finally(() => root.classList.remove('theme-wiping'));
    }
}

// Collapses that are still running (see Motion.collapse / Motion.settled)
Motion._pending = new Set();
