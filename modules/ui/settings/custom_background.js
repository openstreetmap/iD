import { dispatch as d3_dispatch } from 'd3-dispatch';
import { marked } from 'marked';

import { prefs } from '../../core/preferences';
import { localizer, t } from '../../core/localizer';
import { uiConfirm } from '../confirm';
import { utilNoAuto, utilBindDispatch } from '../../util';
import { utilSanitizeHTML } from '../../util/sanitize';


export function uiSettingsCustomBackground() {
    var dispatch = d3_dispatch('change');

    function render(selection) {
        // keep separate copies of original and current settings
        var _origSettings = {
            template: prefs('background-custom-template')
        };
        var _currSettings = {
            template: prefs('background-custom-template')
        };

        var example = 'https://tile.openstreetmap.org/{zoom}/{x}/{y}.png';
        var modal = uiConfirm(selection).okButton();

        modal
            .classed('settings-modal settings-custom-background', true);

        modal.select('.modal-section.header')
            .append('h3')
            .call(t.append('settings.custom_background.header'));


        var textSection = modal.select('.modal-section.message-text');

        var instructions = `
${localizer.t_html('settings.custom_background.instructions.info')}

${localizer.t_html('settings.custom_background.instructions.license_disclaimer')}
[${localizer.t_html('settings.custom_background.instructions.license_faq')}](${t('settings.custom_background.instructions.license_faq_url')})

#### ${localizer.t_html('settings.custom_background.instructions.wms.tokens_label')}
* ${localizer.t_html('settings.custom_background.instructions.wms.tokens.proj')}
* ${localizer.t_html('settings.custom_background.instructions.wms.tokens.wkid')}
* ${localizer.t_html('settings.custom_background.instructions.wms.tokens.dimensions')}
* ${localizer.t_html('settings.custom_background.instructions.wms.tokens.bbox')}

#### ${localizer.t_html('settings.custom_background.instructions.tms.tokens_label')}
* ${localizer.t_html('settings.custom_background.instructions.tms.tokens.xyz')}
* ${localizer.t_html('settings.custom_background.instructions.tms.tokens.flipped_y')}
* ${localizer.t_html('settings.custom_background.instructions.tms.tokens.switch')}
* ${localizer.t_html('settings.custom_background.instructions.tms.tokens.quadtile')}
* ${localizer.t_html('settings.custom_background.instructions.tms.tokens.scale_factor')}

#### ${localizer.t_html('settings.custom_background.instructions.example')}
    ${example}
`;

        textSection
            .append('div')
            .attr('class', 'instructions-template')
            .html(utilSanitizeHTML(marked(instructions)));

        var instructionsTemplate = textSection.select('.instructions-template');

        instructionsTemplate
            .selectAll('p')
            .attr('dir', 'auto');

        instructionsTemplate
            .selectAll('a')
            .filter(function() {
                var href = this.getAttribute('href') || '';
                return /^https?:\/\//i.test(href);
            })
            .attr('target', '_blank')
            .attr('rel', function() {
                var rel = (this.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
                if (!rel.includes('noopener')) rel.push('noopener');
                if (!rel.includes('noreferrer')) rel.push('noreferrer');
                return rel.join(' ');
            });

        textSection
            .append('textarea')
            .attr('class', 'field-template')
            .attr('placeholder', t('settings.custom_background.template.placeholder'))
            .call(utilNoAuto)
            .property('value', _currSettings.template);


        // insert a cancel button
        var buttonSection = modal.select('.modal-section.buttons');

        buttonSection
            .insert('button', '.ok-button')
            .attr('class', 'button cancel-button secondary-action')
            .call(t.append('confirm.cancel'));


        buttonSection.select('.cancel-button')
            .on('click.cancel', clickCancel);

        buttonSection.select('.ok-button')
            .attr('disabled', isSaveDisabled)
            .on('click.save', clickSave);


        function isSaveDisabled() {
            return null;
        }


        // restore the original template
        function clickCancel() {
            textSection.select('.field-template').property('value', _origSettings.template);
            prefs('background-custom-template', _origSettings.template);
            this.blur();
            modal.close();
        }

        // accept the current template
        function clickSave() {
            _currSettings.template = textSection.select('.field-template').property('value');
            prefs('background-custom-template', _currSettings.template);
            this.blur();
            modal.close();
            dispatch.call('change', this, _currSettings);
        }
    }

    render.on = utilBindDispatch(render, dispatch);
    return render;
}
