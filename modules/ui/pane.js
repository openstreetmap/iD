import {
    select as d3_select
} from 'd3-selection';

import { svgIcon } from '../svg/icon';
import { t, localizer } from '../core/localizer';
import { uiTooltip } from './tooltip';


export function uiPane(id, context) {

    var _key;
    var _label = '';
    var _description = '';
    var _iconName = '';
    var _sections; // array of uiSection objects

    var _paneSelection = d3_select(null);

    var _paneTooltip;
    var _pointerPrefix = 'PointerEvent' in window ? 'pointer' : 'mouse';

    var pane = {
        id: id
    };

    pane.label = function(val) {
        if (!arguments.length) return _label;
        _label = val;
        return pane;
    };

    pane.key = function(val) {
        if (!arguments.length) return _key;
        _key = val;
        return pane;
    };

    pane.description = function(val) {
        if (!arguments.length) return _description;
        _description = val;
        return pane;
    };

    pane.iconName = function(val) {
        if (!arguments.length) return _iconName;
        _iconName = val;
        return pane;
    };

    pane.sections = function(val) {
        if (!arguments.length) return _sections;
        _sections = val;
        return pane;
    };

    pane.selection = function() {
        return _paneSelection;
    };

    function hidePane() {
        context.ui().togglePanes();
    }

    pane.togglePane = function(d3_event) {
        if (d3_event) d3_event.preventDefault();
        _paneTooltip.hide();
        context.ui().togglePanes(!_paneSelection.classed('shown') ? _paneSelection : undefined);
    };

    pane.renderToggleButton = function(selection) {

        if (!_paneTooltip) {
            _paneTooltip = uiTooltip()
                .scrollContainer(context.container().select('.over-map'))
                .placement((localizer.textDirection() === 'rtl') ? 'right' : 'left')
                .title(() => _description)
                .keys([_key]);
        }

        selection
            .append('button')
            .on('click', pane.togglePane)
            .call(svgIcon('#' + _iconName, 'light'))
            .call(_paneTooltip);
    };

    pane.renderContent = function(selection) {
        // override to fully customize content

        if (_sections) {
            _sections.forEach(function(section) {
                selection.call(section.render);
            });
        }
    };

    pane.renderPane = function(selection) {

        _paneSelection = selection
            .append('div')
            .attr('class', 'fillL map-pane hide ' + id + '-pane')
            .attr('pane', id);

        var heading = _paneSelection
            .append('div')
            .attr('class', 'pane-heading');

        heading
            .append('h2')
            .text('')
            .call(_label);

        heading
            .append('button')
            .attr('title', t('icons.close'))
            .on('click', hidePane)
            .call(svgIcon('#iD-icon-close'));


        _paneSelection
            .append('div')
            .attr('class', 'pane-content')
            .call(pane.renderContent);

        var minWidth = 220;
        var downPointerId, startX, startWidth, maxWidth;

        var resizer = _paneSelection
            .append('div')
            .attr('class', 'pane-resizer')
            .on(_pointerPrefix + 'down.pane-resizer', pointerdown)
            .on('dblclick.pane-resizer', function(d3_event) {
                d3_event.preventDefault();
                _paneSelection.style('width', null);
                context.ui().onResize();
            });

        function pointerdown(d3_event) {
            if (downPointerId) return;
            if ('button' in d3_event && d3_event.button !== 0) return;

            downPointerId = d3_event.pointerId || 'mouse';
            startX = d3_event.clientX;
            startWidth = _paneSelection.node().getBoundingClientRect().width;

            var containerNode = context.container().select('.over-map').node() || context.container().node();
            var containerWidth = containerNode ? containerNode.getBoundingClientRect().width : window.innerWidth;
            maxWidth = Math.max(minWidth, containerWidth * 0.85);

            resizer.classed('dragging', true);

            d3_select(window)
                .on('touchmove.pane-resizer', function(d3_event) {
                    d3_event.preventDefault();
                }, { passive: false })
                .on(_pointerPrefix + 'move.pane-resizer', pointermove)
                .on(_pointerPrefix + 'up.pane-resizer pointercancel.pane-resizer', pointerup);
        }

        function pointermove(d3_event) {
            if (downPointerId !== (d3_event.pointerId || 'mouse')) return;

            d3_event.preventDefault();

            var isRTL = (localizer.textDirection() === 'rtl');
            var dx = d3_event.clientX - startX;
            var newWidth = isRTL ? (startWidth + dx) : (startWidth - dx);
            newWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));

            _paneSelection.style('width', newWidth + 'px');
            context.ui().onResize();
        }

        function pointerup(d3_event) {
            if (downPointerId !== (d3_event.pointerId || 'mouse')) return;

            downPointerId = null;
            resizer.classed('dragging', false);

            d3_select(window)
                .on('touchmove.pane-resizer', null)
                .on(_pointerPrefix + 'move.pane-resizer', null)
                .on(_pointerPrefix + 'up.pane-resizer pointercancel.pane-resizer', null);

            context.ui().onResize();
        }

        if (_key) {
            context.keybinding()
                .on(_key, pane.togglePane);
        }
    };

    return pane;
}
