import { select as d3_select } from 'd3-selection';
import { presetFavorites } from '../../../../modules/core/preset_favorites';
import { presetManager } from '../../../../modules/presets';
import { uiSectionFavoritePresets } from '../../../../modules/ui/sections/favorite_presets';

describe('uiSectionFavoritePresets', () => {
    /** A preset that is not in the main presets, like a brand preset of the name-suggestion-index. */
    const LATE_PRESET_ID = 'test/favorite_presets/late_brand';
    let container: d3.Selection;

    beforeEach(() => {
        container = d3_select(document.body).append('div') as any;
    });

    afterEach(() => {
        container.remove();
        for (const presetId of presetFavorites.getFavoritesInOrder()) {
            presetFavorites.removeShortcut(presetId);
        }
    });

    it('shows the name of a favorite preset merged after the section is rendered', () => {
        const context = iD.coreContext().assetPath('../dist/').init();
        presetFavorites.setShortcut(LATE_PRESET_ID, '8');
        container.call((uiSectionFavoritePresets(context) as any).render);
        expect(container.select('.favorite-presets-item .preset-name').text()).toBe(LATE_PRESET_ID);

        presetManager.merge({
            presets: { [LATE_PRESET_ID]: { name: 'Late Brand', tags: { test_late_brand: 'yes' }, geometry: ['point'] } }
        });

        expect(container.select('.favorite-presets-item .preset-name').text()).toBe('Late Brand');
    });
});
