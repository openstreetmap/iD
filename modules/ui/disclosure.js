import { dispatch as d3_dispatch } from 'd3-dispatch';

import { prefs } from '../core/preferences';
import { svgIcon } from '../svg/icon';
import { utilBindDispatch } from '../util/rebind';
import { uiToggle } from './toggle';
import { t, localizer } from '../core/localizer';
import { getSet } from '../util/class';


export function uiDisclosure(context, key, expandedDefault) {
    const dispatch = d3_dispatch('toggled');
    let _expanded;
    /** @type {() => string | import('../core/localizer').LocalizedTextRenderer} */
    let _label = () => '';
    let _updatePreference = true;
    /** @type {(selection: d3.Selection<HTMLElement>) => void} */
    let _content = function () {};


    const disclosure = function(selection) {

        if (_expanded === undefined || _expanded === null) {
            // loading _expanded here allows it to be reset by calling `disclosure.expanded(null)`

            const preference = prefs('disclosure.' + key + '.expanded');
            _expanded = preference === null ? !!expandedDefault : (preference === 'true');
        }

        let details = selection.selectAll('.disclosure-wrap-' + key)
            .data([0]);

        // enter
        const detailsEnter = details.enter()
            .append('details')
            .attr('class', 'disclosure-wrap disclosure-wrap-' + key);

        const summaryEnter = detailsEnter
            .append('summary')
            .attr('class', 'hide-toggle hide-toggle-' + key)
            .call(svgIcon('', 'pre-text', 'hide-toggle-icon'));

        summaryEnter
            .append('span')
            .attr('class', 'hide-toggle-text');

        detailsEnter
            .append('div')
            .attr('class', 'disclosure-content');

        // update
        details = detailsEnter
            .merge(details);

        details
            .property('open', _expanded);

        const summary = details.selectAll('summary.hide-toggle');

        summary
            .on('click', toggle);

        updateSummary();

        const label = _label();
        const labelSelection = summary.selectAll('.hide-toggle-text');
        if (typeof label !== 'function') {
            labelSelection.text(label);
        } else {
            labelSelection.text('').call(label);
        }

        const contentWrap = details.selectAll('.disclosure-content');

        if (_expanded) {
            contentWrap
                .call(_content);
        }


        function updateSummary() {
            summary
                .classed('expanded', _expanded)
                .attr('title', t(`icons.${_expanded ? 'collapse' : 'expand'}`));

            summary.selectAll('.hide-toggle-icon')
                .attr('xlink:href', _expanded ? '#iD-icon-down'
                    : (localizer.textDirection() === 'rtl') ? '#iD-icon-backward' : '#iD-icon-forward'
                );
        }


        function toggle(d3_event) {
            d3_event.preventDefault();

            _expanded = !_expanded;

            if (_updatePreference) {
                prefs('disclosure.' + key + '.expanded', _expanded);
            }

            updateSummary();

            contentWrap.call(uiToggle(_expanded));

            if (_expanded) {
                contentWrap.call(_content);
            }

            dispatch.call('toggled', this, _expanded);
        }
    };


    disclosure.label = getSet(disclosure, () => _label, _ => _label = _);

    disclosure.expanded = getSet(disclosure, () => _expanded, _ => _expanded = _);

    disclosure.updatePreference = getSet(disclosure, () => _updatePreference, _ => _updatePreference = _);

    disclosure.content = getSet(disclosure, () => _content, _ => _content = _);


    disclosure.on = utilBindDispatch(disclosure, dispatch);
    return disclosure;
}
