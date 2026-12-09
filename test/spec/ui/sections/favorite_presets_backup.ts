import { select as d3_select } from 'd3-selection';
import { presetFavorites } from '../../../../modules/core/preset_favorites';
import { renderFavoritesBackup } from '../../../../modules/ui/sections/favorite_presets_backup';

describe('renderFavoritesBackup', () => {
    let container: d3.Selection;

    async function importFile(content: string) {
        const input = container.select<HTMLInputElement>('input[type=file]').node()!;
        const file = new File([content], 'favorites.json', { type: 'application/json' });
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        input.dispatchEvent(new Event('change'));
        await vi.waitFor(() => expect(container.select('.favorite-presets-import-message').text()).not.toBe(''));
    }

    beforeEach(() => {
        container = d3_select(document.body).append('div') as any;
    });

    afterEach(() => {
        container.remove();
        for (const presetId of presetFavorites.getFavoritesInOrder()) {
            presetFavorites.removeShortcut(presetId);
        }
    });

    it('disables the export without favorites', () => {
        renderFavoritesBackup(container, false);
        expect(container.select('.favorite-presets-export').property('disabled')).toBe(true);
        renderFavoritesBackup(container, true);
        expect(container.select('.favorite-presets-export').property('disabled')).toBe(false);
    });

    it('stays above the list, also when the list is rendered after it', () => {
        container.append('p').attr('class', 'favorite-presets-empty');
        renderFavoritesBackup(container, false);
        container.append('ol').attr('class', 'favorite-presets-list');
        renderFavoritesBackup(container, true);
        expect((container.node()!.firstElementChild as Element).className).toBe('favorite-presets-backup');
    });

    it('imports the favorites of a file', async () => {
        renderFavoritesBackup(container, false);
        await importFile('{"8": "amenity/cafe", "9": "amenity/bench"}');
        expect(presetFavorites.getAllShortcuts()).toEqual({ '8': 'amenity/cafe', '9': 'amenity/bench' });
        expect(container.select('.favorite-presets-import-message').classed('error')).toBe(false);
    });

    it('shows an error for a file that is not JSON', async () => {
        renderFavoritesBackup(container, false);
        await importFile('not json');
        expect(presetFavorites.getAllShortcuts()).toEqual({});
        expect(container.select('.favorite-presets-import-message').classed('error')).toBe(true);
    });
});
