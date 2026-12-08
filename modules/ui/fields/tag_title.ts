import { t } from '../../core/localizer';
import { utilCombinedTagCounts } from '../../util';

/**
 * Format the raw OSM tag for use in tooltips, e.g. "Tag: tunnel=culvert".
 *
 * @param key - The tag key (e.g. 'tunnel', 'foot', 'addr:country').
 * @param value - The tag value (e.g. 'culvert', 'yes', 'DE').
 * @param isMulti - If true, format as multiCombo: key+value=yes (e.g. language:de=yes).
 */
export function formatTag(key: string, value: string, isMulti = false) {
    if (isMulti) return `Tag: ${key}${value}=yes`;
    return `Tag: ${key}=${value}`;
}

/**
 * Format a multi-selection placeholder/label showing distinct value and unset counts,
 * e.g. "2 values, 1 unset" or "3 values", falling back to "Multiple Values" when counts are unavailable.
 */
export function formatMultipleValues(tags: TagsMulti | undefined, key: TagKey): string {
    const info = utilCombinedTagCounts(tags, key);
    if (!info || info.valueCount === 0) {
        return t('inspector.multiple_values');
    }

    const valuesText = t('inspector.multiple_values_count', { n: info.valueCount });
    if (info.unsetCount > 0) {
        return t('inspector.multiple_values_unset', { values: valuesText, n: info.unsetCount });
    }
    return valuesText;
}
