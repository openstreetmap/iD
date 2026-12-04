import { localizer } from '../core/localizer';

function timeSince(date: Date): [value: number, unit: Intl.RelativeTimeFormatUnit] {
    const seconds = Math.floor((+new Date() - +date) / 1000);
    const s = (n: number) => Math.floor(seconds / n);

    if (s(60 * 60 * 24 * 365) >= 1) return [s(60 * 60 * 24 * 365), 'years'];
    if (s(60 * 60 * 24 * 30) >= 1) return [s(60 * 60 * 24 * 30), 'months'];
    if (s(60 * 60 * 24) >= 1) return [s(60 * 60 * 24), 'days'];
    if (s(60 * 60) >= 1) return [s(60 * 60), 'hours'];
    if (s(60) >= 1) return [s(60), 'minutes'];
    return [s(1), 'seconds'];
}

/**
 * Show the relative time if {@link Intl.RelativeTimeFormat} is supported
 * Otherwise fallback to the current date
 */
export function getRelativeDate(date: Date) {
    const preferredLanguage = localizer.localeCode();

    if (typeof Intl === 'undefined' || typeof Intl.RelativeTimeFormat === 'undefined') {
        return `on ${date.toLocaleDateString(preferredLanguage)}`;
    }

    const [number, units] = timeSince(date);
    if (!Number.isFinite(number)) return '-';

    return new Intl.RelativeTimeFormat(preferredLanguage).format(-number, units);
}

export function localeDateString(date: Date | string) {
    if (!date) return null;
    const options: Intl.DateTimeFormatOptions = {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    };
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(localizer.localeCode(), options);
}

export function localeTimestamp(date: Date, options?: Intl.DateTimeFormatOptions) {
    options = options || {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
    };
    return date.toLocaleString(localizer.localeCode(), options);
}

/**
 * Converts a photo date filter string (`YYYY-MM-DD`) into an inclusive
 * UTC day-boundary timestamp in milliseconds (`00:00:00.000Z` for start of day,
 * `23:59:59.999Z` for end of day).
 */
export function photoDateTimestamp(dateStr: string, endOfDay = false): number {
    const date = new Date(dateStr);
    if (endOfDay) {
        date.setUTCHours(23, 59, 59, 999);
    }
    return date.getTime();
}
