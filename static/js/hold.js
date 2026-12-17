// ==================== HOLD TO CONFIRM ====================
// Any element with a `data-hold` attribute only fires its normal click handler after it has
// been pressed and held. Releasing early drains the fill back to empty and nothing happens.
//
//   <button data-hold data-hold-style="ring|bar" data-hold-ms="700" data-hold-hint="Hold to delete"
//           onclick="app.meals.deleteFood(3)">
//
// Works with mouse, touch and the keyboard (hold Enter or Space). A quick tap shows the hint
// so people learn that the button needs a hold.
class HoldButton {
    static get DEFAULT_MS() {
        return 700;
    }

    static init() {
        if (HoldButton.ready) return;
        HoldButton.ready = true;

        document.addEventListener('pointerdown', HoldButton.onPointerDown, true);
        document.addEventListener('pointermove', HoldButton.onPointerMove, true);
        document.addEventListener('pointerup', HoldButton.onPointerEnd, true);
        document.addEventListener('pointercancel', HoldButton.onPointerEnd, true);
        document.addEventListener('keydown', HoldButton.onKeyDown, true);
        document.addEventListener('keyup', HoldButton.onKeyUp, true);
        document.addEventListener('focusout', HoldButton.onFocusOut, true);
        document.addEventListener('click', HoldButton.onClick, true);
        document.addEventListener('contextmenu', e => {
            if (e.target.closest && e.target.closest('[data-hold]')) e.preventDefault();
        });
    }

    // ---------- input handling ----------
    static onPointerDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const el = e.target.closest && e.target.closest('[data-hold]');
        if (!el || el.disabled) return;
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
        HoldButton.active = { el, pointerId: e.pointerId };
        HoldButton.begin(el);
    }

    static onPointerMove(e) {
        const active = HoldButton.active;
        if (!active || e.pointerId !== active.pointerId) return;
        // Sliding the finger or cursor off the button counts as letting go
        const r = active.el.getBoundingClientRect();
        const slack = 14;
        if (e.clientX < r.left - slack || e.clientX > r.right + slack ||
            e.clientY < r.top - slack || e.clientY > r.bottom + slack) {
            HoldButton.active = null;
            HoldButton.release(active.el);
        }
    }

    static onPointerEnd(e) {
        const active = HoldButton.active;
        if (!active || e.pointerId !== active.pointerId) return;
        HoldButton.active = null;
        HoldButton.release(active.el);
    }

    static onKeyDown(e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest && e.target.closest('[data-hold]');
        if (!el) return;
        e.preventDefault();
        if (e.repeat) return;
        HoldButton.begin(el);
    }

    static onKeyUp(e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest && e.target.closest('[data-hold]');
        if (el) HoldButton.release(el);
    }

    static onFocusOut(e) {
        const el = e.target.closest && e.target.closest('[data-hold]');
        if (el && !(HoldButton.active && HoldButton.active.el === el)) HoldButton.release(el);
    }

    // A normal click never gets through. The click that finishes a hold is sent by us.
    static onClick(e) {
        const el = e.target.closest && e.target.closest('[data-hold]');
        if (!el || el.holdFire) return;
        e.preventDefault();
        e.stopImmediatePropagation();
    }

    // ---------- progress ----------
    static state(el) {
        if (!el.holdState) el.holdState = { p: 0, mode: 'idle', startedAt: 0, original: null };
        return el.holdState;
    }

    static begin(el) {
        const st = HoldButton.state(el);
        if (st.mode === 'done' || st.mode === 'holding') return;
        st.mode = 'holding';
        st.startedAt = performance.now();
        el.classList.add('hold-active');

        const label = el.dataset.holdLabel;
        if (label && st.original === null) {
            st.original = el.innerHTML;
            el.textContent = label;
        }
        HoldButton.items.add(el);
        HoldButton.startLoop();
    }

    static release(el) {
        const st = el.holdState;
        if (!st || st.mode !== 'holding') return;
        const heldFor = performance.now() - st.startedAt;
        st.mode = 'draining';
        el.classList.remove('hold-active');
        HoldButton.restoreLabel(el);
        // A quick tap: explain that the button needs a hold
        if (st.p < 0.25 && heldFor < 300) HoldButton.hint(el);
    }

    static restoreLabel(el) {
        const st = el.holdState;
        if (st && st.original !== null) {
            el.innerHTML = st.original;
            st.original = null;
        }
    }

    static startLoop() {
        if (HoldButton.raf) return;
        let last = performance.now();
        const tick = now => {
            const dt = Math.min(64, now - last);
            last = now;
            HoldButton.items.forEach(el => {
                const st = el.holdState;
                const ms = parseFloat(el.dataset.holdMs) || HoldButton.DEFAULT_MS;
                if (st.mode === 'holding') {
                    st.p = Math.min(1, st.p + dt / ms);
                    HoldButton.paint(el, st.p);
                    if (st.p >= 1) HoldButton.complete(el);
                } else if (st.mode === 'draining') {
                    st.p = Math.max(0, st.p - dt / (ms * 0.3));
                    HoldButton.paint(el, st.p);
                    if (st.p <= 0) {
                        st.mode = 'idle';
                        HoldButton.items.delete(el);
                    }
                }
            });
            HoldButton.raf = HoldButton.items.size ? requestAnimationFrame(tick) : 0;
        };
        HoldButton.raf = requestAnimationFrame(tick);
    }

    static paint(el, p) {
        el.style.setProperty('--hold', p.toFixed(4));
    }

    static complete(el) {
        const st = el.holdState;
        st.mode = 'done';
        HoldButton.active = null;
        HoldButton.restoreLabel(el);
        if (navigator.vibrate) navigator.vibrate(20);
        el.classList.remove('hold-active');
        el.classList.add('hold-done');

        el.holdFire = true;
        try {
            el.click();
        } finally {
            el.holdFire = false;
        }

        // The element usually disappears (a deleted row); if it stays, reset it
        setTimeout(() => {
            st.p = 0;
            st.mode = 'idle';
            HoldButton.items.delete(el);
            HoldButton.paint(el, 0);
            el.classList.remove('hold-done');
        }, 450);
    }

    // ---------- hint bubble ----------
    static hint(el) {
        if (HoldButton.hintEl) HoldButton.hintEl.remove();
        const tip = document.createElement('div');
        tip.className = 'hold-hint';
        tip.textContent = el.dataset.holdHint || 'Press and hold';
        document.body.appendChild(tip);
        HoldButton.hintEl = tip;

        const r = el.getBoundingClientRect();
        const t = tip.getBoundingClientRect();
        const left = Math.max(8, Math.min(window.innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2));
        const above = r.top - t.height - 10 >= 8;
        tip.style.left = `${left}px`;
        tip.style.top = `${above ? r.top - t.height - 10 : r.bottom + 10}px`;

        if (!Motion.reduced) {
            tip.animate(
                [{ opacity: 0, transform: `translateY(${above ? 6 : -6}px) scale(0.9)` }, { opacity: 1, transform: 'none' }],
                { duration: 200, easing: Motion.EASE_OUT }
            );
            el.animate(
                [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' },
                    { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
                { duration: 280, easing: 'ease-out' }
            );
        }
        clearTimeout(HoldButton.hintTimer);
        HoldButton.hintTimer = setTimeout(() => {
            if (HoldButton.hintEl !== tip) return;
            const fade = Motion.reduced ? null : tip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
            if (fade) fade.onfinish = () => tip.remove(); else tip.remove();
        }, 1500);
    }
}

HoldButton.items = new Set();
HoldButton.active = null;
HoldButton.raf = 0;
HoldButton.ready = false;
HoldButton.hintEl = null;
HoldButton.hintTimer = null;
