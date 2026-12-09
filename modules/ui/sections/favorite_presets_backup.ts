import { presetFavorites } from '../../core/preset_favorites';
import { t } from '../../core/localizer';
import { svgIcon } from '../../svg/icon';

/** Name of the exported file. */
const EXPORT_FILE_NAME = 'id-favorite-presets.json';

/** Downloads the favorites and their shortcuts as a JSON file `{ shortcut: presetId }`. */
function exportFavorites() {
    const json = JSON.stringify(presetFavorites.getAllShortcuts(), null, 2);
    const url = window.URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = EXPORT_FILE_NAME;
    link.click();
    window.URL.revokeObjectURL(url);
}

/**
 * Renders the buttons to export the favorites to a JSON file and to import them from one,
 * for example on another browser, with a message about the result of an import.
 */
export function renderFavoritesBackup(selection: d3.Selection, hasFavorites: boolean) {
    const backupEnter = selection.selectAll('.favorite-presets-backup')
        .data([0])
        .enter()
        .append('div')
        .attr('class', 'favorite-presets-backup');

    const exportButton = backupEnter
        .append('button')
        .attr('class', 'favorite-presets-export')
        .on('click', exportFavorites);
    exportButton.call(svgIcon('#iD-icon-load', 'inline'));
    exportButton.append('span').call(t.append('preferences.favorite_presets.export'));

    const fileInput = backupEnter
        .append('input')
        .attr('type', 'file')
        .attr('class', 'hide')
        .attr('accept', '.json,application/json');

    const importButton = backupEnter
        .append('button')
        .attr('class', 'favorite-presets-import')
        .on('click', () => (fileInput.node() as HTMLInputElement).click());
    importButton.call(svgIcon('#iD-icon-save', 'inline'));
    importButton.append('span').call(t.append('preferences.favorite_presets.import'));

    backupEnter
        .append('p')
        .attr('class', 'favorite-presets-import-message')
        .attr('role', 'status');

    // above the list, which can be long; the list can be rendered after the buttons
    const backup = selection.select<HTMLElement>('.favorite-presets-backup').lower();
    backup.select('.favorite-presets-export')
        .property('disabled', !hasFavorites);

    backup.select<HTMLInputElement>('input[type=file]')
        .on('change', function() {
            const file = this.files?.[0];
            this.value = '';    // allows to import the same file again
            if (file) importFile(file, backup);
        });
}

function importFile(file: File, backup: d3.Selection) {
    file.text()
        .then(text => {
            const count = presetFavorites.importShortcuts(JSON.parse(text));
            showMessage(backup, t('preferences.favorite_presets.import_done', { n: count }), false);
        })
        .catch(() => {
            showMessage(backup, t('preferences.favorite_presets.import_invalid'), true);
        });
}

function showMessage(backup: d3.Selection, text: string, isError: boolean) {
    backup.select('.favorite-presets-import-message')
        .classed('error', isError)
        .text(text);
}
