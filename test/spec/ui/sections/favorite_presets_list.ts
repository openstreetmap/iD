import { select as d3_select } from 'd3-selection';
import { presetFavorites } from '../../../../modules/core/preset_favorites';
import { renderFavoritesList } from '../../../../modules/ui/sections/favorite_presets_list';

describe('renderFavoritesList', () => {
    let container: d3.Selection<HTMLOListElement>;

    function render() {
        renderFavoritesList(container, presetFavorites.getFavoritesInOrder(), presetId => presetFavorites.removeShortcut(presetId));
    }

    function item(presetId: string) {
        return container.selectAll<HTMLLIElement, string>('.favorite-presets-item')
            .filter(d => d === presetId);
    }

    function changeShortcut(presetId: string, value: string) {
        const input = item(presetId).select('.favorite-shortcut-input');
        input.property('value', value);
        input.dispatch('change');
    }

    beforeEach(() => {
        container = d3_select(document.body).append('ol') as any;
        presetFavorites.setShortcut('amenity/cafe', '8');
        presetFavorites.setShortcut('amenity/bench', '9');
        render();
    });

    afterEach(() => {
        container.remove();
        for (const presetId of presetFavorites.getFavoritesInOrder()) {
            presetFavorites.removeShortcut(presetId);
        }
    });

    it('shows the shortcut of each favorite in an input', () => {
        expect(item('amenity/cafe').select('.favorite-shortcut-input').property('value')).toBe('8');
        expect(item('amenity/bench').select('.favorite-shortcut-input').property('value')).toBe('9');
    });

    it('saves a valid free shortcut', () => {
        changeShortcut('amenity/cafe', ' 42 ');
        expect(presetFavorites.getAllShortcuts()).toEqual({ '42': 'amenity/cafe', '9': 'amenity/bench' });
    });

    it('saves a shortcut with letters in lowercase', () => {
        changeShortcut('amenity/cafe', '8A');
        expect(presetFavorites.getShortcut('amenity/cafe')).toBe('8a');
    });

    it('refuses an invalid shortcut without a replace button', () => {
        changeShortcut('amenity/cafe', '7');
        expect(item('amenity/cafe').select('.favorite-shortcut-error').classed('hide')).toBe(false);
        expect(item('amenity/cafe').select('.favorite-shortcut-replace').classed('hide')).toBe(true);
        expect(presetFavorites.getShortcut('amenity/cafe')).toBe('8');
    });

    it('refuses a shortcut in use, and replaces it on request', () => {
        changeShortcut('amenity/cafe', '9');
        expect(presetFavorites.getShortcut('amenity/cafe')).toBe('8');
        const replace = item('amenity/cafe').select('.favorite-shortcut-replace');
        expect(replace.classed('hide')).toBe(false);

        replace.dispatch('click');
        expect(presetFavorites.getAllShortcuts()).toEqual({ '9': 'amenity/cafe' });
    });

    it('hides the error when the value is edited again', () => {
        changeShortcut('amenity/cafe', '9');
        item('amenity/cafe').select('.favorite-shortcut-input').dispatch('input');
        expect(item('amenity/cafe').select('.favorite-shortcut-error').classed('hide')).toBe(true);
    });

    it('removes a favorite with its remove button', () => {
        item('amenity/cafe').select('.favorite-remove').dispatch('click');
        expect(presetFavorites.getAllShortcuts()).toEqual({ '9': 'amenity/bench' });
    });
});
