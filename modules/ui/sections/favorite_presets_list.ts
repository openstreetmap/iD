import { select as d3_select } from 'd3-selection';

import { presetManager } from '../../presets';
import { isValidPresetShortcut, presetFavorites } from '../../core/preset_favorites';
import { t } from '../../core/localizer';
import { uiTooltip } from '../tooltip';
import { svgIcon } from '../../svg/icon';
import { uiPresetIcon } from '../preset_icon';


const GEOMETRY_ICONS: Record<string, string> = {
    point: '#iD-icon-point',
    line: '#iD-icon-line',
    area: '#iD-icon-area',
    vertex: '#iD-icon-vertex',
    relation: '#iD-icon-relation'
};

function presetName(presetId: string) {
    const preset = presetManager.item(presetId);
    return preset ? preset.name() : presetId;
}

/**
 * Renders the shortcut field of a favorite. A changed shortcut is saved when it is
 * valid and free. When another preset has it, a "Replace" button moves it to this
 * preset; the button disappears as soon as the value is edited again.
 */
function renderShortcutField(item: d3.Selection<any>, presetId: string) {
    const input = item.select('.favorite-shortcut-input');
    const error = item.select('.favorite-shortcut-error');
    const message = error.select('.favorite-shortcut-error-message');
    const replaceButton = error.select('.favorite-shortcut-replace');

    function value() {
        return String(input.property('value')).trim().toLowerCase();
    }

    function hideError() {
        error.classed('hide', true);
    }

    function showError(text: string, canReplace: boolean) {
        message.text(text);
        replaceButton.classed('hide', !canReplace);
        error.classed('hide', false);
    }

    input
        .property('value', presetFavorites.getShortcut(presetId) || '')
        .attr('aria-label', t('preferences.favorite_presets.shortcut_label', { preset: presetName(presetId) }))
        .on('input', hideError)
        .on('keydown', function(d3_event: KeyboardEvent) {
            if (d3_event.key !== 'Escape') return;
            input.property('value', presetFavorites.getShortcut(presetId) || '');
            hideError();
        })
        .on('change', function() {
            const shortcut = value();
            if (shortcut === presetFavorites.getShortcut(presetId)) {
                hideError();
                return;
            }
            if (!isValidPresetShortcut(shortcut)) {
                showError(t('preferences.favorite_presets.error_invalid'), false);
                return;
            }
            const otherPresetId = presetFavorites.getPreset(shortcut);
            if (otherPresetId) {
                showError(t('preferences.favorite_presets.error_conflict', {
                    shortcut: shortcut,
                    preset: presetName(otherPresetId)
                }), true);
                return;
            }
            presetFavorites.setShortcut(presetId, shortcut);
        });

    replaceButton
        .on('click', function() {
            presetFavorites.setShortcut(presetId, value());
        });
}

/**
 * Renders the favorites, sorted by shortcut: preset icon and name, geometries,
 * an editable shortcut and a remove button.
 * @param container - the `ol` of the list
 * @param favorites - the favorite preset ids, in display order
 * @param onRemove - called with the preset id when its remove button is clicked
 */
export function renderFavoritesList(
    container: d3.Selection<HTMLOListElement>,
    favorites: string[],
    onRemove: (presetId: string) => void
) {
    let items = container
        .selectAll<HTMLLIElement, string>('.favorite-presets-item')
        .data(favorites, (d: string) => d);

    items.exit().remove();

    const itemsEnter = items.enter()
        .append('li')
        .attr('class', 'favorite-presets-item');

    itemsEnter
        .append('figure')
        .attr('class', 'preset-icon-wrapper');

    itemsEnter
        .append('h4')
        .attr('class', 'preset-name');

    const rightGroup = itemsEnter
        .append('div')
        .attr('class', 'preset-right-group');

    rightGroup
        .append('ul')
        .attr('class', 'preset-geometries');

    rightGroup
        .append('input')
        .attr('type', 'text')
        .attr('class', 'favorite-shortcut-input')
        .attr('autocomplete', 'off')
        .attr('spellcheck', 'false');

    rightGroup
        .append('button')
        .attr('class', 'favorite-remove')
        .call(svgIcon('#iD-operation-delete'))
        .call((uiTooltip() as any)
            .title(() => t.append('preferences.favorite_presets.remove_tooltip'))
            .placement('bottom'));

    const error = itemsEnter
        .append('div')
        .attr('class', 'favorite-shortcut-error hide')
        .attr('role', 'alert');

    error
        .append('span')
        .attr('class', 'favorite-shortcut-error-message');

    error
        .append('button')
        .attr('class', 'favorite-shortcut-replace hide')
        .text(t('preferences.favorite_presets.replace'));

    items = itemsEnter.merge(items)
        .order();

    items.each(function(presetId: string) {
        const item = d3_select<HTMLLIElement, string>(this);
        const preset = presetManager.item(presetId);

        const icon = item.select('.preset-icon-wrapper');
        icon.selectAll('*').remove();
        const name = item.select<HTMLElement>('.preset-name');
        name.selectAll('*').remove();
        const geometries = item.select('.preset-geometries');
        geometries.selectAll('*').remove();

        if (preset) {
            icon.call(uiPresetIcon()
                .geometry(preset.geometry[0])
                .preset(preset) as any);
            preset.nameLabel()(name);
            for (const geometry of preset.geometry) {
                if (!GEOMETRY_ICONS[geometry]) continue;
                geometries.append('li').call(svgIcon(GEOMETRY_ICONS[geometry]));
            }
        } else {
            name.text(presetId);
        }

        renderShortcutField(item, presetId);

        item.select('.favorite-remove')
            .on('click', function(d3_event: MouseEvent) {
                d3_event.stopPropagation();
                onRemove(presetId);
            });
    });
}
