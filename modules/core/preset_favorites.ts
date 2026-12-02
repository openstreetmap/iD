import { prefs } from './preferences';
import { dispatch as d3_dispatch } from 'd3-dispatch';
import { utilRebind } from '../util';

/** Smallest numeric shortcut; 1 to 7 are taken by other keyboard shortcuts. */
const FIRST_SHORTCUT = 8;
/** Largest numeric shortcut. */
const LAST_SHORTCUT = 999;
/** Longest shortcut, in characters, so that it stays quick to type. */
const MAX_SHORTCUT_LENGTH = 3;

/**
 * Whether `shortcut` can be assigned to a preset: a whole number from 8 to 999, or up to
 * three characters made of digits followed by lowercase letters (`8a`, `42f`, `1ab`).
 * A shortcut that ends with letters can start with any digit, since the letters tell it
 * apart from the other keyboard shortcuts.
 * @param shortcut - the shortcut as typed, without surrounding spaces, in lowercase
 */
export function isValidPresetShortcut(shortcut: string): boolean {
    if (shortcut.length > MAX_SHORTCUT_LENGTH || !/^[0-9]+[a-z]*$/.test(shortcut)) return false;
    if (/[a-z]/.test(shortcut)) return true;
    const num = Number(shortcut);
    return num >= FIRST_SHORTCUT && num <= LAST_SHORTCUT;
}

/** Sorts shortcuts in natural order: `8`, `8a`, `9`, `10`, `100`. */
function compareShortcuts(a: string, b: string) {
    return a.localeCompare(b, undefined, { numeric: true });
}

/**
 * Favorite presets and their keyboard shortcuts, stored in the `preset_favorites` preference
 * as a JSON object `{ shortcut: presetId }`. Each favorite has exactly one shortcut, and a
 * shortcut keeps its value until the user changes or removes it.
 *
 * Events:
 * - `favoriteAdded(presetId, shortcut)`: a shortcut was assigned to a preset
 * - `favoriteRemoved(presetId, shortcut)`: a preset lost its shortcut, removed or taken by another preset
 */
function createPresetFavorites() {
    const dispatch = d3_dispatch('favoriteAdded', 'favoriteRemoved');

    let _shortcuts: Record<string, string> = {};
    let _loaded = false;

    function loadShortcuts() {
        if (_loaded) return;
        _loaded = true;
        try {
            const stored = JSON.parse(prefs('preset_favorites') || '{}');
            _shortcuts = (stored && typeof stored === 'object' && !Array.isArray(stored)) ? stored : {};
        } catch {
            _shortcuts = {};
        }
    }

    function saveShortcuts() {
        prefs('preset_favorites', JSON.stringify(_shortcuts));
    }

    function shortcutOf(presetId: string) {
        return Object.keys(_shortcuts).find(shortcut => _shortcuts[shortcut] === presetId);
    }

    const favorites = {
        /** The shortcut of a preset, or `undefined` when the preset is not a favorite. */
        getShortcut: function(presetId: string): string | undefined {
            loadShortcuts();
            return shortcutOf(presetId);
        },

        /** The id of the preset of a shortcut, or `undefined` when the shortcut is free. */
        getPreset: function(shortcut: string): string | undefined {
            loadShortcuts();
            return _shortcuts[shortcut];
        },

        /** A copy of all shortcuts, as `{ shortcut: presetId }`. */
        getAllShortcuts: function(): Record<string, string> {
            loadShortcuts();
            return { ..._shortcuts };
        },

        /** The favorite preset ids, sorted by shortcut. */
        getFavoritesInOrder: function(): string[] {
            loadShortcuts();
            return Object.keys(_shortcuts)
                .sort(compareShortcuts)
                .map(shortcut => _shortcuts[shortcut]);
        },

        /** The smallest numeric shortcut that no preset has. */
        nextAvailableShortcut: function(): string {
            loadShortcuts();
            let shortcut = FIRST_SHORTCUT;
            while (_shortcuts[String(shortcut)]) shortcut++;
            return String(shortcut);
        },

        /**
         * Assigns a shortcut to a preset. The preset loses its previous shortcut, and a
         * preset that had this shortcut loses it.
         * @throws when the shortcut is not valid (see `isValidPresetShortcut`)
         */
        setShortcut: function(presetId: string, shortcut: string) {
            loadShortcuts();
            if (!isValidPresetShortcut(shortcut)) {
                throw new Error(`Invalid preset shortcut: ${shortcut}`);
            }

            const previousShortcut = shortcutOf(presetId);
            if (previousShortcut) delete _shortcuts[previousShortcut];

            const previousPreset = _shortcuts[shortcut];
            _shortcuts[shortcut] = presetId;
            saveShortcuts();

            if (previousPreset && previousPreset !== presetId) {
                dispatch.call('favoriteRemoved', this, previousPreset, shortcut);
            }
            dispatch.call('favoriteAdded', this, presetId, shortcut);
            return this;
        },

        /**
         * Adds the favorites of an exported file (see `getAllShortcuts`). An imported shortcut
         * replaces the one the preset had and takes the shortcut away from the preset that had
         * it; the other favorites are kept. Entries with an invalid shortcut or preset id are
         * skipped; shortcuts in uppercase are stored in lowercase.
         * @param data - the parsed content of the file, expected as `{ shortcut: presetId }`
         * @returns the number of imported favorites
         * @throws when `data` is not an object
         */
        importShortcuts: function(data: unknown): number {
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                throw new Error('Favorite presets must be an object of shortcuts and preset ids');
            }
            let count = 0;
            for (const [rawShortcut, presetId] of Object.entries(data)) {
                const shortcut = rawShortcut.trim().toLowerCase();
                if (!isValidPresetShortcut(shortcut) || typeof presetId !== 'string' || !presetId) continue;
                favorites.setShortcut(presetId, shortcut);
                count++;
            }
            return count;
        },

        /** Removes the shortcut of a preset, which is then no longer a favorite. */
        removeShortcut: function(presetId: string) {
            loadShortcuts();
            const shortcut = shortcutOf(presetId);
            if (!shortcut) return this;

            delete _shortcuts[shortcut];
            saveShortcuts();
            dispatch.call('favoriteRemoved', this, presetId, shortcut);
            return this;
        }
    };

    return utilRebind(favorites, dispatch, 'on');
}

export const presetFavorites = createPresetFavorites();
