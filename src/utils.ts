export const Utils = {
    /**
     * Formats an IEEE-754 double-precision currency figure for display.
     * When `decimals` is omitted, whole dollar amounts display cleanly without `.00`,
     * while fractional cent values (including small negative deficits like -$0.40) display with 2 decimals.
     */
    formatCurrency(amount: number, decimals?: number): string {
        const num = Number(amount);
        if (!Number.isFinite(num)) return '$∞';
        const isNeg = num < -1e-9;
        const abs = Math.abs(num);

        let minDecimals: number;
        let maxDecimals: number;
        if (decimals !== undefined) {
            minDecimals = decimals;
            maxDecimals = decimals;
        } else {
            const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
            minDecimals = hasCents ? 2 : 0;
            maxDecimals = hasCents ? 2 : 0;
        }

        // Preserve visibility of tiny sub-cent non-zero values rather than showing -$0
        const displayAbs = isNeg && abs < 0.005 && maxDecimals === 0 ? 0.01 : abs;
        const effectiveMin = isNeg && abs < 0.005 && decimals === undefined ? 2 : minDecimals;
        const effectiveMax = isNeg && abs < 0.005 && decimals === undefined ? 2 : maxDecimals;

        const sign = isNeg ? '-' : '';
        return sign + '$' + displayAbs.toLocaleString('en-US', {
            minimumFractionDigits: effectiveMin,
            maximumFractionDigits: effectiveMax
        });
    },

    formatPercent(pct: number): string {
        if (!Number.isFinite(pct)) return '0%';
        const roundedInt = Math.round(pct);
        if (Math.abs(pct - roundedInt) < 0.05) {
            return `${roundedInt}%`;
        }
        return `${pct.toFixed(1)}%`;
    },

    /**
     * Formats a floating-point number cleanly for an editable input field
     * without injecting ugly binary float dust (e.g. 0.30000000000000004).
     */
    formatEditableNumber(value: number): string {
        if (!Number.isFinite(value)) return '0';
        if (Object.is(value, -0) || Math.abs(value) < 1e-12) return '0';
        return String(Number(value.toPrecision(12)));
    },

    getProjectedDateString(monthsFromNow: number, baseDate: Date = new Date()): string {
        if (!Number.isFinite(monthsFromNow)) return '—';
        const targetDate = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth() + Math.ceil(monthsFromNow),
            1
        );
        return targetDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    },

    /**
     * Snaps a CSS-pixel coordinate or dimension to the nearest physical device pixel boundary
     * for crisp rendering under fractional OS scaling factors (1.25x, 1.5x, 1.75x) and Retina (2x/3x).
     */
    snapToDevicePixel(cssPx: number, effectiveScale: number): number {
        const scale = Number.isFinite(effectiveScale) && effectiveScale > 0 ? effectiveScale : 1;
        return Math.round(cssPx * scale) / scale;
    },

    deepClone<T>(obj: T): T {
        return JSON.parse(JSON.stringify(obj)) as T;
    },

    makeId(prefix: string): string {
        return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    },

    formatModifiedDate(isoString?: string): string {
        if (!isoString) return 'Just now';
        const d = new Date(isoString);
        if (Number.isNaN(d.getTime())) return 'Recently';
        const diffMs = Date.now() - d.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        if (diffMin < 1) return 'Just now';
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return `${diffHr}h ago`;
        return d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
        });
    }
};
