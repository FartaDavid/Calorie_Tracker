// ==================== NUMBER ODOMETER ====================
// Turns a text element into a row of digit columns. When the text changes, every digit
// that differs rolls to its new value (up when the number grew, down when it shrank).
//
//   Odometer.set('total-calories', 755)          element or id, rolls from what it shows now
//   Odometer.labelled(badge, 'In ', 12, ' left') number between two plain texts
//   Odometer.hydrate(container)                  turns <span data-odo="150" data-odo-key="meal-3"> into odometers
//                                                (add data-odo-static to skip the first roll from 0)
//
// Elements given a `data-odo-key` remember their last value, so a list that is re-rendered
// from HTML still rolls from the old number to the new one instead of starting over.
class Odometer {
    static isDigit(ch) {
        return ch >= '0' && ch <= '9';
    }

    static resolve(target) {
        return typeof target === 'string' ? document.getElementById(target) : target;
    }

    static set(target, value) {
        const el = Odometer.resolve(target);
        if (!el) return;
        const text = String(value);

        let state = el._odo;
        if (!state) {
            // First use: build static columns from whatever the element shows now
            state = el._odo = { text: el.textContent.trim() };
            Odometer.build(el, state.text);
        } else if (state.text === text) {
            return;
        }

        if (Motion.reduced) {
            Odometer.build(el, text);
            return;
        }

        const oldText = Odometer.settle(el);
        if (oldText === text) {
            Odometer.build(el, text);
            return;
        }
        Odometer.roll(el, oldText, text);
    }

    // Plain text before and after an odometer number, e.g. "In target (", 12, " kcal left)"
    static labelled(el, pre, value, post) {
        if (!el) return;
        let num = el.querySelector(':scope > .odo-num');
        if (!num) {
            el.textContent = '';
            const preEl = document.createElement('span');
            preEl.className = 'odo-pre';
            num = document.createElement('span');
            num.className = 'odo-num';
            num.textContent = String(value);
            const postEl = document.createElement('span');
            postEl.className = 'odo-post';
            el.append(preEl, num, postEl);
        }
        el.querySelector(':scope > .odo-pre').textContent = pre;
        el.querySelector(':scope > .odo-post').textContent = post;
        Odometer.set(num, value);
    }

    // Turns every [data-odo] inside `root` into an odometer that rolls from its remembered value
    static hydrate(root = document) {
        root.querySelectorAll('[data-odo]').forEach(el => {
            const value = el.dataset.odo;
            const key = el.dataset.odoKey;
            const remembered = key ? Odometer.memory.get(key) : undefined;
            if (key) Odometer.memory.set(key, value);
            el.removeAttribute('data-odo');
            // Elements marked data-odo-static appear without a roll the first time and only roll on change
            const start = el.hasAttribute('data-odo-static') ? value : '0';
            el.textContent = remembered !== undefined ? remembered : start;
            Odometer.set(el, value);
        });
    }

    // ---------- internals ----------

    static column(ch) {
        const col = document.createElement('span');
        if (Odometer.isDigit(ch)) {
            col.className = 'odo-col';
            const digit = document.createElement('span');
            digit.className = 'odo-d';
            digit.textContent = ch;
            col.appendChild(digit);
        } else {
            col.className = 'odo-sep';
            col.textContent = ch === ' ' ? '\u00a0' : ch;
        }
        return col;
    }

    // Static columns for `text`; also stops any animation in progress
    static build(el, text) {
        el.getAnimations({ subtree: true }).forEach(a => a.cancel());
        el.classList.add('odo');
        el.textContent = '';
        const sr = document.createElement('span');
        sr.className = 'odo-sr';
        sr.textContent = text;
        const vis = document.createElement('span');
        vis.className = 'odo-vis';
        vis.setAttribute('aria-hidden', 'true');
        for (const ch of text) vis.appendChild(Odometer.column(ch));
        el.append(sr, vis);
        el._odo = { text, sr, vis };
    }

    // The text currently on screen. If digits are mid-roll it is read from their progress and
    // the columns are rebuilt static, so a new update continues from where the eye is.
    static settle(el) {
        const state = el._odo;
        const rolling = el.getAnimations({ subtree: true }).length > 0;
        if (!rolling) return state.text;

        let shown = '';
        for (const col of state.vis.children) {
            if (col.dataset.removing) continue;
            const strip = col.firstElementChild;
            if (strip && strip.classList.contains('odo-strip')) {
                const { anim, order, dir } = strip._roll;
                const progress = anim.effect.getComputedTiming().progress;
                const last = order.length - 1;
                const index = dir > 0 ? (progress || 0) * last : (1 - (progress || 0)) * last;
                shown += order[Math.max(0, Math.min(last, Math.round(index)))];
            } else {
                shown += col.textContent === '\u00a0' ? ' ' : col.textContent;
            }
        }
        Odometer.build(el, shown);
        el._odo.text = shown;
        return shown;
    }

    static roll(el, oldText, newText) {
        const state = el._odo;
        const vis = state.vis;
        const oldCols = [...vis.children];
        const oldLen = oldText.length;
        const newLen = newText.length;

        const numeric = s => parseFloat(s.replace(/[^\d.\-]/g, '')) || 0;
        const dir = Math.sign(numeric(newText) - numeric(oldText)) || 1;

        const removed = [];
        const fresh = new Array(newLen);
        const rolls = [];   // { col, from, to, delay }
        const entering = [];

        for (let i = 1; i <= Math.max(oldLen, newLen); i++) {
            const oldCh = oldText[oldLen - i];
            const newCh = newText[newLen - i];
            const oldCol = oldCols[oldLen - i];

            if (newCh === undefined) {
                removed.unshift(oldCol);
                continue;
            }
            const slot = newLen - i;
            const delay = (i - 1) * 32; // the last digit starts first, the leading ones land last

            if (oldCh === undefined) {
                // A new leading column: it opens up and rolls in from 0
                const col = Odometer.column(newCh);
                fresh[slot] = col;
                entering.push(col);
                if (Odometer.isDigit(newCh) && newCh !== '0') rolls.push({ col, from: 0, to: +newCh, delay, dir: 1 });
            } else if (oldCh === newCh) {
                fresh[slot] = oldCol;
            } else if (Odometer.isDigit(oldCh) && Odometer.isDigit(newCh)) {
                fresh[slot] = oldCol;
                rolls.push({ col: oldCol, from: +oldCh, to: +newCh, delay, dir });
            } else {
                const col = Odometer.column(newCh);
                fresh[slot] = col;
                if (Odometer.isDigit(newCh) && newCh !== '0') rolls.push({ col, from: 0, to: +newCh, delay, dir: 1 });
            }
        }

        // Columns that disappear are measured first, then shrink away on the left
        const removedWidths = removed.map(col => col.getBoundingClientRect().width);
        vis.replaceChildren(...removed, ...fresh);

        removed.forEach((col, i) => {
            col.dataset.removing = '1';
            const a = col.animate(
                [{ width: `${removedWidths[i]}px`, opacity: 1 }, { width: '0px', opacity: 0 }],
                { duration: 420, easing: Motion.EASE_OUT, fill: 'forwards' }
            );
            a.onfinish = () => col.remove();
        });
        entering.forEach(col => {
            const width = col.getBoundingClientRect().width;
            col.animate(
                [{ width: '0px', opacity: 0 }, { width: `${width}px`, opacity: 1 }],
                { duration: 420, easing: Motion.EASE_OUT }
            );
        });
        rolls.forEach(r => Odometer.rollColumn(r.col, r.from, r.to, r.dir, r.delay));

        state.sr.textContent = newText;
        state.text = newText;
    }

    // Scrolls one column from digit `from` to digit `to`, passing the digits in between
    static rollColumn(col, from, to, dir, delay) {
        const cells = [from];
        for (let d = from; d !== to;) {
            d = (d + dir + 10) % 10;
            cells.push(d);
        }
        const steps = cells.length - 1;
        const order = dir > 0 ? cells : cells.slice().reverse(); // top to bottom
        const strip = document.createElement('span');
        strip.className = 'odo-strip';
        order.forEach(d => {
            const cell = document.createElement('span');
            cell.textContent = d;
            strip.appendChild(cell);
        });

        const lineHeight = 1.2; // em, matches .odo-col
        const startY = dir > 0 ? 0 : -steps * lineHeight;
        const endY = dir > 0 ? -steps * lineHeight : 0;
        col.replaceChildren(strip);

        const anim = strip.animate(
            [{ transform: `translateY(${startY}em)` }, { transform: `translateY(${endY}em)` }],
            { duration: 650 + steps * 45, delay, easing: 'cubic-bezier(0.2, 0.85, 0.15, 1)', fill: 'both' }
        );
        strip._roll = { anim, order, dir };
        anim.onfinish = () => {
            if (strip.isConnected && col.firstElementChild === strip) {
                const digit = document.createElement('span');
                digit.className = 'odo-d';
                digit.textContent = to;
                col.replaceChildren(digit);
            }
        };
    }
}

// Last value shown for each data-odo-key (see Odometer.hydrate)
Odometer.memory = new Map();
