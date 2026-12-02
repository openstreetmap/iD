import { presetFavorites } from '../../core/preset_favorites';
import { presetManager } from '../../presets';
import { t } from '../../core/localizer';
import { uiSection } from '../section';
import { renderEmptyState } from './favorite_presets_empty';
import { renderFavoritesList } from './favorite_presets_list';
import { renderExplanation } from './favorite_presets_explanation';
import { renderFavoritesBackup } from './favorite_presets_backup';

export function uiSectionFavoritePresets(context: iD.Context) {
    const section = (uiSection('preferences-favorite-presets', context) as any)
        .label(() => t.append('preferences.favorite_presets.title'))
        .expandedByDefault(true)
        .disclosureContent(renderDisclosureContent);

    function renderDisclosureContent(selection: d3.Selection) {
        const favorites = presetFavorites.getFavoritesInOrder();

        if (favorites.length === 0) {
            selection.selectAll('.favorite-presets-list').remove();
            renderEmptyState(selection);
            renderExplanation(selection, false);
            renderFavoritesBackup(selection, false);
            return;
        }

        selection.selectAll('.favorite-presets-empty').remove();

        const list = selection.selectAll<HTMLOListElement, number>('.favorite-presets-list')
            .data([0]);

        const listEnter = list.enter()
            .append('ol')
            .attr('class', 'favorite-presets-list');

        renderFavoritesList(
            listEnter.merge(list),
            favorites,
            presetId => presetFavorites.removeShortcut(presetId)
        );

        renderExplanation(selection, true);
        renderFavoritesBackup(selection, true);
    }

    presetFavorites.on('favoriteAdded.preferences', () => section.reRender());
    presetFavorites.on('favoriteRemoved.preferences', () => section.reRender());
    // brand presets are merged after the section is rendered: their names and icons appear then
    presetManager.on('merge.preferences-favorites', () => {
        if (section.selection()) section.reRender();
    });

    return section;
}
