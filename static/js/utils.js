// ==================== SHARED HELPERS ====================

// Thin wrapper around fetch() so every request is built in one place
class ApiClient {
    static get(url) {
        return fetch(url);
    }

    static post(url) {
        return fetch(url, { method: 'POST' });
    }

    static postJson(url, payload) {
        return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    }

    static patchJson(url, payload) {
        return fetch(url, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    }

    static delete(url) {
        return fetch(url, { method: 'DELETE' });
    }
}

// European Date Formatting Helpers
class DateUtils {
    static isoToEU(isoStr) {
        if (!isoStr || !isoStr.includes('-')) return isoStr || '';
        const [y, m, d] = isoStr.split('-');
        return `${d}/${m}/${y}`;
    }

    static euToISO(euStr) {
        if (!euStr) return null;
        const match = euStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (!match) return null;
        const day = match[1].padStart(2, '0');
        const month = match[2].padStart(2, '0');
        const year = match[3];
        const dObj = new Date(Number(year), Number(month) - 1, Number(day));
        if (dObj.getFullYear() !== Number(year) || dObj.getMonth() !== Number(month) - 1 || dObj.getDate() !== Number(day)) {
            return null;
        }
        return `${year}-${month}-${day}`;
    }

    static autoFormatDateInput(inputEl) {
        let digits = inputEl.value.replace(/\D/g, '').slice(0, 8);
        if (digits.length >= 5) {
            inputEl.value = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
        } else if (digits.length >= 3) {
            inputEl.value = `${digits.slice(0, 2)}/${digits.slice(2)}`;
        } else {
            inputEl.value = digits;
        }
    }

    static getLocalISODate(offsetDays = 0) {
        const d = new Date();
        d.setDate(d.getDate() + offsetDays);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
}

class NumberUtils {
    // Phones with a comma decimal keyboard type "74,5"; the server expects "74.5"
    static normalizeDecimal(value) {
        return String(value == null ? '' : value).trim().replace(',', '.');
    }
}

class ColorUtils {
    static hexToRgb(hex) {
        const clean = hex.replace('#', '');
        const num = parseInt(clean, 16);
        return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
        };
    }

    static darkenHex(hex, amount = 18) {
        const { r, g, b } = ColorUtils.hexToRgb(hex);
        const nr = Math.max(0, r - amount);
        const ng = Math.max(0, g - amount);
        const nb = Math.max(0, b - amount);
        return `#${[nr, ng, nb].map(v => v.toString(16).padStart(2, '0')).join('')}`;
    }
}
