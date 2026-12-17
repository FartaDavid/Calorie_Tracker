// ==================== SWIPE ACTIONS ====================
// A row slides left under the finger and the action buttons stretch in behind it, growing
// with the drag. Release past the halfway point (or with a flick) and the row springs open;
// otherwise it springs shut. Actions never fire from the swipe itself: destructive ones are
// hold-to-confirm buttons, so a swipe can only reveal them.
//
// Build a row with SwipeRows.row({...}); rows re-rendered from HTML work without extra setup.
class SwipeRows {
    static get ACTION_WIDTH() {
        return 76;
    }

    static get ICONS() {
        return {
            trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 11v5M14 11v5"/></svg>',
            edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
            open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
        };
    }

    // Markup for one swipeable row.
    //   attrs        extra attributes for the row element (e.g. data-meal-row="3")
    //   contentClass classes of the sliding surface (the old row's classes)
    //   actions      [{ icon, label, onclick, kind: 'danger'|'edit', hold: bool, hint, weight }]
    static row({ attrs = '', contentClass = '', content = '', actions = [] }) {
        const reveal = actions.length * SwipeRows.ACTION_WIDTH;
        const buttons = actions.map(a => `
            <button type="button" tabindex="-1" onclick="${a.onclick}" aria-label="${a.title || a.label}"
                class="swipe-action ${a.kind === 'edit' ? 'swipe-action-edit' : ''}" style="flex-grow:${a.weight || 1}"
                ${a.hold ? `data-hold data-hold-style="bar" data-hold-ms="650" data-hold-hint="${a.hint || 'Hold to confirm'}"` : ''}>
                <span class="swipe-action-icon">${SwipeRows.ICONS[a.icon] || ''}</span>
                <span class="swipe-action-label">${a.label}</span>
            </button>`).join('');
        return `
        <div class="swipe-row" data-swipe data-reveal="${reveal}" ${attrs}>
            <div class="swipe-actions" aria-hidden="true">${buttons}</div>
            <div class="swipe-content ${contentClass}">${content}</div>
        </div>`;
    }

    static init() {
        if (SwipeRows.ready) return;
        SwipeRows.ready = true;
        document.addEventListener('pointerdown', SwipeRows.onDown);
        document.addEventListener('pointermove', SwipeRows.onMove);
        document.addEventListener('pointerup', SwipeRows.onUp);
        document.addEventListener('pointercancel', SwipeRows.onUp);
        document.addEventListener('click', SwipeRows.onClick, true);
        document.addEventListener('selectstart', e => {
            if (SwipeRows.drag && SwipeRows.drag.locked) e.preventDefault();
        });
    }

    // ---------- drag ----------
    static state(row) {
        if (!row.swipe) {
            row.swipe = {
                x: 0,
                reveal: parseFloat(row.dataset.reveal) || SwipeRows.ACTION_WIDTH,
                raf: 0,
                content: row.querySelector(':scope > .swipe-content'),
                actions: row.querySelector(':scope > .swipe-actions')
            };
        }
        return row.swipe;
    }

    static onDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const row = e.target.closest && e.target.closest('.swipe-row');
        SwipeRows.closeAll(row);
        if (!row || !e.target.closest('.swipe-content')) return;
        if (e.target.closest('input, select, textarea, a, [data-hold], [data-no-swipe]')) return;

        const sw = SwipeRows.state(row);
        cancelAnimationFrame(sw.raf);
        SwipeRows.drag = {
            row, sw, pointerId: e.pointerId,
            startX: e.clientX, startY: e.clientY, base: sw.x,
            locked: false, samples: [{ t: performance.now(), x: sw.x }]
        };
    }

    static onMove(e) {
        const d = SwipeRows.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        const dx = e.clientX - d.startX;
        const dy = e.clientY - d.startY;

        if (!d.locked) {
            if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                d.locked = true;
                try { d.sw.content.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
                d.row.classList.add('is-swiping');
                const sel = window.getSelection && window.getSelection();
                if (sel) sel.removeAllRanges();
            } else {
                if (Math.abs(dy) > 8) SwipeRows.drag = null; // a vertical scroll, not a swipe
                return;
            }
        }

        SwipeRows.setX(d.row, SwipeRows.resist(d.sw, d.base + dx));
        d.samples.push({ t: performance.now(), x: d.sw.x });
        if (d.samples.length > 5) d.samples.shift();
    }

    static onUp(e) {
        const d = SwipeRows.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        SwipeRows.drag = null;
        if (!d.locked) return;

        SwipeRows.lastDragAt = performance.now();
        d.row.classList.remove('is-swiping');
        try { d.sw.content.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }

        const first = d.samples[0];
        const last = d.samples[d.samples.length - 1];
        const velocity = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0; // px per ms
        let open;
        if (velocity < -0.45) open = true;
        else if (velocity > 0.45) open = false;
        else open = d.sw.x < -d.sw.reveal * 0.5;

        if (open) SwipeRows.closeAll(d.row);
        SwipeRows.settle(d.row, open ? -d.sw.reveal : 0, velocity * 1000);
    }

    // Taps right after a drag, or on the surface of an open row, close it instead of clicking through
    static onClick(e) {
        const content = e.target.closest && e.target.closest('.swipe-content');
        if (!content) return;
        if (performance.now() - SwipeRows.lastDragAt < 350) {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
        }
        const row = content.closest('.swipe-row');
        if (row && row.swipe && row.swipe.x < -1) {
            e.preventDefault();
            e.stopImmediatePropagation();
            SwipeRows.settle(row, 0, 0);
        }
    }

    // Finger position to row position: free until the actions are fully shown, then it tightens
    static resist(sw, raw) {
        if (raw > 0) return Math.min(18, raw * 0.2);
        if (raw < -sw.reveal) {
            const over = -sw.reveal - raw;
            return -sw.reveal - sw.reveal * 0.55 * (1 - Math.exp(-over / sw.reveal));
        }
        return raw;
    }

    // Moves the row and stretches the actions to fill the space it leaves
    static setX(row, x) {
        const sw = SwipeRows.state(row);
        sw.x = x;
        sw.content.style.transform = Math.abs(x) < 0.01 ? '' : `translateX(${x}px)`;
        sw.actions.style.width = `${Math.max(0, -x)}px`;
        row.style.setProperty('--sp', Math.min(1, Math.abs(x) / sw.reveal).toFixed(3));
    }

    // Spring to `target` (0 = shut, -reveal = open). A slight overshoot gives it weight.
    static settle(row, target, velocity) {
        const sw = SwipeRows.state(row);
        cancelAnimationFrame(sw.raf);
        row.classList.toggle('is-open', target !== 0);

        if (Motion.reduced) {
            SwipeRows.setX(row, target);
            return;
        }
        let x = sw.x;
        let v = velocity;
        let last = performance.now();
        const stiffness = 420;
        const damping = 34;
        const step = now => {
            const dt = Math.min(0.032, (now - last) / 1000);
            last = now;
            v += (-stiffness * (x - target) - damping * v) * dt;
            x += v * dt;
            if (target === 0 && x > 0) { x = 0; v = 0; } // never slide right of rest

            const arrived = Math.abs(x - target) < 0.4 && Math.abs(v) < 10;
            SwipeRows.setX(row, arrived ? target : x);
            sw.raf = arrived ? 0 : requestAnimationFrame(step);
        };
        sw.raf = requestAnimationFrame(step);
    }

    static closeAll(except = null) {
        document.querySelectorAll('.swipe-row.is-open').forEach(row => {
            if (row !== except) SwipeRows.settle(row, 0, 0);
        });
    }
}

SwipeRows.ready = false;
SwipeRows.drag = null;
SwipeRows.lastDragAt = 0;
