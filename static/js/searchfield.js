// ==================== SEARCH FIELD EXPAND ====================
// A search box that rests as a round icon button. Opening it unrolls the field out of the
// circle (the width grows with a spring-like ease) while the magnifier slides across to the
// left edge. Closing rolls it back up. The markup lives in index.html:
//
//   <div class="search-field is-collapsed"> <span class="search-icon">…</span> <input> … </div>
class SearchField {
    static get ICON() {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
    }

    // Fills every .search-icon with the magnifier and wires up tap-to-open
    static init() {
        if (SearchField.ready) return;
        SearchField.ready = true;
        document.querySelectorAll('.search-field .search-icon').forEach(icon => { icon.innerHTML = SearchField.ICON; });

        // Tapping a resting field (the circle or its caption) opens it
        document.addEventListener('click', e => {
            const field = e.target.closest && e.target.closest('.search-field.is-collapsed');
            if (field) SearchField.expand(field, true);
        });
    }

    static expand(field, focus = false) {
        if (typeof field === 'string') field = document.getElementById(field);
        if (!field) return;
        field.classList.remove('is-collapsed');
        const input = field.querySelector('input');
        if (focus && input) input.focus({ preventScroll: true });
    }

    // `instant` skips the roll-up, e.g. to reset the field before its card opens
    static collapse(field, instant = false) {
        if (typeof field === 'string') field = document.getElementById(field);
        if (!field) return;
        const input = field.querySelector('input');
        if (instant) {
            const parts = [input, field.querySelector('.search-icon')];
            parts.forEach(p => { if (p) p.style.transition = 'none'; });
            field.classList.add('is-collapsed');
            void field.offsetWidth; // flush so the change is applied without animating
            parts.forEach(p => { if (p) p.style.transition = ''; });
        } else {
            field.classList.add('is-collapsed');
        }
    }
}

SearchField.ready = false;
