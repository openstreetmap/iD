import { isValidPresetShortcut, presetFavorites } from '../../../modules/core/preset_favorites';

describe('presetFavorites', () => {
    afterEach(() => {
        for (const presetId of presetFavorites.getFavoritesInOrder()) {
            presetFavorites.removeShortcut(presetId);
        }
    });

    describe('isValidPresetShortcut', () => {
        it.each([
            { shortcut: '8', valid: true },
            { shortcut: '42', valid: true },
            { shortcut: '999', valid: true },
            { shortcut: '', valid: false },
            { shortcut: '7', valid: false },
            { shortcut: '1000', valid: false },
            { shortcut: '08', valid: true },
            { shortcut: '8.5', valid: false },
            { shortcut: '8foo', valid: false },
            { shortcut: '-8', valid: false },
            { shortcut: '8a', valid: true },
            { shortcut: '42f', valid: true },
            { shortcut: '1ab', valid: true },
            { shortcut: '1a', valid: true },
            { shortcut: 'a8', valid: false },
            { shortcut: '8a9', valid: false },
            { shortcut: '8A', valid: false },
            { shortcut: '42fg', valid: false }
        ])('"$shortcut" → $valid', ({ shortcut, valid }) => {
            expect(isValidPresetShortcut(shortcut)).toBe(valid);
        });
    });

    describe('setShortcut', () => {
        it('assigns a shortcut and stores it in the preferences', () => {
            presetFavorites.setShortcut('amenity/cafe', '42');
            expect(presetFavorites.getPreset('42')).toBe('amenity/cafe');
            expect(presetFavorites.getShortcut('amenity/cafe')).toBe('42');
            expect(JSON.parse(iD.prefs('preset_favorites')!)).toEqual({ '42': 'amenity/cafe' });
        });

        it('replaces the previous shortcut of the preset', () => {
            presetFavorites.setShortcut('amenity/cafe', '42');
            presetFavorites.setShortcut('amenity/cafe', '9');
            expect(presetFavorites.getAllShortcuts()).toEqual({ '9': 'amenity/cafe' });
        });

        it('takes the shortcut away from the preset that had it', () => {
            const removed = vi.fn();
            presetFavorites.on('favoriteRemoved.test', removed);
            presetFavorites.setShortcut('amenity/cafe', '42');
            presetFavorites.setShortcut('amenity/bench', '42');
            presetFavorites.on('favoriteRemoved.test', null);

            expect(presetFavorites.getAllShortcuts()).toEqual({ '42': 'amenity/bench' });
            expect(removed).toHaveBeenCalledWith('amenity/cafe', '42');
        });

        it('throws on an invalid shortcut', () => {
            expect(() => presetFavorites.setShortcut('amenity/cafe', '7')).toThrow();
            expect(presetFavorites.getAllShortcuts()).toEqual({});
        });
    });

    describe('removeShortcut', () => {
        it('keeps the shortcuts of the other favorites', () => {
            presetFavorites.setShortcut('amenity/cafe', '8');
            presetFavorites.setShortcut('amenity/bench', '9');
            presetFavorites.setShortcut('amenity/bar', '10');
            presetFavorites.removeShortcut('amenity/bench');
            expect(presetFavorites.getAllShortcuts()).toEqual({ '8': 'amenity/cafe', '10': 'amenity/bar' });
        });
    });

    describe('getFavoritesInOrder', () => {
        it('sorts the favorites by shortcut in natural order', () => {
            presetFavorites.setShortcut('amenity/bar', '100');
            presetFavorites.setShortcut('amenity/cafe', '9');
            presetFavorites.setShortcut('amenity/bench', '10');
            presetFavorites.setShortcut('amenity/pub', '9a');
            expect(presetFavorites.getFavoritesInOrder()).toEqual(['amenity/cafe', 'amenity/pub', 'amenity/bench', 'amenity/bar']);
        });
    });

    describe('importShortcuts', () => {
        it('adds the imported favorites and keeps the others', () => {
            presetFavorites.setShortcut('amenity/cafe', '8');
            presetFavorites.setShortcut('amenity/bench', '9');
            const count = presetFavorites.importShortcuts({ '9': 'amenity/bar', '10': 'amenity/cafe' });
            expect(count).toBe(2);
            expect(presetFavorites.getAllShortcuts()).toEqual({ '9': 'amenity/bar', '10': 'amenity/cafe' });
        });

        it('skips invalid entries and stores shortcuts in lowercase', () => {
            const count = presetFavorites.importShortcuts({ '7': 'amenity/cafe', '8A': 'amenity/bench', '9': 42, '10': '' });
            expect(count).toBe(1);
            expect(presetFavorites.getAllShortcuts()).toEqual({ '8a': 'amenity/bench' });
        });

        it.each([
            { description: 'null', data: null },
            { description: 'an array', data: [['8', 'amenity/cafe']] },
            { description: 'a string', data: '{"8":"amenity/cafe"}' }
        ])('throws on $description', ({ data }) => {
            expect(() => presetFavorites.importShortcuts(data)).toThrow();
        });
    });

    describe('nextAvailableShortcut', () => {
        it('returns the smallest free number from 8', () => {
            expect(presetFavorites.nextAvailableShortcut()).toBe('8');
            presetFavorites.setShortcut('amenity/cafe', '8');
            presetFavorites.setShortcut('amenity/bench', '10');
            expect(presetFavorites.nextAvailableShortcut()).toBe('9');
        });
    });
});
